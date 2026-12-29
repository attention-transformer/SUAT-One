import 'dart:async';

import 'stop_reader.dart';
import 'public_reader.dart';

import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/services.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

const device = MethodChannel('dev.suatone.daily/device');
const assetDir = 'assets/campus/';

/// Use one stable origin for IndexedDB. A random path changes on every launch.
/// Only packaged assets and a fixed public catalog are accessible on this origin.
final class LocalFiles {
  final HttpServer _server;
  final Set<String> _files;
  final Uri entry;
  final PublicReader _reader;
  LocalFiles._(this._server, this._files, this.entry, this._reader);
  static const port = 26731;
  static Future<Uint8List> _readInstitute(String key) async {
    try {
      final data = await device.invokeMethod<Uint8List>('institute', key);
      if (data == null || data.length > 3145728) {
        throw const ReadFailure(502, 'size');
      }
      return data;
    } on PlatformException catch (e) {
      final response = RegExp(r'^status-([45]\d\d)$').firstMatch(e.code);
      if (response != null) throw ReadFailure(int.parse(response[1]!), '');
      const issues = {'socket', 'limit', 'tls', 'redirect', 'size', 'timeout'};
      throw ReadFailure(502, issues.contains(e.code) ? e.code : '');
    }
  }

  static void _cancelInstitute() {
    unawaited(
      device.invokeMethod<void>('cancelInstitute').catchError((Object _) {}),
    );
  }

  static Future<LocalFiles> start() async {
    final manifest = await AssetManifest.loadFromAssetBundle(rootBundle);
    final files = manifest
        .listAssets()
        .where((v) => v.startsWith(assetDir))
        .toSet();
    if (!files.contains('${assetDir}index.html')) {
      throw StateError('Missing campus content');
    }
    final reader = PublicReader(
      Map<String, String>.from(
        jsonDecode(await rootBundle.loadString('${assetDir}source-list.json'))
            as Map,
      ),
      institute: Platform.isAndroid ? _readInstitute : null,
      cancelInstitute: Platform.isAndroid ? _cancelInstitute : null,
    );
    final rng = Random.secure();
    final key = base64Url.encode(List.generate(24, (_) => rng.nextInt(256)));
    final server = await HttpServer.bind(
      InternetAddress.loopbackIPv4,
      port,
      shared: false,
    );
    final local = LocalFiles._(
      server,
      files,
      Uri.http('127.0.0.1:$port', '/$key/'),
      reader,
    );
    server.listen(local._serve, onError: (Object _) {});
    return local;
  }

  static const types = {
    'html': 'text/html; charset=utf-8',
    'js': 'text/javascript; charset=utf-8',
    'css': 'text/css; charset=utf-8',
    'webmanifest': 'application/manifest+json',
    'svg': 'image/svg+xml',
    'png': 'image/png',
    'webp': 'image/webp',
    'woff2': 'font/woff2',
    'json': 'application/json; charset=utf-8',
  };
  Future<void> _serve(HttpRequest req) async {
    final res = req.response;
    try {
      final path = req.uri.path;
      if (!['GET', 'HEAD'].contains(req.method) ||
          req.headers.value('host') != entry.authority ||
          !path.startsWith(entry.path)) {
        res.statusCode = 404;
        return;
      }
      String name = path.substring(entry.path.length);
      if (name.startsWith('__public/') && _reader.allowedRequest(req, entry)) {
        await _reader.serve(name.substring('__public/'.length), res);
        return;
      }
      if (name.isEmpty) name = 'index.html';
      if (!_files.contains('$assetDir$name') ||
          name.contains('..') ||
          name.startsWith('/')) {
        res.statusCode = 404;
        return;
      }
      final bytes = await rootBundle.load('$assetDir$name');
      res.headers.set(
        'content-type',
        types[name.split('.').last] ?? 'application/octet-stream',
      );
      res.headers.set('x-content-type-options', 'nosniff');
      res.headers.set('referrer-policy', 'no-referrer');
      res.headers.set('cache-control', 'no-store');
      res.headers.set(
        'content-security-policy',
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; frame-ancestors 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; connect-src 'self' https: http://127.0.0.1:* http://localhost:*; form-action 'self'",
      );
      res.contentLength = bytes.lengthInBytes;
      if (req.method == 'GET') {
        res.add(
          bytes.buffer.asUint8List(bytes.offsetInBytes, bytes.lengthInBytes),
        );
      }
    } catch (_) {
      try {
        res.statusCode = 500;
      } catch (_) {}
    } finally {
      try {
        await res.close();
      } catch (_) {}
    }
  }

  Future<void> stop() async {
    _reader.close();
    await _server.close(force: true);
  }
}

