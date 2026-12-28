import 'dart:convert';

import 'package:daily/schedule.dart';
import 'package:daily/local_tools.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final now = at('2026-12-28', '08:00');
  final sample = <String, dynamic>{
    'id': 'a',
    'title': '示例课程',
    'date': '2026-12-28',
    'start': '08:15',
    'end': '09:00',
    'kind': '课程',
    'lead': 10,
    'location': '测试楼 101',
    'teacher': '不应显示的教师',
    'seat': '不应显示的座位',
  };
  test('北京时区与周一锚点不受手机时区影响', () {
    expect(epoch(now), DateTime.utc(2026, 12, 28).millisecondsSinceEpoch);
    expect(keyOf(monday(at('2027-01-03', '23:59'))), '2026-12-28');
    expect(weekday(now), '周一');
    expect(quantity(10.0), '10');
    expect(quantity(3.75), '3.75');
  });
  test('午夜结束和跨天全天事件遵守日历约定', () {
    final e = Item.from({...sample, 'endDate': '2026-12-29', 'end': '00:00'});
    expect(e.includes(now), isTrue);
    expect(e.includes(at('2026-12-29', '00:00')), isFalse);
    expect(e.relative(now), '15 分钟后');
    expect(e.relative(e.begins), '进行中');
    expect(e.relative(e.finishes), '已结束');
    final all = Item.from({
      ...sample,
      'start': '',
      'end': '',
      'endDate': '2026-12-29',
    });
    expect(all.calendar()['allDay'], isTrue);
    expect(all.calendar()['end'], epoch(at('2026-12-30', '00:00')));
  });
  test('已完成、全天、已过时间的日程不生成通知', () {
    final data = DailyData.from({
      'events': [
        sample,
        {...sample, 'id': 'other', 'start': '08:10', 'lead': 15, 'kind': '待办'},
        {...sample, 'id': 'done', 'done': true},
        {...sample, 'start': '', 'end': ''},
      ],
      'grades': [
        {'letter': 'A'},
      ],
      'stats': {'earned': 6.5, 'gpa': 4},
      'termStart': '2026-12-21',
      'termEnd': '2027-01-14',
    });
    expect(data.gpa, 4);
    expect(data.earned, 6.5);
    expect(data.week(now), '第 2 周');
    expect(data.week(at('2027-01-16', '00:01')), '');
    expect(data.ahead(now).first.id, 'other');
    final plan = data.deviceSchedule(now);
    expect(plan['reminders'], [
      {'at': epoch(at('2026-12-28', '08:05')), 'id': 'a'},
    ]);
    expect((plan['items'] as List).length, 1);
    expect(jsonEncode(plan), isNot(contains('不应显示')));
    expect(jsonEncode(plan), isNot(contains('grades')));
  });
  test('优先保留最近 60 条提醒，避免超出系统队列', () {
    final data = DailyData.from({
      'events': List.generate(
        104,
        (i) => {
          ...sample,
          'date': keyOf(now.add(Duration(days: i))),
          'id': 'event$i',
        },
      ),
    });
    final plan = data.deviceSchedule(now);
    expect(plan['reminders'].length, 60);
    expect(plan['items'].length, 70);
    expect(plan['reminders'].last['id'], 'event59');
  });
  test('外链拒绝注入、文件协议、带凭证和本机工具地址', () {
    for (final bad in [
      'javascript:alert(1)',
      'file:///tmp/name',
      'http://127.0.0.1:26731/',
      'https://user:pw@suat-sz.edu.cn',
      'data:text/plain,a',
      'http://localhost/',
    ]) {
      expect(mayOpen(Uri.tryParse(bad)), isFalse);
    }
    expect(mayOpen(Uri.parse('https://www.suat-sz.edu.cn/')), isTrue);
  });
}
