import SwiftUI
import WidgetKit

struct CampusClass: Codable {
  let title,location,kind: String
  let start,end: Double
  var begins: Date { Date(timeIntervalSince1970: start/1000) }
  var finishes: Date { Date(timeIntervalSince1970: end/1000) }
}

struct Entry: TimelineEntry {
  let date: Date
  let enabled: Bool
  let item: CampusClass?
}

struct Provider: TimelineProvider {
  func placeholder(in context: Context) -> Entry {
    Entry(date: Date(),enabled: false,item: nil)
  }
  private func entries() -> [Entry] {
    let now = Date()
    let settings = UserDefaults(suiteName: "group.dev.suatone.daily")
    guard settings?.bool(forKey:"widget") == true,
      let cached = settings?.data(forKey:"classes"),
      let items = try? JSONDecoder().decode([CampusClass].self, from: cached) else {
      return [Entry(date: now, enabled: false, item: nil)]
    }
    let current = items.filter { $0.finishes > now }.sorted { $0.begins < $1.begins }
    let dates = [now] + Set(current.flatMap { [$0.begins,$0.finishes] }.filter { $0 > now }).sorted()
    return dates.map { date in Entry(date:date, enabled:true, item:current.first(where: { $0.finishes > date })) }
  }
  func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
    completion(context.isPreview ? placeholder(in:context) : entries()[0])
  }
  func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
    let items = Array(entries().prefix(42))
    let refresh = min(items.last?.date ?? Date(),Date().addingTimeInterval(21600))
    completion(Timeline(entries:items, policy:.after(max(refresh,Date().addingTimeInterval(3600)))))
  }
}

struct ScheduleView: View {
  let entry: Entry
  private func format(_ date:Date,_ pattern:String) -> String {
    let fmt = DateFormatter()
    fmt.locale = Locale(identifier:"zh_CN")
    fmt.timeZone = TimeZone(identifier:"Asia/Shanghai")
    fmt.dateFormat = pattern
    return fmt.string(from:date)
  }
  private var fill: Color { Color(red:0.067,green:0.34,blue:0.28) }
  private var content: some View {
    VStack(alignment:.leading,spacing:7) {
      if let item = entry.item {
        let status = item.begins <= entry.date ? "进行中" : item.kind
        Text(status + " · " + format(item.begins,"M月d日 E")).font(.caption)
        Text(item.title).font(.headline).lineLimit(2).privacySensitive()
        Text(format(item.begins,"HH:mm") + "–" + format(item.finishes,"HH:mm")).monospacedDigit().font(.subheadline)
        if !item.location.isEmpty { Text(item.location).font(.caption).lineLimit(1).privacySensitive() }
      } else {
        Text("深理日常").font(.caption)
        Text(entry.enabled ? "暂无后续课表" : "下一节课").font(.headline)
        Text(entry.enabled ? "打开应用更新课表" : "在「我的」中开启小组件").font(.caption)
      }
    }.foregroundColor(.white).frame(maxWidth:.infinity,maxHeight:.infinity,alignment:.leading)
  }
  @ViewBuilder var body: some View {
    if #available(iOSApplicationExtension 17.0, *) { content.containerBackground(for:.widget) { fill } }
    else { content.padding(15).background(fill) }
  }
}
@main
struct DailyScheduleWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind:"DailySchedule",provider:Provider()) { entry in ScheduleView(entry:entry) }
      .configurationDisplayName("下一节课")
      .description("显示最近的课程或考试。")
      .supportedFamilies([.systemSmall,.systemMedium])
  }
}
