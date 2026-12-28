import 'dart:async';
import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

/// This controller never receives the app bridge. It reads the same public
/// stop names and passenger text a rider sees on the official mobile page.
/// Only fixed bundled addresses are allowed, never an address from a message.
final class StopReader {
  static const cityHost = 'jtzsweb.jtys.sz.gov.cn',
      otherHost = 'web.chelaile.net.cn';
  bool _busy = false; // One station request at a time.
  int _generation = 0;
  DateTime? _last;
  WebViewController? _page;
  bool _active = false;
  void focus(bool active) {
    _active = active;
    if (!active) {
      _generation++;
      _release();
    }
  }

  // Keep one isolated rider view for the lifetime of this client. A new
  // view per poll puts WebView under constant creation/destruction pressure.
  // A blank-document barrier separates requests, even for two stops on the
  // same URL. This view has no app channel, geolocation or file access.
  String _expectedHost = '';
  bool _limited = false, _wrongPage = false;
  Future<void>? _clearing;

  void _release() {
    final c = _page;
    if (c == null || _clearing != null) return;
    _expectedHost = '';
    _clearing = c
        .loadRequest(Uri.parse('about:blank'))
        .catchError((_) {})
        .whenComplete(() => _clearing = null);
  }

  Future<WebViewController> _rider() async {
    if (_page != null) return _page!;
    final c = WebViewController();
    await c.setJavaScriptMode(JavaScriptMode.unrestricted);
    final engine = c.platform;
    if (engine is AndroidWebViewController) {
      await engine.setAllowFileAccess(false);
      await engine.setOnShowFileSelector((_) async => []);
    }
    await c.setNavigationDelegate(
      NavigationDelegate(
        onNavigationRequest: (r) {
          if (r.url == 'about:blank' ||
              _expectedHost.isNotEmpty &&
                  allowed(Uri.tryParse(r.url), _expectedHost)) {
            return NavigationDecision.navigate;
          }
          if (r.isMainFrame) _wrongPage = true;
          return NavigationDecision.prevent;
        },
        onHttpError: (e) {
          if ([401, 403, 429].contains(e.response?.statusCode)) _limited = true;
        },
      ),
    );
    _page = c;
    return c;
  }

  Future<bool> _blank(WebViewController c) async {
    await _clearing;
    for (int attempt = 0; attempt < 18; attempt++) {
      try {
        final url = await c.currentUrl();
        if (url == null || url == 'about:blank') {
          final empty = await c.runJavaScriptReturningResult(
            "location.href === 'about:blank'",
          );
          if (empty == true || empty == 1 || empty == 'true') return true;
        }
      } catch (_) {}
      if (attempt == 0) await c.loadRequest(Uri.parse('about:blank'));
      await Future<void>.delayed(const Duration(milliseconds: 80));
    }
    return false;
  }

