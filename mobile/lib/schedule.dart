import 'dart:convert';

// DateTime values ending in "wall" carry China wall-clock fields in UTC, so
// changing the handset's time zone never moves a class to a different day.
const china = Duration(hours: 8);
DateTime wallNow() => DateTime.now().toUtc().add(china);
DateTime dayOf(DateTime wall) => DateTime.utc(wall.year, wall.month, wall.day);
DateTime monday(DateTime wall) =>
    dayOf(wall).subtract(Duration(days: wall.weekday - 1));
String keyOf(DateTime wall) => wall.toIso8601String().substring(0, 10);
String fmtDay(DateTime day) => '${day.month}月${day.day}日';
String weekday(DateTime day) => '周${'一二三四五六日'[day.weekday - 1]}';
String formatClock(DateTime dt) => dt.toIso8601String().substring(11, 16);
DateTime at(String date, String time) =>
    DateTime.parse('${date}T${time.isEmpty ? '00:00' : time}:00Z');
int epoch(DateTime wall) => wall.subtract(china).millisecondsSinceEpoch;
String text(dynamic value) => value is String ? value : '';
String quantity(num n) =>
    n.toStringAsFixed(2).replaceAll(RegExp(r'\.?0+$'), '');
List<Map<String, dynamic>> records(dynamic v) =>
    v is List ? v.whereType<Map<String, dynamic>>().toList() : [];

class Item {
  final String id,
      title,
      kind,
      date,
      endDate,
      start,
      end,
      location,
      teacher,
      seat;
  final bool done;
  final int lead;
  const Item({
    required this.id,
    required this.title,
    required this.kind,
    required this.date,
    required this.endDate,
    this.start = '',
    this.end = '',
    this.location = '',
    this.teacher = '',
    this.seat = '',
    this.done = false,
    this.lead = -1,
  });
  factory Item.from(Map<String, dynamic> m) => Item(
    id: text(m['id']),
    title: text(m['title']),
    kind: text(m['kind']),
    date: text(m['date']),
    endDate: text(m['endDate']).isEmpty ? text(m['date']) : text(m['endDate']),
    start: text(m['start']),
    end: text(m['end']),
    location: text(m['location']),
    teacher: text(m['teacher']),
    seat: text(m['seat']),
    done: m['done'] == true,
    lead: m['lead'] is int ? m['lead'] : -1,
  );
  DateTime get begins => at(date, start);
  DateTime get finishes => end.isNotEmpty
      ? at(endDate, end)
      : start.isEmpty
      ? at(endDate, '').add(const Duration(days: 1))
      : at(endDate, start).add(const Duration(minutes: 1));
  bool includes(DateTime wall) => includesKey(keyOf(wall));
  bool get academic => kind == '课程' || kind == '考试';
  bool includesKey(String k) {
    return date.compareTo(k) <= 0 &&
        endDate.compareTo(k) >= 0 &&
        !(date != endDate && k == endDate && end == '00:00');
  }

  bool todo(DateTime now) => !done && finishes.isAfter(now);
  String get period => start.isEmpty
      ? '全天'
      : end.isEmpty
      ? start
      : date == endDate
      ? '$start–$end'
      : '$start–${fmtDay(finishes)} $end';
  String get subtitle => [
    if (location.isNotEmpty) location,
    if (teacher.isNotEmpty) teacher,
    if (seat.isNotEmpty) '座位 $seat',
  ].join('　');
  String relative(DateTime now) {
    if (done) return '已完成';
    if (!finishes.isAfter(now)) return '已结束';
    if (!begins.isAfter(now)) return start.isEmpty ? '今天' : '进行中';
    final n = dayOf(begins).difference(dayOf(now)).inDays;
    if (n > 1) return '$n 天后';
    if (n == 1) return '明天';
    final mins = (begins.difference(now).inSeconds / 60).ceil();
    if (mins < 60) return '${mins < 1 ? 1 : mins} 分钟后';
    return '${mins ~/ 60} 小时${mins % 60 == 0 ? '' : ' ${mins % 60} 分钟'}后';
  }

