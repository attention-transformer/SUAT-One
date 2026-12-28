import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

import 'palette.dart';

const _host = 'jw.suat-sz.edu.cn';
const _paths = {
  'courses': '/student/for-std/course-table',
  'exams': '/student/for-std/exam-arrange',
  'grades': '/student/for-std/grade/sheet',
  'rooms': '/student/for-std/course-table',
};
const _items = {'courses': '个人课表', 'exams': '考试安排', 'grades': '成绩单'};
const _issues = {
  'login': '请在学校页面完成登录，再进入课表、考试、成绩或全校开课查询。',
  'change': '页面或学期发生了变化，请重新核对。',
  'semester': '请选择学期，等课表加载完成后再试。',
  'table': '当前页没有可核对的表格。请先查询，或在原站导出后导入文件。',
  'rooms': '开课查询的学期或列名无法核实，请筛选一个学期后再试。',
  'empty': '原站未返回本学期的课表。本机已有记录保持不变。',
  'calendar': '课表日期无法核实，请核对学校校历。',
  'size': '表格内容较多，请在原站缩小范围后重试。',
  'error': '暂时无法读取。请确认网络与页面状态，也可导入学校导出的文件。',
};
bool schoolSite(Uri? u) =>
    u != null &&
    u.scheme == 'https' &&
    u.userInfo.isEmpty &&
    !u.hasPort &&
    (u.host == 'suat-sz.edu.cn' || u.host.endsWith('.suat-sz.edu.cn'));
String? schoolPage(Uri? u) {
  if (!schoolSite(u) || u!.host != _host) return null;
  final path = RegExp(
    r'^/student/for-std/(course-table|exam-arrange|grade/sheet|lesson-search|course-search|lesson-table)(?:/|$)',
  ).firstMatch(u.path)?[1];
  return switch (path) {
    'course-table' => 'courses',
    'exam-arrange' => 'exams',
    'grade/sheet' => 'grades',
    null => null,
    _ => 'rooms',
  };
}

Object? webValue(Object raw) {
  if (raw is! String) return raw;
  try {
    return jsonDecode(raw);
  } on FormatException {
    return raw;
  }
}

/// User-facing sign-in only. Unlike LocalTools this WebView has no Javascript
/// channel. Never inspect password fields, cookies, auth headers or storage.
class SchoolWindow extends StatefulWidget {
  final String kind;
  const SchoolWindow({super.key, required this.kind});
  @override
  State<SchoolWindow> createState() => _SchoolWindowState();
}

class _SchoolWindowState extends State<SchoolWindow> {
  final controller = WebViewController();
  late String target;
  String domain = '正在打开校方页面', issue = '';
  bool ready = false, reading = false;
  int generation = 0, progress = 0;
  @override
  void initState() {
    super.initState();
    target = _paths.containsKey(widget.kind) ? widget.kind : 'courses';
    unawaited(_prepare());
  }

  void warn(String message) {
    if (mounted) setState(() => issue = message);
  }

