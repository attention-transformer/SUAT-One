import 'package:daily/dashboard.dart';
import 'package:daily/palette.dart';
import 'package:daily/schedule.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  final now = at('2026-12-28', '08:00');
  final sample = DailyData.from({
    'events': [
      {
        'id': 'a',
        'title': '未来技术与跨学科工程基础 2026 秋季测试',
        'location': '虚构教学大楼 101 · 请核对具体地点',
        'kind': '课程',
        'date': '2026-12-28',
        'start': '08:15',
        'end': '09:00',
        'lead': 10,
      },
      {
        'id': 'b',
        'title': '示例期末考试',
        'location': '虚构楼 503',
        'kind': '考试',
        'date': '2026-12-30',
        'start': '09:00',
        'end': '11:00',
        'lead': 60,
      },
    ],
    'news': [
      {
        'title': '关于一项虚构测试活动报名时间和地点调整的通知',
        'date': '2026-12-26',
        'sourceName': '测试栏目',
      },
    ],
    'grades': [
      {'title': '虚构课程', 'credits': 4, 'letter': 'B+'},
    ],
    'stats': {'gpa': 3.3, 'earned': 4},
    'termStart': '2026-08-24',
    'termEnd': '2027-01-12',
    'sync': '已连接',
    'mode': '本机数据库',
    'line': 'B',
    'station': '瑶光区',
  });
  Future<void> show(
    WidgetTester t,
    int tab, {
    double width = 390,
    double scale = 1,
    bool night = false,
    bool empty = false,
    OpenTools? onOpen,
  }) async {
    t.view.devicePixelRatio = 1;
    t.view.physicalSize = Size(width, 844);
    addTearDown(t.view.resetDevicePixelRatio);
    addTearDown(t.view.resetPhysicalSize);
    await t.pumpWidget(
      MaterialApp(
        theme: dailyTheme(night),
        localizationsDelegates: GlobalMaterialLocalizations.delegates,
        locale: const Locale('zh', 'CN'),
        supportedLocales: const [Locale('zh', 'CN')],
        home: MediaQuery(
          data: MediaQueryData(
            size: Size(width, 844),
            textScaler: TextScaler.linear(scale),
          ),
          child: Scaffold(
            body: Dashboard(
              now: now,
              data: empty ? const DailyData() : sample,
              tab: tab,
              select: (_) {},
              open:
                  onOpen ??
                  (
                    route, {
                    date,
                    event,
                    news,
                    action,
                    importKind,
                    add = false,
                  }) {},
              edit: (_) {},
              notify: false,
              widgetEnabled: false,
              notifications: (_) {},
              widgetChange: (_) {},
              refresh: () async {},
            ),
          ),
        ),
      ),
    );
    await t.pumpAndSettle();
  }

  for (final (width, scale, night) in [
    (320.0, 1.30, false),
    (390.0, 1.0, true),
    (900.0, 1.0, false),
  ]) {
    testWidgets('中文五个页面，宽 $width，字号 $scale，夜间 $night', (t) async {
      for (int i = 0; i < 5; i++) {
        await show(t, i, width: width, scale: scale, night: night);
        expect(t.takeException(), isNull);
        if (i == 1) {
          await t.tap(find.text('考试').first);
          await t.pumpAndSettle();
          expect(find.text('示例期末考试'), findsOneWidget);
          await t.tap(find.text('成绩').first);
          await t.pumpAndSettle();
          expect(find.text('3.30'), findsNothing);
          await t.tap(find.byTooltip('查看成绩'));
          await t.pumpAndSettle();
          expect(find.text('3.30'), findsOneWidget);
          expect(t.takeException(), isNull);
        }
        await t.drag(find.byType(ListView), const Offset(0, -900));
        await t.pumpAndSettle();
        expect(t.takeException(), isNull);
      }
    });
  }
  testWidgets('新设备能直接开始导入，校巴和体育场馆直达', (t) async {
    String latest = '';
    await show(
      t,
      0,
      empty: true,
      onOpen: (route, {date, event, news, action, importKind, add = false}) {
        latest = [route, importKind ?? action ?? ''].join('|');
      },
    );
    await t.tap(find.text('添加你的课表'));
    expect(latest, 'study/week|课程');
    await t.tap(find.text('校巴'));
    expect(latest, 'campus/bus|');
    await t.tap(find.text('场馆'));
    expect(latest, 'campus/places|sports');
  });
  testWidgets('切换日期和周次', (t) async {
    await show(t, 1);
    await t.tap(find.text('30'));
    await t.pumpAndSettle();
    expect(find.text('示例期末考试'), findsOneWidget);
    await t.tap(find.byTooltip('下一周'));
    await t.pumpAndSettle();
    expect(find.text('示例期末考试'), findsNothing);
    await t.tap(find.text('回到今天'));
    await t.pumpAndSettle();
    expect(find.textContaining('未来技术'), findsOneWidget);
  });
}