  Map<String, dynamic> calendar() => {
    'title': title,
    'location': location,
    'start': epoch(begins),
    'end': epoch(
      end.isEmpty && start.isNotEmpty
          ? begins.add(const Duration(minutes: 45))
          : finishes,
    ),
    'allDay': start.isEmpty,
    'date': date,
    'endDate': endDate,
  };
}

class DailyData {
  final List<Item> events;
  final List<Map<String, dynamic>> grades, news;
  final String sync, mode, station, line, theme, termStart, termEnd;
  final String newsStatus;
  final bool direct;
  final num earned;
  final double? gpa;
  const DailyData({
    this.events = const [],
    this.grades = const [],
    this.news = const [],
    this.newsStatus = '',
    this.direct = true,
    this.sync = '未连接',
    this.mode = '',
    this.station = '瑶光区',
    this.line = 'A',
    this.theme = 'light',
    this.termStart = '',
    this.termEnd = '',
    this.earned = 0,
    this.gpa,
  });
  factory DailyData.from(Map<String, dynamic> m) {
    final stats = m['stats'] is Map ? m['stats'] as Map : {};
    final events = records(m['events']).map(Item.from).toList();
    events.sort((a, b) => a.begins.compareTo(b.begins));
    return DailyData(
      events: events,
      grades: records(m['grades']),
      news: records(m['news']),
      newsStatus: text(m['newsStatus']),
      direct: m['direct'] != false,
      sync: text(m['sync']),
      mode: text(m['mode']),
      station: text(m['station']),
      line: text(m['line']),
      theme: text(m['theme']),
      termStart: text(m['termStart']),
      termEnd: text(m['termEnd']),
      earned: stats['earned'] is num ? stats['earned'] : 0,
      gpa: stats['gpa'] is num ? (stats['gpa'] as num).toDouble() : null,
    );
  }
  List<Item> on(DateTime day, {bool classes = false}) {
    final key = keyOf(day);
    return events
        .where((v) => (!classes || v.academic) && v.includesKey(key))
        .toList();
  }

  // One range filter per strip. Reuse the same midnight-end rule as day details.
  List<int> classCounts(DateTime start) {
    final days = List.generate(7, (i) => keyOf(start.add(Duration(days: i))));
    final counts = List.filled(7, 0);
    for (final item in events) {
      if (!item.academic ||
          item.date.compareTo(days.last) > 0 ||
          item.endDate.compareTo(days.first) < 0) {
        continue;
      }
      for (var i = 0; i < 7; i++) {
        if (item.includesKey(days[i])) counts[i]++;
      }
    }
    return counts;
  }

  List<Item> ahead(DateTime now) =>
      events.where((e) => e.todo(now)).toList()..sort((a, b) {
        final aTimed = a.start.isNotEmpty && a.includes(now),
            bTimed = b.start.isNotEmpty && b.includes(now);
        if (aTimed != bTimed) return aTimed ? -1 : 1;
        return a.begins.compareTo(b.begins);
      });
  String week(DateTime day) {
    final k = keyOf(day);
    if (termStart.isEmpty ||
        k.compareTo(termStart) < 0 ||
        k.compareTo(termEnd) > 0) {
      return '';
    }
    return '第 ${dayOf(day).difference(at(termStart, '')).inDays ~/ 7 + 1} 周';
  }

  Map<String, dynamic> deviceSchedule(DateTime now) {
    final pending = events
        .where((e) => e.todo(now) && e.start.isNotEmpty)
        .toList();
    final reminders = <Map<String, dynamic>>[];
    for (final e in pending) {
      if (e.lead < 0) continue;
      final time = e.begins.subtract(Duration(minutes: e.lead));
      if (time.isAfter(now)) reminders.add({'at': epoch(time), 'id': e.id});
    }
    reminders.sort((a, b) => (a['at'] as int).compareTo(b['at'] as int));
    final items = pending
        .where((v) => v.kind == '课程' || v.kind == '考试')
        .take(70)
        .map(
          (e) => {
            'title': e.title,
            'location': e.location,
            'kind': e.kind,
            'start': epoch(e.begins),
            'end': epoch(e.finishes),
          },
        )
        .toList();
    return {
      'reminders': reminders.take(60).toList(),
      'items': items,
      'line': line,
      'station': station,
    };
  }

  String scheduleStamp(DateTime now) => jsonEncode(deviceSchedule(now));
}
