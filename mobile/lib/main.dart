import 'dart:async';
import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'dashboard.dart';
import 'local_tools.dart';
import 'palette.dart';
import 'schedule.dart';
import 'school_window.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const DailyApp());
}

class DailyApp extends StatefulWidget {
  const DailyApp({super.key});
  @override
  State<DailyApp> createState() => _DailyAppState();
}

class _DailyAppState extends State<DailyApp> with WidgetsBindingObserver {
  final messages = GlobalKey<ScaffoldMessengerState>();
  final nav = GlobalKey<NavigatorState>();
  DailyData? data;
  LocalTools? tools;
  DateTime now = wallNow();
  int tab = 0;
  bool? exact;
  int dashboardGeneration = 0, pageSerial = 0;
  bool openingTools = false;
  Timer? navigationTimeout;
  bool slow = false;
  bool web = false,
      failed = false,
      notify = false,
      widgetEnabled = false,
      ready = false;
  Timer? tick, timeout;
  String lastSchedule = '';
  final dayTheme = dailyTheme(false), nightTheme = dailyTheme(true);
  bool get night => data?.theme == 'dark';
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    device.setMethodCallHandler((call) async {
      if (call.method == 'launch' && mounted) _go(call.arguments);
    });
    _start();
    tick = Timer.periodic(const Duration(seconds: 25), (_) {
      if (!mounted) return;
      final curr = wallNow();
      if (formatClock(curr) != formatClock(now) || keyOf(curr) != keyOf(now)) {
        final nextDay = keyOf(curr) != keyOf(now);
        setState(() => now = curr);
        if (nextDay) _plan();
      }
    });
  }

  Future<void> _start() async {
    timeout?.cancel();
    tools?.dispose();
    final active = LocalTools(_got, _warn);
    tools = active;
    slow = false;
    timeout = Timer(const Duration(seconds: 12), () {
      if (mounted && data == null) setState(() => slow = true);
    });
    try {
      final state =
          await device.invokeMapMethod<String, dynamic>('state') ?? {};
      if (!mounted || active != tools) return;
      exact = state['exact'] as bool?;
      notify = state['notify'] == true;
      widgetEnabled = state['widget'] == true;
      ready = true;
      _go(state['launch']);
      await active.init();
      if (mounted && active == tools) setState(() {});
    } catch (_) {
      if (mounted && active == tools) setState(() => failed = true);
    }
  }

  void _go(dynamic action) {
    if (!mounted || action == null) return;
    if (['schedule', 'agenda'].contains(action)) {
      setState(() {
        tools?.focus(false);
        web = false;
        dashboardGeneration++;
        tab = action == 'schedule' ? 1 : 0;
      });
    }
  }

  void _warn(String msg) {
    if (!mounted) return;
    messages.currentState
      ?..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(content: Text(msg), behavior: SnackBarBehavior.floating),
      );
  }

  bool schoolOpen = false;
  Future<void> _school(String kind) async {
    if (schoolOpen || !web || nav.currentState == null) return;
    final active = tools, serial = pageSerial;
    schoolOpen = true;
    active?.focus(false);
    try {
      final record = await nav.currentState!.push<Map<String, dynamic>>(
        MaterialPageRoute(
          fullscreenDialog: true,
          builder: (_) => SchoolWindow(kind: kind),
        ),
      );
      if (!mounted || active != tools || serial != pageSerial || !web) return;
      if (record != null) {
        await active?.send({'type': 'education', 'result': record});
      }
    } catch (_) {
      _warn('无法打开教务页面，已保留本机记录。');
    } finally {
      schoolOpen = false;
      if (mounted && active == tools) active?.focus(web);
    }
  }

  void _got(Map<String, dynamic> m) {
    if (!mounted) return;
    if (m['type'] == 'education') {
      unawaited(_school(text(m['kind'])));
      return;
    }
    if (m['type'] == 'routeReady') {
      if (!web || m['serial'] != pageSerial) return;
      navigationTimeout?.cancel();
      setState(() => openingTools = false);
      tools?.focus(true);
      return;
    }
    if (m['type'] == 'home') {
      _hideTools();
      return;
    }
    if (m['type'] != 'data') return;
    final current = DailyData.from(m);
    timeout?.cancel();
    setState(() {
      data = current;
      now = wallNow();
      failed = false;
    });
    _plan();
  }

  Future<void> _plan() async {
    if (!ready || data == null) return;
    final payload = data!.deviceSchedule(now);
    if (!notify) payload['reminders'] = [];
    if (!widgetEnabled) {
      payload['items'] = [];
      payload.remove('station');
      payload.remove('line');
    }
    final stamp = jsonEncode([widgetEnabled, notify, payload]);
    if (stamp == lastSchedule) return;
    lastSchedule = stamp;
    try {
      await device.invokeMethod('schedule', {
        'notify': notify,
        'widget': widgetEnabled,
        'reminders': payload['reminders'],
        'items': payload['items'],
      });
    } catch (_) {
      lastSchedule = '';
      _warn('本机提醒或小组件更新失败，请稍后重试。');
    }
  }

  Future<void> _notifications(bool value) async {
    try {
      if (value && await device.invokeMethod<bool>('permission') != true) {
        _warn('未打开通知，请在系统设置允许通知后再试。');
        return;
      }
      if (!mounted) return;
      setState(() => notify = value);
      await _plan();
      if (value) _warn('已开启。只有设置了提醒时间的日程才会通知。');
    } catch (_) {
      _warn('无法打开通知，请在系统设置检查权限。');
    }
  }

  Future<void> _openExact() async {
    try {
      if (await device.invokeMethod<bool>('exact') != true) {
        _warn('请在系统设置的「闹钟与提醒」中选择深理日常。');
      }
    } catch (_) {
      _warn('请在系统设置查看提醒权限。');
    }
  }

  Future<void> _permissionState() async {
    if (!ready || !mounted) return;
    try {
      final state = await device.invokeMapMethod<String, dynamic>('state');
      if (!mounted || state == null) return;
      final value = state['exact'] as bool?;
      final disabled = notify && state['notify'] == false;
      if (value != exact || disabled) {
        setState(() {
          exact = value;
          if (disabled) notify = false;
        });
        lastSchedule = '';
        await _plan();
      }
    } catch (_) {
      /* Returning from a system screen must not erase local settings. */
    }
  }

  void _widget(bool value) {
    setState(() => widgetEnabled = value);
    _plan();
  }

  void _hideTools() {
    navigationTimeout?.cancel();
    pageSerial++;
    tools?.focus(false);
    setState(() => web = false);
  }

  void _open(
    String route, {
    String? date,
    String? event,
    String? news,
    String? action,
    String? importKind,
    bool add = false,
  }) {
    if (tools?.controller == null || data == null) return;
    final serial = ++pageSerial;
    setState(() {
      web = true;
      openingTools = true;
    });
    navigationTimeout?.cancel();
    navigationTimeout = Timer(const Duration(seconds: 16), () {
      if (mounted && web && serial == pageSerial && openingTools) {
        _hideTools();
        _warn('未能打开页面，请重试。');
      }
    });
    unawaited(
      tools!.send({
        'type': 'route',
        'serial': serial,
        'route': route,
        'event': event,
        'news': news,
        'action': action,
        'import': importKind,
        'date': date,
        'add': add,
      }),
    );
  }

  Future<void> _refresh() async {
    await tools?.send({'type': 'refresh', 'news': tab == 3});
    if (tab != 3 && data?.sync == '未连接') _warn('已读取本机数据。可在「消息」更新公开栏目。');
  }

  Future<void> _calendar(Item item) async {
    try {
      if (await device.invokeMethod<bool>('calendar', item.calendar()) ==
          true) {
        return;
      }
    } catch (_) {}
    _warn('未能打开系统日历。可从日程页导出日历文件。');
  }

  void _details(Item e) {
    final c = nav.currentContext!;
    showModalBottomSheet<void>(
      context: c,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (c) => SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(22, 0, 22, 22),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                [e.kind, e.relative(now)].join('  ·  '),
                style: strong(15, color: accent(c)),
              ),
              spacer(9),
              Text(e.title, style: strong(23)),
              spacer(14),
              Text(
                '${fmtDay(e.begins)}  ${weekday(e.begins)}  ${e.period}',
                style: strong(16),
              ),
              if (e.subtitle.isNotEmpty) ...[
                spacer(6),
                Text(e.subtitle, style: sub(c).copyWith(fontSize: 15)),
              ],
              spacer(12),
              Text(
                e.lead < 0
                    ? '未设置提醒'
                    : e.start.isEmpty
                    ? '全天安排，请指定时间后开启提醒'
                    : (e.lead == 0 ? '开始时提醒' : '提前 ${e.lead} 分钟提醒') +
                          (notify ? '' : ' · 本机通知未开启'),
                style: sub(c),
              ),
              spacer(22),
              FilledButton.icon(
                onPressed: () {
                  Navigator.pop(c);
                  _open('study/agenda', date: e.date, event: e.id);
                },
                icon: const Icon(Icons.edit_calendar_outlined),
                label: const Text('查看或编辑日程'),
              ),
              spacer(5),
              TextButton.icon(
                onPressed: () {
                  Navigator.pop(c);
                  _calendar(e);
                },
                icon: const Icon(Icons.add_rounded),
                label: const Text('添加到系统日历'),
              ),
              TextButton.icon(
                onPressed: () {
                  Navigator.pop(c);
                  tools?.send({'type': 'calendar', 'event': e.id});
                },
                icon: const Icon(Icons.file_download_outlined),
                label: const Text('导出日历文件 (.ics)'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      if (mounted) setState(() => now = wallNow());
      unawaited(_permissionState());
      tools?.focus(web && !schoolOpen);
      tools?.send({'type': 'snapshot'});
      _plan();
    } else if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive) {
      tools?.focus(false, foreground: false);
      if (!web && mounted && tab == 1) setState(() => dashboardGeneration++);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    device.setMethodCallHandler(null);
    timeout?.cancel();
    tick?.cancel();
    navigationTimeout?.cancel();
    tools?.dispose();
    super.dispose();
  }

  Widget waiting(BuildContext c) => Center(
    child: Padding(
      padding: const EdgeInsets.all(28),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Image.asset('assets/campus/assets/app192.png', width: 62, height: 62),
          spacer(18),
          Text('深理日常', style: strong(25)),
          spacer(16),
          if (failed || slow) ...[
            Text(
              failed
                  ? '未能打开本机资料，请检查系统网页组件是否可用，或稍后重试。'
                  : '正在初始化本机资料。首次打开可能稍慢，请稍候。',
              style: sub(c),
              textAlign: TextAlign.center,
            ),
            spacer(16),
            FilledButton(
              onPressed: () {
                setState(() => failed = false);
                _start();
              },
              child: const Text('重新打开'),
            ),
          ] else if (MediaQuery.disableAnimationsOf(c))
            const Text('正在打开本机资料')
          else
            const SizedBox(
              width: 22,
              height: 22,
              child: CircularProgressIndicator(strokeWidth: 2),
            ),
        ],
      ),
    ),
  );
  void back() {
    if (web) {
      if (openingTools) {
        _hideTools();
        return;
      }
      tools?.send({'type': 'back'});
      return;
    }
    if (tab != 0) setState(() => tab = 0);
  }

  @override
  Widget build(BuildContext context) {
    final controller = tools?.controller;
    return MaterialApp(
      title: '深理日常',
      debugShowCheckedModeBanner: false,
      scaffoldMessengerKey: messages,
      navigatorKey: nav,
      theme: dayTheme,
      darkTheme: nightTheme,
      themeMode: night ? ThemeMode.dark : ThemeMode.light,
      themeAnimationDuration: motionTime(context, slideTime),
      locale: const Locale('zh', 'CN'),
      supportedLocales: const [Locale('zh', 'CN')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      home: Builder(
        builder: (c) => PopScope(
          canPop: !web && tab == 0,
          onPopInvokedWithResult: (didPop, _) {
            if (!didPop) back();
          },
          child: AnnotatedRegion<SystemUiOverlayStyle>(
            value: night
                ? SystemUiOverlayStyle.light
                : SystemUiOverlayStyle.dark,
            child: Scaffold(
              appBar: web
                  ? AppBar(
                      toolbarHeight: 48,
                      leading: IconButton(
                        tooltip: '返回',
                        onPressed: back,
                        icon: const Icon(Icons.arrow_back_rounded),
                      ),
                      title: Text('深理日常', style: strong(16)),
                      centerTitle: true,
                      actions: [
                        IconButton(
                          tooltip: '关闭工具',
                          onPressed: () async {
                            if (openingTools) {
                              _hideTools();
                              return;
                            }
                            final handled = await tools?.requestDismiss();
                            if (!mounted ||
                                !c.mounted ||
                                !web ||
                                handled == true) {
                              return;
                            }
                            final yes = await showDialog<bool>(
                              context: c,
                              builder: (context) => AlertDialog(
                                title: const Text('返回应用？'),
                                content: const Text('已保存的数据会保留，未提交的表单可能会丢失。'),
                                actions: [
                                  TextButton(
                                    onPressed: () =>
                                        Navigator.pop(context, false),
                                    child: const Text('继续编辑'),
                                  ),
                                  TextButton(
                                    onPressed: () =>
                                        Navigator.pop(context, true),
                                    child: const Text('返回应用'),
                                  ),
                                ],
                              ),
                            );
                            if (yes == true && mounted) {
                              _hideTools();
                            }
                          },
                          icon: const Icon(Icons.close_rounded),
                        ),
                      ],
                    )
                  : null,
              body: SafeArea(
                bottom: web,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    if (data == null)
                      waiting(c)
                    else
                      Offstage(
                        offstage: web,
                        child: Dashboard(
                          key: ValueKey(dashboardGeneration),
                          data: data!,
                          now: now,
                          tab: tab,
                          select: (i) => setState(() => tab = i),
                          open: _open,
                          edit: _details,
                          notify: notify,
                          widgetEnabled: widgetEnabled,
                          notifications: _notifications,
                          exact: exact,
                          exactSettings: _openExact,
                          widgetChange: _widget,
                          refresh: _refresh,
                        ),
                      ),
                    if (controller != null)
                      Offstage(
                        key: ValueKey(controller),
                        offstage: !web,
                        child: ExcludeFocus(
                          excluding: !web,
                          child: WebViewWidget(controller: controller),
                        ),
                      ),
                    if (web && openingTools)
                      AbsorbPointer(
                        child: ColoredBox(
                          color: Theme.of(c).scaffoldBackgroundColor,
                          child: Center(
                            child: MediaQuery.disableAnimationsOf(c)
                                ? const Text('正在打开页面')
                                : const SizedBox.square(
                                    dimension: 24,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      semanticsLabel: '正在打开页面',
                                    ),
                                  ),
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              bottomNavigationBar: web || data == null
                  ? null
                  : DecoratedBox(
                      decoration: BoxDecoration(
                        border: Border(top: BorderSide(color: edge(c))),
                      ),
                      child: NavigationBar(
                        animationDuration: motionTime(c, slideTime),
                        selectedIndex: tab,
                        onDestinationSelected: (i) => setState(() => tab = i),
                        destinations: const [
                          NavigationDestination(
                            icon: Icon(Icons.wb_sunny_outlined),
                            selectedIcon: Icon(Icons.wb_sunny_rounded),
                            label: '今天',
                          ),
                          NavigationDestination(
                            icon: Icon(Icons.menu_book_outlined),
                            selectedIcon: Icon(Icons.menu_book_rounded),
                            label: '学业',
                          ),
                          NavigationDestination(
                            icon: Icon(Icons.apartment_outlined),
                            selectedIcon: Icon(Icons.apartment_rounded),
                            label: '校园',
                          ),
                          NavigationDestination(
                            icon: Icon(Icons.inbox_outlined),
                            selectedIcon: Icon(Icons.inbox_rounded),
                            label: '消息',
                          ),
                          NavigationDestination(
                            icon: Icon(Icons.person_outline_rounded),
                            selectedIcon: Icon(Icons.person_rounded),
                            label: '我的',
                          ),
                        ],
                      ),
                    ),
            ),
          ),
        ),
      ),
    );
  }
}