  static bool allowed(Uri? u, String host) =>
      u != null &&
      u.scheme == 'https' &&
      u.host == host &&
      u.userInfo.isEmpty &&
      u.port == 443;
  Future<Map<String, dynamic>> read(Map<String, dynamic> input) async {
    final serial = input['serial'];
    Map<String, dynamic> error(String reason) => {
      'type': 'board',
      'serial': serial,
      'error': reason,
    };
    final before = _last;
    if (!_active ||
        _busy ||
        before != null &&
            DateTime.now().difference(before).inMilliseconds < 1750) {
      return error('busy');
    }
    final i = input['index'], line = input['line'], kind = input['source'];
    if (i is! int ||
        i < 0 ||
        i >= 9 ||
        !['A', 'B'].contains(line) ||
        !['jtzs', 'chelaile'].contains(kind)) {
      return error('changed');
    }
    _busy = true;
    final active = ++_generation;
    _last = DateTime.now();
    try {
      final raw = jsonDecode(
        await rootBundle.loadString('assets/campus/bus-stops.json'),
      ) as List;
      final route =
          raw.firstWhere((row) => row['id'] == line) as Map<String, dynamic>;
      final city = kind == 'jtzs';
      final url = city
          ? route['city'] as String
          : (route['board'] as String).split('#').first +
                (route['links'][i] as String);
      final host = city ? cityHost : otherHost;
      final uri = Uri.parse(url);
      if (!allowed(uri, host)) return error('changed');
      if (active != _generation || !_active) return error('busy');
      final c = await _rider();
      if (!await _blank(c)) return error('connection');
      if (active != _generation || !_active) return error('busy');
      _limited = false;
      _wrongPage = false;
      _expectedHost = host;
      await c.loadRequest(uri);
      final watch = Stopwatch()..start();
      String? last;
      bool selected = false, terminal = false;
      final title =
          '深理工校园巴士${route['id']}线（${route['code']}/定制巴士${route['number']}号）';
      final expected = (route['stops'] as List)
          .asMap()
          .entries
          .map((v) => '${v.key + 1}深理工${v.value}')
          .toList();
      while (watch.elapsed.inMilliseconds < 18100 &&
          _active &&
          active == _generation) {
        await Future<void>.delayed(const Duration(milliseconds: 470));
        if (active != _generation) return error('busy');
        if (_limited) return error('limited');
        if (_wrongPage) return error('changed');
        dynamic doc;
        try {
          doc = await c.runJavaScriptReturningResult(_script(city, i, false));
          for (int j = 0; doc is String && j < 2; j++) {
            doc = jsonDecode(doc);
          }
        } catch (_) {
          continue;
        }
        if (doc is! Map || doc['title'] == null) continue;
        if (!allowed(Uri.tryParse(doc['url'] as String), host)) {
          return error('changed');
        }
        if (doc['limited'] == true) return error('limited');
        if (doc['stops'] is! List ||
            (doc['stops'] as List).length < expected.length) {
          continue;
        }
        if (doc['title'] != title ||
            jsonEncode(doc['stops']) != jsonEncode(expected)) {
          return error('changed');
        }
        if (!selected) {
          selected = true;
          if (doc['active'] != i) {
            await c.runJavaScript(_script(city, i, true));
          }
          await Future<void>.delayed(const Duration(milliseconds: 1100));
          continue;
        }
        if (doc['active'] != i) {
          terminal = i == 0 && doc['active'] == expected.length - 1;
          last = null;
          if (watch.elapsed.inSeconds > 9) break;
          continue;
        }
        final s = doc['body'];
        if (s is! String ||
            s.trim().isEmpty ||
            s.contains('加载') ||
            s.contains('请稍后')) {
          last = null;
          continue;
        }
        if (last == s &&
            _active &&
            active == _generation &&
            !_limited &&
            !_wrongPage) {
          return {'type': 'board', 'serial': serial, 'doc': doc};
        }
        last = s;
      }
      return error(terminal ? 'terminal' : 'empty');
    } catch (_) {
      return error('connection');
    } finally {
      _busy = false;
      _release();
    }
  }

  static String _script(bool city, int index, bool select) =>
      '''
 (()=>{
   const city=$city, expected=city?'$cityHost':'$otherHost';
   if(location.protocol!=='https:'||location.hostname!==expected)return '{}';
   const compact=s=>String(s||'').replace(/\\s+/g,'');
   const all=selector=>Array.from(document.querySelectorAll(selector));
   const nodes=all(city?'.stop-box .station-name .names':'a.list__item__link');
   if($select){
     const target=nodes[$index];
     if(!target)return '{}';
     // Municipal mobile stations handle touch events. Never trust a click
     // without seeing this station's own selected marker in two later reads.
     if(city){
       target.scrollIntoView({block:'nearest',inline:'center'});
       const r=target.getBoundingClientRect();
       const init={identifier:1,target,clientX:r.left+r.width/2,clientY:r.top+r.height/2};
       try{
         const item=new Touch(init);
         for(const name of ['touchstart','touchend']){
           const touches=name==='touchend'?[]:[item];
           target.dispatchEvent(new TouchEvent(name,{bubbles:true,cancelable:true,view:window,touches,targetTouches:touches,changedTouches:[item]}));
         }
       }catch(_){target.click()}
     }else target.click();
     return '{}';
   }
   const active=city?all('.stop-box').findIndex(el=>el.querySelector('.currentActive')&&el.querySelector('.index.staActive')):
         nodes.findIndex(el=>el.closest('.list__item--active'));
   const numbers=all('.stop-box .index');
   const stops=nodes.slice(0,15).map((el,i)=>compact((city?(numbers[i]?.innerText||''):'')+el.innerText).slice(0,45));
   const title=compact((document.querySelector(city?'h3.title':'h1')?.innerText||'').replace(/路\\s*电子站牌\\s*\$/,'')).slice(0,100);
   const page=(document.body?.innerText||'').slice(0,5000);
   const limited=/验证码|访问过于频繁|安全验证|渠道未开通/.test(page);
   let body=page.split('同站线路')[0].split('等事宜').pop();
   if(city){
    const fare=page.split('票价')[0];
    const marks=Array.from(fare.matchAll(/末\\s*\\d{1,2}:\\d\\d/g));
    const end=marks[marks.length-1];
    body=end?fare.slice(end.index+end[0].length):'';
   }
   body=body.replace(/粤[A-Z][A-Z0-9·•]+/gi,'\\n').trim().slice(0,350);
   return JSON.stringify({url:location.origin,source:city?'jtzs':'chelaile',title,stops,active,body,limited});
 })()
 ''';
}
