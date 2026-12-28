import 'dart:convert';

import 'package:daily/school_window.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  const site = 'https://jw.suat-sz.edu.cn/student/for-std/';
  test('学校登录页和任意外链都不可读取，只接收四类教务结果', () {
    for (final url in [
      'https://jw.suat-sz.edu.cn/login',
      'https://sso.suat-sz.edu.cn/student/for-std/course-table',
      'https://x@jw.suat-sz.edu.cn/student/for-std/course-table',
      'http://jw.suat-sz.edu.cn/student/for-std/course-table',
      'https://jw.suat-sz.edu.cn.test.invalid/student/for-std/grade/sheet',
      '${site}exam-arrange-other',
      '${site}grade/sheet-test',
      'file:///tmp/test',
    ]) {
      expect(schoolPage(Uri.tryParse(url)), isNull);
    }
    expect(schoolPage(Uri.parse('${site}course-table')), 'courses');
    expect(schoolPage(Uri.parse('${site}exam-arrange?term=1')), 'exams');
    expect(schoolPage(Uri.parse('${site}grade/sheet/')), 'grades');
    expect(schoolPage(Uri.parse('${site}lesson-search')), 'rooms');
    expect(schoolSite(Uri.parse('https://login.suat-sz.edu.cn/')), isTrue);
    expect(
      schoolSite(Uri.parse('https://login.suat-sz.edu.cn.example.com/')),
      isFalse,
    );
  });
  test('两种系统网页组件返回的中文数据都保持为文本', () {
    const sample = '#["课程", "光学实验"]';
    expect(webValue(sample), sample);
    expect(webValue(jsonEncode(sample)), sample);
    expect(webValue('#123'), '#123');
  });
}