  Future<void> _prepare() async {
    try {
      final engine = controller.platform;
      if (engine is AndroidWebViewController) {
        await engine.setAllowFileAccess(false);
        await engine.setOnShowFileSelector((_) async => []);
      }
      await controller.setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: (r) {
            if (schoolSite(Uri.tryParse(r.url))) {
              return NavigationDecision.navigate;
            }
            if (r.isMainFrame) warn('该链接不在校方网站范围内，已停止跳转。可以退出后使用系统浏览器。');
            return NavigationDecision.prevent;
          },
          onPageStarted: (url) {
            generation++;
            if (!mounted) return;
            final uri = Uri.tryParse(url);
            setState(() {
              domain = schoolSite(uri) ? uri!.host : '正在检查校方地址';
              progress = 0;
              issue = '';
            });
          },
          onProgress: (value) {
            if (mounted) setState(() => progress = value);
          },
          onPageFinished: (url) {
            if (!mounted) return;
            final uri = Uri.tryParse(url);
            setState(() {
              domain = schoolSite(uri) ? uri!.host : '无法核实页面地址';
              progress = 100;
            });
          },
          onWebResourceError: (error) {
            if (error.isForMainFrame == true) warn('原站未能加载，请检查网络后重试。');
          },
        ),
      );
      await controller.setJavaScriptMode(JavaScriptMode.unrestricted);
      if (!mounted) return;
      setState(() => ready = true);
      await _go(target);
    } catch (_) {
      warn('未能打开学校页面，请检查设备的网页组件。');
    }
  }

  Future<void> _go(String kind) async {
    if (!mounted || reading || !_paths.containsKey(kind)) return;
    setState(() {
      target = kind;
      issue = '';
    });
    try {
      await controller.loadRequest(Uri.https(_host, _paths[kind]!));
    } catch (_) {
      warn('未能打开教务页，请稍后重试。');
    }
  }

  Future<void> _resetWeb() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('清除应用内网页会话？'),
        content: const Text(
          '这会清除本应用各网页的 Cookie 和教务网页缓存。已导入的日程和成绩会保留。请先在学校页面退出账号。',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('取消'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('清除会话'),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      await WebViewCookieManager().clearCookies();
      await controller.clearCache();
      if (mounted) Navigator.pop(context);
    } catch (_) {
      warn('未能清除全部会话，请在学校页面确认已退出。');
    }
  }

  Future<void> _menu(String action) async {
    if (reading || !ready) return;
    try {
      if (action == 'reset') {
        await _resetWeb();
        return;
      }
      if (action == 'back') {
        if (await controller.canGoBack()) {
          await controller.goBack();
        } else {
          warn('这里已经是第一个页面。');
        }
      } else if (action == 'refresh') {
        await controller.reload();
      } else {
        await _go(action);
      }
    } catch (_) {
      warn('学校页面暂时无法响应。');
    }
  }

  Future<void> _read() async {
    if (!mounted || !ready || reading) return;
    final serial = generation;
    final key = jsonEncode(
      'daily${Random.secure().nextInt(0x7fffffff).toRadixString(16)}',
    );
    final token = 'globalThis[$key]';
    final src = await controller.currentUrl().catchError((_) => null);
    if (!mounted || generation != serial || reading) return;
    final mode = schoolPage(Uri.tryParse(src ?? ''));
    if (mode == null) {
      warn(_issues['login']!);
      return;
    }
    setState(() {
      reading = true;
      issue = '';
    });
    bool valid() => mounted && serial == generation;
    try {
      final reader = await rootBundle.loadString('assets/academic-reader.js');
      if (!valid()) return;
      // A plain string is pulled from this same document. No callback from
      // untrusted JS to application code, no script evaluation on sign-in pages.
      await controller.runJavaScript('''
    (function(){
      if(location.origin!=='https://jw.suat-sz.edu.cn'||document.querySelector('input[type=password]'))return;
      if(!/^\\/student\\/for-std\\/(?:course-table|exam-arrange|grade\\/sheet|lesson-search|course-search|lesson-table)(?:\\/|\$)/.test(location.pathname))return;
      $reader
      $token='';
      const write=(data)=>{
       const text=JSON.stringify(data);
       if(Object.prototype.hasOwnProperty.call(globalThis,$key))$token=text.length>2800000?'{"issue":"size"}':text;
      };
      DailyAcademic.read().then(write).catch(()=>write({issue:'error'}));
    })()
   ''');
      final end = DateTime.now().add(const Duration(seconds: 26));
      var length = 0;
      while (valid() && DateTime.now().isBefore(end)) {
        final raw = await controller.runJavaScriptReturningResult(
          "typeof $token==='string'?$token.length:-1",
        );
        length = int.tryParse('$raw') ?? -1;
        if (length != 0) break;
        await Future<void>.delayed(const Duration(milliseconds: 220));
      }
      if (!valid()) return;
      if (length < 1 || length > 2800000) {
        warn(_issues[length < 0 ? 'login' : 'error']!);
        return;
      }
      final text = StringBuffer();
      for (var i = 0; i < length; i += 40000) {
        if (!valid()) return;
        // A non-JSON prefix handles both WebKit strings and Android JSON strings.
        final raw = await controller.runJavaScriptReturningResult(
          "'#'+$token.slice($i,${i + 40000})",
        );
        final chunk = webValue(raw);
        if (chunk is! String || !chunk.startsWith('#')) {
          throw const FormatException();
        }
        text.write(chunk.substring(1));
      }
      if (!valid() ||
          text.length != length ||
          await controller.currentUrl() != src ||
          !valid()) {
        warn(_issues['change']!);
        return;
      }
      final result = jsonDecode(text.toString());
      if (result is! Map<String, dynamic> ||
          result['mode'] != mode ||
          result['rows'] is! List) {
        warn(
          _issues[result is Map ? result['issue'] : null] ?? _issues['error']!,
        );
        return;
      }
      if (mounted && serial == generation) Navigator.pop(context, result);
    } catch (_) {
      if (valid()) warn(_issues['error']!);
    } finally {
      if (valid()) {
        try {
          await controller.runJavaScript('delete $token;void 0;');
        } catch (_) {}
      }
      if (mounted) setState(() => reading = false);
    }
  }

  @override
  void dispose() {
    generation++;
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context;
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          tooltip: '关闭教务',
          onPressed: () => Navigator.pop(c),
          icon: const Icon(Icons.close_rounded),
        ),
        titleSpacing: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('学校教务', style: strong(16)),
            Text(
              domain,
              style: sub(c),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: '返回上一页',
            onPressed: reading ? null : () => _menu('back'),
            icon: const Icon(Icons.arrow_back_rounded),
          ),
          PopupMenuButton<String>(
            tooltip: '选择教务页面',
            enabled: ready && !reading,
            onSelected: _menu,
            itemBuilder: (ctx) => [
              for (final e in _items.entries)
                PopupMenuItem(value: e.key, child: Text(e.value)),
              const PopupMenuDivider(),
              const PopupMenuItem(value: 'refresh', child: Text('刷新页面')),
              const PopupMenuItem(value: 'reset', child: Text('清除应用内网页会话')),
            ],
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (progress < 100 || reading)
              LinearProgressIndicator(
                value: reading || progress == 0 ? null : progress / 100,
                minHeight: 2,
              ),
            Expanded(
              child: ready
                  ? WebViewWidget(controller: controller)
                  : const SizedBox.shrink(),
            ),
            Container(
              color: sheet(c),
              padding: const EdgeInsets.fromLTRB(18, 10, 18, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      issue.isNotEmpty
                          ? issue
                          : target == 'rooms'
                          ? '从学校菜单打开全校开课查询，只核对当前已加载的表格。'
                          : '请在校方页面登录。可从右上角选择课表、考试或成绩。',
                      style: sub(c).copyWith(
                        color: issue.isEmpty
                            ? muted(c)
                            : Theme.of(c).colorScheme.error,
                      ),
                    ),
                  ),
                  spacer(8),
                  FilledButton(
                    onPressed: !ready || reading ? null : _read,
                    child: Text(reading ? '正在准备预览' : '核对当前页'),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
