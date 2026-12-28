import 'package:material_ui/material_ui.dart';

import 'palette.dart';
import 'schedule.dart';

typedef OpenTools = void Function(
  String route, {
  String? date,
  String? event,
  String? news,
  String? action,
  String? importKind,
  bool add,
});

class Dashboard extends StatefulWidget {
  final DailyData data;
  final DateTime now;
  final int tab;
  final ValueChanged<int> select;
  final OpenTools open;
  final ValueChanged<Item> edit;
  final bool notify, widgetEnabled;
  final bool? exact;
  final VoidCallback? exactSettings;
  final ValueChanged<bool> notifications, widgetChange;
  final Future<void> Function() refresh;
  const Dashboard({
    super.key,
    required this.data,
    required this.now,
    required this.tab,
    required this.select,
    required this.open,
    required this.edit,
    required this.notify,
    this.exact,
    this.exactSettings,
    required this.widgetEnabled,
    required this.notifications,
    required this.widgetChange,
    required this.refresh,
  });
  @override
  State<Dashboard> createState() => _DashboardState();
}

class _DashboardState extends State<Dashboard> {
  DailyData get data => widget.data;
  DateTime get now => widget.now;
  OpenTools get open => widget.open;
  late DateTime selected = dayOf(now);
  int panel = 0;
  bool shown = false;
  @override
  void didUpdateWidget(covariant Dashboard oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.tab != widget.tab) shown = false;
    if (keyOf(selected) == keyOf(oldWidget.now) &&
        keyOf(now) != keyOf(oldWidget.now)) {
      selected = dayOf(now);
    }
  }

  @override
  Widget build(BuildContext context) {
    final titles = ['今天', '学业', '校园', '消息', '我的'];
    final week = data.week(now);
    final c = context;
    final list = switch (widget.tab) {
      0 => today(c),
      1 => study(c),
      2 => campus(c),
      3 => inbox(c),
      _ => mine(c),
    };
    return RefreshIndicator(
      onRefresh: widget.refresh,
      child: ListView(
        key: PageStorageKey('tab${widget.tab}'),
        padding: EdgeInsets.fromLTRB(
          MediaQuery.sizeOf(c).width < 360 ? 14 : 20,
          14,
          MediaQuery.sizeOf(c).width < 360 ? 14 : 20,
          32,
        ),
        physics: const AlwaysScrollableScrollPhysics(),
        children:
            [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (widget.tab == 0)
                              Padding(
                                padding: const EdgeInsets.only(bottom: 3),
                                child: Text(
                                  [
                                    fmtDay(now),
                                    weekday(now),
                                    if (week.isNotEmpty) week,
                                  ].join('  ·  '),
                                  style: sub(c),
                                ),
                              ),
                            Semantics(
                              header: true,
                              child: Text(
                                titles[widget.tab],
                                style: strong(29),
                              ),
                            ),
                          ],
                        ),
                      ),
                      if (widget.tab != 4)
                        IconButton(
                          tooltip: '搜索校园',
                          icon: const Icon(Icons.search_rounded),
                          onPressed: () => open('home', action: 'search'),
                        ),
                      if (widget.tab == 0 || widget.tab == 1)
                        IconButton.filled(
                          tooltip: '新建日程',
                          onPressed: () => open(
                            'study/agenda',
                            add: true,
                            date: keyOf(widget.tab == 1 ? selected : now),
                          ),
                          icon: const Icon(Icons.add_rounded),
                          style: IconButton.styleFrom(
                            minimumSize: const Size(48, 48),
                          ),
                        ),
                      if (widget.tab == 4)
                        IconButton(
                          tooltip: '设置与备份',
                          onPressed: () => open('me/settings'),
                          icon: const Icon(Icons.settings_outlined),
                        ),
                    ],
                  ),
                  spacer(18),
                  if (data.mode.isNotEmpty && data.mode != '本机数据库')
                    note(c, '当前使用${data.mode}。请先导出一份备份，避免丢失更改。'),
                  if (['请核对冲突', '稍后重试'].contains(data.sync)) ...[
                    block(c, [
                      cell(
                        c,
                        Icons.sync_problem_outlined,
                        '同步${data.sync}',
                        () => open('me/connect'),
                        subtitle: '本机修改已保留，点击查看详情。',
                      ),
                    ]),
                    spacer(),
                  ],
                  ...list,
                ]
                .map(
                  (w) => Align(
                    alignment: Alignment.topCenter,
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 760),
                      child: SizedBox(width: double.infinity, child: w),
                    ),
                  ),
                )
                .toList(),
      ),
    );
  }

  List<Widget> today(BuildContext c) {
    final current = data.on(now);
    final next = data.ahead(now).firstOrNull;
    final exams = data.ahead(now).where((e) => e.kind == '考试').toList();
    return [
      focus(c, next),
      spacer(12),
      shortcuts(c, [
        (Icons.calendar_view_week_outlined, '课表', () => widget.select(1)),
        (Icons.directions_bus_outlined, '校巴', () => open('campus/bus')),
        (Icons.meeting_room_outlined, '教室', () => open('study/rooms')),
        (
          Icons.sports_basketball_outlined,
          '场馆',
          () => open('campus/places', action: 'sports'),
        ),
      ]),
      if (exams.isNotEmpty && exams.first.id != next?.id) ...[
        heading(c, '近期考试', '查看全部', () => open('study/exams')),
        block(c, [record(c, exams.first, withDate: true)]),
      ],
      if (current.isNotEmpty) ...[
        heading(c, '今日安排', '日历', () => open('study/agenda')),
        block(c, [for (final e in current) record(c, e)]),
      ] else if (data.events.isNotEmpty) ...[
        heading(c, '今日安排', '日历', () => open('study/agenda')),
        block(c, [
          cell(
            c,
            Icons.event_available_outlined,
            '今天没有安排',
            () => open('study/agenda', date: keyOf(now), add: true),
            subtitle: '添加待办或提醒',
          ),
        ]),
      ],
      if (data.news.isNotEmpty) ...[
        heading(c, '校园消息', '全部消息', () => widget.select(3)),
        block(c, data.news.take(3).map((e) => newsRow(c, e)).toList()),
      ],
      if (data.events.isEmpty) ...[
        heading(c, '开始使用'),
        block(c, [
          cell(
            c,
            Icons.devices_outlined,
            '从电脑同步',
            () => open('me/connect'),
            subtitle: '已在深理日常记录过课程或考试？',
          ),
          cell(c, Icons.file_open_outlined, '导入备份', () => open('me/settings')),
        ]),
      ],
    ];
  }

  Widget focus(BuildContext c, Item? next) {
    final empty = data.events.isEmpty;
    final label = next == null ? (empty ? '添加你的课表' : '接下来没有安排') : next.title;
    final title = next == null
        ? (empty ? '深理日常' : '日程')
        : [next.kind, next.relative(now)].join('  ·  ');
    final details = next == null
        ? (empty ? '支持教务导出表格和日历文件' : '可以提前记下明天的事')
        : [
            if (!next.includes(now)) fmtDay(next.begins),
            next.period,
            if (next.location.isNotEmpty) next.location,
          ].join('  ·  ');
    void tap() {
      if (next != null) {
        widget.edit(next);
      } else if (empty) {
        open('study/week', importKind: '课程');
      } else {
        open('study/agenda', add: true, date: keyOf(now));
      }
    }

    return Semantics(
      button: true,
      child: Material(
        borderRadius: curve,
        color: const Color(0xff103e34),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: tap,
          child: Stack(
            children: [
              Positioned.fill(
                child: Ink.image(
                  image: const AssetImage('assets/campus/assets/panorama.webp'),
                  alignment: const Alignment(.35, .2),
                  fit: BoxFit.cover,
                ),
              ),
              Positioned.fill(
                child: Ink(
                  decoration: const BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.centerLeft,
                      end: Alignment.centerRight,
                      stops: [0, .65, 1],
                      colors: [
                        Color(0xfc092e25),
                        Color(0xc4104639),
                        Color(0x63225146),
                      ],
                    ),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 18, 18, 19),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            title,
                            style: strong(14, color: const Color(0xffecfff4)),
                          ),
                        ),
                        const Icon(
                          Icons.arrow_forward_rounded,
                          size: 20,
                          color: Colors.white,
                        ),
                      ],
                    ),
                    spacer(next == null ? 36 : 30),
                    Text(
                      label,
                      style: strong(24, color: Colors.white),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                    spacer(6),
                    Text(
                      details,
                      style: const TextStyle(
                        fontSize: 14,
                        color: Colors.white,
                        height: 1.55,
                        fontFeatures: figures,
                      ),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget shortcuts(
    BuildContext c,
    List<(IconData, String, VoidCallback)> actions,
  ) => Material(
    color: sheet(c),
    borderRadius: curve,
    clipBehavior: Clip.antiAlias,
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final (icon, label, tap) in actions)
          Expanded(
            child: InkWell(
              onTap: tap,
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 15),
                child: Column(
                  children: [
                    Icon(icon, color: accent(c), size: 24),
                    spacer(7),
                    Text(
                      label,
                      style: strong(13.5),
                      textAlign: TextAlign.center,
                    ),
                  ],
                ),
              ),
            ),
          ),
      ],
    ),
  );
  Widget record(BuildContext c, Item e, {bool withDate = false}) {
    final status = e.relative(now);
    final active = status == '进行中';
    final done = e.done || !e.finishes.isAfter(now);
    final color = done ? muted(c) : accent(c);
    return InkWell(
      onTap: () => widget.edit(e),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              width: MediaQuery.textScalerOf(c).scale(57).clamp(57, 91),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    withDate
                        ? '${e.begins.month}/${e.begins.day}'
                        : e.start.isEmpty
                        ? '全天'
                        : e.start,
                    style: strong(15.5, color: color),
                  ),
                  if (withDate || e.end.isNotEmpty)
                    Text(withDate ? e.start : e.end, style: sub(c)),
                ],
              ),
            ),
            const SizedBox(width: 11),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    e.title,
                    style: strong(16, color: done ? muted(c) : null),
                  ),
                  if (e.subtitle.isNotEmpty) ...[
                    spacer(4),
                    Text(e.subtitle, style: sub(c)),
                  ],
                  if (active || done || withDate) ...[
                    spacer(4),
                    Text(
                      status,
                      style: sub(c)
                          .copyWith(color: color, fontWeight: FontWeight.w600),
                    ),
                  ],
                ],
              ),
            ),
            Icon(Icons.chevron_right_rounded, size: 19, color: muted(c)),
          ],
        ),
      ),
    );
  }

  Widget newsRow(BuildContext c, Map<String, dynamic> row) {
    final date = text(row['date']);
    return InkWell(
      onTap: () => open('inbox/news', news: text(row['id'])),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 15, 17, 15),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              text(row['title']),
              maxLines: 3,
              overflow: TextOverflow.ellipsis,
              style: strong(
                15.5,
                color: row['read'] == true ? muted(c) : null,
              ).copyWith(height: 1.55),
            ),
            spacer(6),
            Text(
              [
                text(row['sourceName']),
                date.isNotEmpty ? date.replaceAll('-', '/') : '日期待核',
              ].join('  ·  '),
              style: sub(c),
            ),
          ],
        ),
      ),
    );
  }

  List<Widget> study(BuildContext c) {
    final start = monday(selected);
    final days = List.generate(7, (i) => start.add(Duration(days: i)));
    final current = keyOf(now) == keyOf(selected);
    final courses = data.on(selected, classes: true);
    final exams = data.events.where((e) => e.kind == '考试').toList();
    final future = exams.where((e) => e.todo(now)).toList();
    final w = data.week(selected);
    void shift(int d) =>
        setState(() => selected = selected.add(Duration(days: d)));
    return [
      Row(
        children: [
          for (int i = 0; i < 3; i++)
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 3),
                child: Semantics(
                  selected: i == panel,
                  child: TextButton(
                    style: TextButton.styleFrom(
                      backgroundColor: panel == i ? accent(c) : sheet(c),
                      foregroundColor: panel == i
                          ? Theme.of(c).colorScheme.onPrimary
                          : muted(c),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                    ),
                    onPressed: () => setState(() {
                      panel = i;
                      shown = false;
                    }),
                    child: Text(['课表', '考试', '成绩'][i], style: strong(15)),
                  ),
                ),
              ),
            ),
        ],
      ),
      if (panel == 0) ...[
        spacer(14),
        block(c, [
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 3),
            child: Row(
              children: [
                IconButton(
                  tooltip: '上一周',
                  onPressed: () => shift(-7),
                  icon: const Icon(Icons.chevron_left_rounded),
                ),
                Expanded(
                  child: Text(
                    '${selected.year}年${selected.month}月${w.isEmpty ? '' : '  ·  $w'}',
                    textAlign: TextAlign.center,
                    style: strong(16),
                  ),
                ),
                IconButton(
                  tooltip: '下一周',
                  onPressed: () => shift(7),
                  icon: const Icon(Icons.chevron_right_rounded),
                ),
              ],
            ),
          ),
          GestureDetector(
            onHorizontalDragEnd: (details) {
              if ((details.primaryVelocity ?? 0).abs() > 180) {
                shift(details.primaryVelocity! < 0 ? 7 : -7);
              }
            },
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
              child: Row(
                children: [
                  for (final day in days)
                    Expanded(
                      child: Semantics(
                        button: true,
                        selected: keyOf(day) == keyOf(selected),
                        label:
                            '${fmtDay(day)} ${weekday(day)}，${data.on(day, classes: true).length} 项',
                        excludeSemantics: true,
                        child: InkWell(
                          borderRadius: BorderRadius.circular(12),
                          onTap: () => setState(() => selected = day),
                          child: dayCell(c, day),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ]),
        heading(
          c,
          '${fmtDay(selected)}  ${weekday(selected)}',
          current ? '整周课表' : '回到今天',
          () => current
              ? open('study/week', date: keyOf(selected))
              : setState(() => selected = dayOf(now)),
        ),
        block(
          c,
          courses.isEmpty
              ? [
                  cell(
                    c,
                    Icons.calendar_today_outlined,
                    '尚无课程或考试',
                    () => open('study/week', date: keyOf(selected)),
                    subtitle: '打开周课表添加或调整课程',
                  ),
                ]
              : courses.map((e) => record(c, e)).toList(),
        ),
        spacer(),
        block(c, [
          cell(
            c,
            Icons.upload_file_outlined,
            '导入课表',
            () => open('study/week', importKind: '课程'),
          ),
          cell(
            c,
            Icons.meeting_room_outlined,
            '查教室排课',
            () => open('study/rooms', date: keyOf(selected)),
          ),
          cell(
            c,
            Icons.event_note_outlined,
            '全部日程',
            () => open('study/agenda', date: keyOf(selected)),
          ),
        ]),
      ] else if (panel == 1) ...[
        heading(c, '待考 ${future.length} 门', '考试日历', () => open('study/exams')),
        if (future.isNotEmpty)
          block(c, future.map((e) => record(c, e, withDate: true)).toList()),
        if (future.isEmpty) note(c, '本机尚无待考记录。导入考试安排，或在考试日历里手动添加。'),
        spacer(),
        block(c, [
          cell(
            c,
            Icons.upload_file_outlined,
            '导入考试安排',
            () => open('study/exams', importKind: '考试'),
          ),
        ]),
        if (exams.length > future.length) ...[
          heading(c, '已结束'),
          block(
            c,
            exams.reversed
                .where((v) => !v.todo(now))
                .take(12)
                .map((e) => record(c, e, withDate: true))
                .toList(),
          ),
        ],
      ] else ...[
        heading(c, '成绩与绩点', '全部记录', () => open('study/grades')),
        if (data.grades.isNotEmpty) ...[
          block(c, [
            InkWell(
              onTap: () => setState(() => shown = !shown),
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 20,
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: stat(
                        c,
                        '加权绩点',
                        shown ? data.gpa?.toStringAsFixed(2) ?? '—' : '•••',
                      ),
                    ),
                    Expanded(
                      child: stat(
                        c,
                        '已获学分',
                        shown ? quantity(data.earned) : '•••',
                      ),
                    ),
                    IconButton(
                      tooltip: shown ? '隐藏成绩' : '查看成绩',
                      onPressed: () => setState(() => shown = !shown),
                      icon: Icon(
                        shown
                            ? Icons.visibility_off_outlined
                            : Icons.visibility_outlined,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            if (shown)
              for (final row in data.grades.take(20))
                cell(
                  c,
                  Icons.school_outlined,
                  text(row['title']),
                  () => open('study/grades'),
                  subtitle: [
                    if (text(row['term']).isNotEmpty) text(row['term']),
                    '${row['credits']} 学分',
                    if (row['omit'] == true) '已排除',
                  ].join(' · '),
                  value: text(row['letter']),
                ),
          ]),
          note(c, '根据本机记录估算，最终以教务系统为准。'),
        ] else
          note(c, '还没有成绩记录。导入教务导出文件后，可以按学期查看绩点和学分。'),
        block(c, [
          cell(
            c,
            Icons.upload_file_outlined,
            '导入成绩',
            () => open('study/grades', importKind: '成绩'),
          ),
          cell(
            c,
            Icons.calculate_outlined,
            '目标绩点测算',
            () => open('study/grades'),
          ),
        ]),
      ],
      heading(c, '学习工具'),
      block(c, [
        cell(
          c,
          Icons.account_balance_outlined,
          '连接学校教务',
          () => open('study/week', action: 'education'),
          subtitle: '登录原站后，核对课表、考试或成绩',
        ),
        cell(c, Icons.school_outlined, '培养与转专业', () => open('study/planner')),
        cell(c, Icons.functions_outlined, '学习工具', () => open('study/tools')),
        cell(
          c,
          Icons.devices_outlined,
          '连接与同步',
          () => open('me/connect'),
          value: data.sync,
        ),
      ]),
    ];
  }

  Widget dayCell(BuildContext c, DateTime d) {
    final busy = data.on(d, classes: true).isNotEmpty;
    final isToday = keyOf(d) == keyOf(now);
    final picked = keyOf(d) == keyOf(selected);
    final color = picked
        ? Theme.of(c).colorScheme.onPrimary
        : isToday
        ? accent(c)
        : Theme.of(c).colorScheme.onSurface;
    return Ink(
      decoration: BoxDecoration(
        color: picked ? accent(c) : null,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Column(
          children: [
            Text(
              isToday ? '今' : weekday(d).substring(1),
              style: sub(c).copyWith(color: picked ? color : muted(c)),
            ),
            spacer(4),
            FittedBox(
              fit: BoxFit.scaleDown,
              child: Text('${d.day}', style: strong(17, color: color)),
            ),
            spacer(5),
            Container(
              width: 4,
              height: 4,
              decoration: BoxDecoration(
                color: busy ? (picked ? color : accent(c)) : Colors.transparent,
                shape: BoxShape.circle,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget stat(BuildContext c, String name, String value) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(name, style: sub(c)),
      spacer(5),
      Text(value, style: strong(23, color: accent(c))),
    ],
  );
  List<Widget> campus(BuildContext c) => [
    block(c, [
      cell(
        c,
        Icons.directions_bus_outlined,
        '校园巴士',
        () => open('campus/bus'),
        subtitle: '${data.line} 线 · ${data.station}　查看正式站牌',
      ),
      cell(
        c,
        Icons.meeting_room_outlined,
        '查教室',
        () => open('study/rooms'),
        subtitle: '按教学楼和时段筛选排课记录',
      ),
      cell(
        c,
        Icons.sports_basketball_outlined,
        '体育场馆',
        () => open('campus/places', action: 'sports'),
        subtitle: '预约和余量请在体适能 App 确认',
      ),
      cell(c, Icons.place_outlined, '校园设施', () => open('campus/places')),
    ]),
    heading(c, '办事与生活'),
    block(c, [
      cell(c, Icons.apps_outlined, '校园办事', () => open('campus/services')),
      cell(
        c,
        Icons.receipt_long_outlined,
        '水电、快递与报修',
        () => open('campus/life'),
      ),
      cell(c, Icons.menu_book_outlined, '学生手册', () => open('campus/handbook')),
      cell(c, Icons.checklist_outlined, '新生清单', () => open('campus/fresh')),
    ]),
    heading(c, '校园探索'),
    block(c, [
      cell(c, Icons.mic_none_rounded, '讲座与活动', () => open('explore/events')),
      cell(c, Icons.groups_outlined, '导师与科研', () => open('explore/mentors')),
      cell(c, Icons.emoji_events_outlined, '科研与竞赛', () => open('explore/labs')),
      cell(c, Icons.people_outline, '社团与同学互助', () => open('explore/clubs')),
    ]),
  ];
  List<Widget> inbox(BuildContext c) => [
    block(c, [
      cell(
        c,
        Icons.refresh_rounded,
        data.direct ? '更新公开消息' : '移动服务',
        () => data.direct
            ? open('inbox/news', action: 'phoneNews')
            : open('me/connect'),
        subtitle: data.newsStatus.isEmpty ? '在手机上检查校园动态' : data.newsStatus,
      ),
      cell(
        c,
        Icons.newspaper_outlined,
        '日报与周报',
        () => open('inbox/briefs'),
        subtitle: '按来源查看公众号和校内动态',
      ),
      cell(
        c,
        Icons.bookmark_border_rounded,
        '我的关注',
        () => open('inbox/subscriptions'),
      ),
      cell(
        c,
        Icons.mail_outline_rounded,
        '校园邮件',
        () => open('inbox/mail'),
        subtitle: '导入的邮件只留在这台设备',
      ),
    ]),
    heading(c, '校园消息', '筛选', () => open('inbox/news')),
    if (data.news.isNotEmpty)
      block(c, data.news.map((e) => newsRow(c, e)).toList())
    else
      note(c, '暂无可显示的条目。'),
    block(c, [
      cell(c, Icons.fact_check_outlined, '数据来源与更新时间', () => open('me/sources')),
    ]),
  ];
  List<Widget> mine(BuildContext c) => [
    block(c, [
      cell(
        c,
        Icons.devices_outlined,
        '连接与同步',
        () => open('me/connect'),
        value: data.sync,
      ),
      cell(c, Icons.bookmark_outline, '我的收藏', () => open('me/saved')),
      cell(c, Icons.settings_outlined, '设置与备份', () => open('me/settings')),
    ]),
    heading(c, '本机提醒与小组件'),
    block(c, [
      SwitchListTile(
        title: Text('日程提醒', style: strong(16)),
        subtitle: Text('按每条日程设置的提前时间发送，锁屏不显示内容。', style: sub(c)),
        value: widget.notify,
        onChanged: widget.notifications,
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      ),
      if (widget.notify && widget.exact != null)
        cell(
          c,
          Icons.alarm_on_outlined,
          '准时提醒',
          widget.exactSettings ?? () {},
          value: widget.exact == true ? '已允许' : '系统默认',
          subtitle: widget.exact == true
              ? '系统已允许按设定时间安排通知。'
              : '普通提醒可能延迟，点按前往系统闹钟与提醒设置。',
        ),
      SwitchListTile(
        title: Text('在小组件显示课表', style: strong(16)),
        subtitle: Text('开启后可在桌面看到下一节课或考试的名称、时间和地点。', style: sub(c)),
        value: widget.widgetEnabled,
        onChanged: widget.widgetChange,
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      ),
    ]),
    note(c, '长按手机桌面添加「深理日常」小组件。提醒按北京时间设置，最多保留接下来 60 条。省电模式可能延迟通知。'),
    heading(c, '关于'),
    block(c, [
      cell(c, Icons.info_outline_rounded, '数据与来源', () => open('me/sources')),
      cell(c, Icons.open_in_browser_rounded, '完整功能', () => open('home')),
    ]),
    note(c, '深理日常 2.0 测试版 · 同学独立开发\n请以学校和服务提供方的正式信息为准。'),
  ];
}