bool mayOpen(Uri? uri) =>
    uri != null &&
    ['https', 'http'].contains(uri.scheme) &&
    uri.hasAuthority &&
    uri.userInfo.isEmpty &&
    uri.host.isNotEmpty &&
    uri.host != '127.0.0.1' &&
    uri.host != 'localhost' &&
    uri.host != '::1';

class LocalTools {
  final void Function(Map<String, dynamic>) got;
  final void Function(String) warn;
  LocalFiles? _local;
  WebViewController? controller;
  bool _disposed = false;
  final _stops = StopReader();
  void focus(bool shown, {bool foreground = true}) {
    _stops.focus(shown);
    if (!foreground) _local?._reader.cancel();
    unawaited(
      send({'type': 'foreground', 'shown': shown, 'active': foreground}),
    );
  }

  LocalTools(this.got, this.warn);
  Future<void> init() async {
    final server = await LocalFiles.start();
    if (_disposed) {
      await server.stop();
      return;
    }
    _local = server;
    final c = WebViewController();
    await c.setJavaScriptMode(JavaScriptMode.unrestricted);
    await c.setNavigationDelegate(
      NavigationDelegate(
        onNavigationRequest: (request) {
          final uri = Uri.tryParse(request.url);
          if (uri != null &&
              uri.scheme == 'http' &&
              uri.hasAuthority &&
              uri.origin == server.entry.origin &&
              uri.path == server.entry.path &&
              request.isMainFrame) {
            return NavigationDecision.navigate;
          }
          if (request.isMainFrame && mayOpen(uri)) {
            unawaited(open(uri.toString()));
          }
          return NavigationDecision.prevent;
        },
        onWebResourceError: (error) {
          if (error.isForMainFrame == true) warn('本机资料未能加载，请重新打开应用。');
        },
      ),
    );
    await c.addJavaScriptChannel(
      'DailyChannel',
      onMessageReceived: (message) async {
        if (_disposed) return;
        try {
          final data = jsonDecode(message.message) as Map<String, dynamic>;
          switch (data['type']) {
            case 'data':
            case 'home':
            case 'education':
            case 'title':
            case 'routeReady':
              got(data);
            case 'arrivalHaptic':
              await HapticFeedback.heavyImpact();
            case 'board':
              await send(await _stops.read(data));
            case 'open':
              await open(data['url']);
            case 'document':
              final b = base64Decode(data['content']);
              if (b.length > 32 * 1024 * 1024) throw FormatException();
              final done = await device.invokeMethod<bool>('export', {
                'name': data['name'],
                'bytes': b,
              });
              if (done == true) {
                await send({
                  'type': 'notify',
                  'message': Platform.isIOS ? '已打开分享选项' : '文件已导出',
                });
              } else {
                await send({'type': 'notify', 'message': '未导出文件，本机资料已保留'});
              }
          }
        } catch (_) {
          if (!_disposed) warn('操作未完成，请检查文件或设备权限。');
        }
      },
    );
    final engine = c.platform;
    if (engine is AndroidWebViewController) {
      await engine.setAllowFileAccess(false);
      await engine.setOnShowFileSelector((p) async {
        try {
          final result = await device.invokeListMethod<String>('file', {
            'multiple': p.mode == FileSelectorMode.openMultiple,
          });
          return result ?? [];
        } catch (_) {
          warn('无法选择文件，请从系统文件管理器重试。');
          return [];
        }
      });
    }
    if (_disposed) return;
    controller = c;
    await c.loadRequest(server.entry);
  }

  Future<void> open(String? url) async {
    try {
      if (mayOpen(Uri.tryParse(url ?? '')) &&
          await device.invokeMethod<bool>('open', url) == true) {
        return;
      }
    } catch (_) {}
    warn('未找到可打开此链接的浏览器。');
  }

  Future<bool> requestDismiss() async {
    final view = controller;
    if (_disposed || view == null) return false;
    try {
      // The local tool owns its form state. Only a boolean handshake crosses
      // the channel. Native confirmation remains available if the page fails.
      final answer = await view
          .runJavaScriptReturningResult(
            "(() => { if (typeof window.suatPhone !== 'function') return false; window.suatPhone({type:'dismiss'}); return true; })()",
          )
          .timeout(const Duration(seconds: 2));
      return answer == true || answer.toString() == 'true' || answer == 1;
    } catch (_) {
      return false;
    }
  }

  Future<void> send(Map<String, dynamic> cmd) async {
    if (!_disposed) {
      await controller?.runJavaScript('window.suatPhone?.(${jsonEncode(cmd)})');
    }
  }

  void dispose() {
    _disposed = true;
    _stops.focus(false);
    unawaited(_local?.stop());
  }
}
