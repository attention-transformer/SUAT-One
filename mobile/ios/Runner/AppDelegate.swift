import EventKit
import EventKitUI
import Flutter
import UIKit
import UserNotifications
import WidgetKit

// Retain our own delegate so notification handling is independent of which
// optional UIApplicationDelegate methods the Flutter engine implements.
private final class DailyNotifications: NSObject, UNUserNotificationCenterDelegate {
  var openAgenda: (() -> Void)?

  func userNotificationCenter(_ center: UNUserNotificationCenter,
      willPresent notification: UNNotification,
      withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
    completionHandler([.banner, .sound])
  }

  func userNotificationCenter(_ center: UNUserNotificationCenter,
      didReceive response: UNNotificationResponse,
      withCompletionHandler completionHandler: @escaping () -> Void) {
    DispatchQueue.main.async {
      if response.actionIdentifier == UNNotificationDefaultActionIdentifier &&
          response.notification.request.identifier.hasPrefix("daily.") {
        self.openAgenda?()
      }
      completionHandler()
    }
  }
}

@main
@objc class AppDelegate: FlutterAppDelegate, FlutterImplicitEngineDelegate, EKEventEditViewDelegate {
  private let store = EKEventStore()
  private let sharedName = "group.dev.suatone.daily"
  private var channel: FlutterMethodChannel?
  private var generation = 0
  private let notifications = DailyNotifications()
  private var pendingPage: String?
  private var appReady = false

  func showPage(_ page: String) {
    if appReady, let channel {
      channel.invokeMethod("launch", arguments: page)
    } else {
      pendingPage = page
    }
  }

  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    notifications.openAgenda = { [weak self] in self?.showPage("agenda") }
    UNUserNotificationCenter.current().delegate = notifications
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }

  func didInitializeImplicitFlutterEngine(_ engineBridge: FlutterImplicitEngineBridge) {
    GeneratedPluginRegistrant.register(with: engineBridge.pluginRegistry)
    channel = FlutterMethodChannel(name: "dev.suatone.daily/device",
                                   binaryMessenger: engineBridge.applicationRegistrar.messenger())
    channel?.setMethodCallHandler { [weak self] call, result in
      guard let self else { result(false); return }
      let info = call.arguments as? [String: Any] ?? [:]
      switch call.method {
      case "state":
        UNUserNotificationCenter.current().getNotificationSettings { settings in
          DispatchQueue.main.async {
            var state: [String: Any] = ["notify": UserDefaults.standard.bool(forKey: "notify") &&
                    [.authorized, .provisional, .ephemeral].contains(settings.authorizationStatus),
                    "widget": UserDefaults.standard.bool(forKey: "widget")]
            if let page = self.pendingPage { state["launch"] = page }
            self.pendingPage = nil
            self.appReady = true
            result(state)
          }
        }
      case "permission":
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { allowed, _ in
          DispatchQueue.main.async { result(allowed) }
        }
      case "schedule":
        self.update(info, result: result)
      case "calendar":
        self.editEvent(info, result: result)
      case "export":
        self.export(info, result: result)
      case "open":
        guard let raw = call.arguments as? String, let url = URL(string: raw),
              let scheme = url.scheme?.lowercased(), ["https","http"].contains(scheme),
              url.user == nil, url.password == nil, url.host != nil else { result(false);return }
        UIApplication.shared.open(url, options: [:]) { opened in result(opened) }
      default:
        result(FlutterMethodNotImplemented)
      }
    }
  }

  private var presenting: UIViewController? {
    var view = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
      .flatMap { $0.windows }.first(where: { $0.isKeyWindow })?.rootViewController
    while let next = view?.presentedViewController { view = next }
    return view
  }

  private func export(_ info: [String: Any], result: @escaping FlutterResult) {
    guard let view = presenting, let bytes = info["bytes"] as? FlutterStandardTypedData,
          bytes.data.count <= 33554432 else { result(false);return }
    let component = ((info["name"] as? String ?? "导出文件") as NSString).lastPathComponent
    let name = [".","..","","/"].contains(component) ? "导出文件" : component
    let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString,isDirectory: true)
    let path = directory.appendingPathComponent(name)
    do {
      try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
      try bytes.data.write(to: path, options: [.atomic,.completeFileProtection])
      let share = UIActivityViewController(activityItems: [path], applicationActivities: nil)
      share.popoverPresentationController?.sourceView = view.view
      share.popoverPresentationController?.sourceRect = CGRect(x: view.view.bounds.midX, y: view.view.bounds.midY, width: 1, height: 1)
      share.completionWithItemsHandler = { _, _, _, _ in try? FileManager.default.removeItem(at: directory) }
      view.present(share, animated: true) { result(true) }
    } catch {
      try? FileManager.default.removeItem(at: directory)
      result(FlutterError(code: "file",message: "文件未能导出。", details: nil))
    }
  }

  private func editEvent(_ input: [String: Any], result: @escaping FlutterResult) {
    guard let start = input["start"] as? NSNumber,let end = input["end"] as? NSNumber else { result(false);return }
    let edit = {
      guard let view = self.presenting else { result(false);return }
      let event = EKEvent(eventStore: self.store)
      event.title = input["title"] as? String
      event.location = input["location"] as? String
      event.isAllDay = input["allDay"] as? Bool == true
      event.timeZone = TimeZone(identifier: "Asia/Shanghai")
      event.startDate = Date(timeIntervalSince1970: start.doubleValue/1000)
      event.endDate = Date(timeIntervalSince1970: end.doubleValue/1000)
      if event.isAllDay, let first = input["date"] as? String, let last = input["endDate"] as? String {
        let fmt=DateFormatter()
        fmt.locale=Locale(identifier: "en_US_POSIX")
        fmt.dateFormat="yyyy-MM-dd"
        if let firstDay=fmt.date(from:first),let lastDay=fmt.date(from:last) {
          event.timeZone=nil
          event.startDate=firstDay
          event.endDate=Calendar.current.date(byAdding:.day,value:1,to:lastDay)
        }
      }
      let editor = EKEventEditViewController()
      editor.eventStore = self.store
      editor.event = event
      editor.editViewDelegate = self
      view.present(editor, animated: true) { result(true) }
    }
    if #available(iOS 17.0, *) { edit() }
    else {
      store.requestAccess(to: .event) { ok, _ in
        DispatchQueue.main.async { if ok { edit() } else { result(false) } }
      }
    }
  }

  func eventEditViewController(_ controller: EKEventEditViewController,
                               didCompleteWith action: EKEventEditViewAction) {
    controller.dismiss(animated: true)
  }

  private func update(_ input: [String: Any], result: @escaping FlutterResult) {
    let show = input["widget"] as? Bool == true
    let enabled = input["notify"] as? Bool == true
    let shared = UserDefaults(suiteName: sharedName)
    UserDefaults.standard.set(show, forKey: "widget")
    UserDefaults.standard.set(enabled, forKey: "notify")
    shared?.set(show, forKey: "widget")
    if show, let items = input["items"] as? [[String:Any]],
       let data = try? JSONSerialization.data(withJSONObject: Array(items.prefix(70))) {
      shared?.set(data, forKey: "classes")
    } else { shared?.removeObject(forKey: "classes") }
    WidgetCenter.shared.reloadTimelines(ofKind: "DailySchedule")
    generation += 1
    let current = generation
    let center = UNUserNotificationCenter.current()
    center.getPendingNotificationRequests { requests in
      DispatchQueue.main.async {
        guard current == self.generation else { result(nil);return }
        let ids = requests.map { $0.identifier }.filter { $0.hasPrefix("daily.") }
        center.removePendingNotificationRequests(withIdentifiers: ids)
        guard enabled, let reminders = input["reminders"] as? [[String:Any]] else {
          center.removeAllDeliveredNotifications()
          result(nil)
          return
        }
        let group = DispatchGroup()
        var failed = false
        let times = Set(reminders.compactMap { ($0["at"] as? NSNumber)?.int64Value })
        for stamp in times.sorted().prefix(60) {
          let time = Date(timeIntervalSince1970: Double(stamp)/1000)
          guard time.timeIntervalSinceNow > 0 else { continue }
          var cal = Calendar(identifier: .gregorian)
          cal.timeZone = TimeZone(secondsFromGMT: 0)!
          var parts = cal.dateComponents([.year,.month,.day,.hour,.minute,.second],from: time)
          parts.timeZone = cal.timeZone
          parts.calendar = cal
          let trigger = UNCalendarNotificationTrigger(dateMatching: parts, repeats: false)
          let content = UNMutableNotificationContent()
          content.title = "深理日常"
          content.body = "有一项日程需要查看"
          content.sound = .default
          group.enter()
          center.add(UNNotificationRequest(identifier: "daily.\(stamp)",content: content,trigger: trigger)) { error in
            DispatchQueue.main.async { if error != nil { failed = true }; group.leave() }
          }
        }
        group.notify(queue: .main) {
          if failed { result(FlutterError(code:"reminders",message:"部分提醒未排入系统。",details:nil)) }
          else { result(nil) }
        }
      }
    }
  }

}
