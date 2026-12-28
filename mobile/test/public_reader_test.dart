import 'dart:convert';
import 'dart:io';

import 'package:daily/public_reader.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final manifest = File('assets/campus/source-list.json');
  test(
    'the signed list and dated student briefings are the only accepted paths',
    () {
      final sources = Map<String, String>.from(
        jsonDecode(manifest.readAsStringSync()) as Map,
      );
      final reader = PublicReader(sources);
      expect(sources.length, greaterThanOrEqualTo(81));
      for (final entry in sources.entries) {
        expect(reader.resolve(entry.key)?.toString(), entry.value);
      }
      expect(reader.resolve('book')?.path, '/sitemap.xml');
      expect(
        reader.resolve('daily-2026-12-25')?.toString(),
        'https://raw.githubusercontent.com/kale2222/suat-handbook/main/data/briefings/2026-12-25.json',
      );
      expect(reader.resolve('daily-2026-02-30'), isNull);
      expect(reader.resolve('daily-2026-12-25/other'), isNull);
      final raw = reader.resolve('daily-2026-12-25')!;
      expect(
        PublicReader.allowRedirect(raw, raw.resolve('/private.json')),
        isFalse,
      );
      expect(
        PublicReader.allowRedirect(raw, raw.resolve('2026-12-24.json')),
        isFalse,
      );
      expect(reader.resolve('brief-2026-12-25')?.path, '/briefing/2026-12-25');
      expect(reader.resolve('brief-2026-w11')?.path, '/briefing/2026-w11');
      for (final p in [
        'index.html',
        '../w47',
        'http://localhost/',
        'brief-2026-w55',
        'brief-2026-12-25?a=b',
        'brief-2026-12-25/../',
      ]) {
        expect(reader.resolve(p), isNull);
      }
    },
  );
  test('补齐验证链只向本机系统组件传递受信名单的栏目名', () async {
    final calls = <String>[];
    final source = PublicReader(
      {'siatlecture': 'https://www.siat.ac.cn/yxsh/jzxx/'},
      institute: (key) async {
        calls.add(key);
        throw const ReadFailure(502, 'tls');
      },
    );
    final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
    final client = HttpClient();
    try {
      server.listen((req) async {
        await source.serve(req.uri.pathSegments.last, req.response);
        await req.response.close();
      });
      for (final key in ['no-such-page', 'siatlecture']) {
        final req = await client.getUrl(
          Uri.parse('http://127.0.0.1:${server.port}/$key'),
        );
        final res = await req.close();
        await res.drain<void>();
        expect(res.statusCode, key == 'siatlecture' ? 502 : 404);
        expect(
          res.headers.value('X-Daily-Issue'),
          key == 'siatlecture' ? 'tls' : null,
        );
      }
      expect(calls, ['siatlecture']);
    } finally {
      source.close();
      client.close(force: true);
      await server.close(force: true);
    }
  });
  test('redirects cannot accept another campus host, a downgrade, a port or a query', () {
    final origin = Uri.parse('https://suat-sz.edu.cn/index.htm');
    expect(
      PublicReader.allowRedirect(
        origin,
        Uri.parse('https://www.suat-sz.edu.cn/news.htm'),
      ),
      isTrue,
    );
    for (final url in [
      'https://lib.suat-sz.edu.cn',
      'https://suat-sz.edu.cn.bad.invalid',
      'http://suat-sz.edu.cn',
      'https://suat-sz.edu.cn:4443',
      'https://x:123@suat-sz.edu.cn',
      'https://suat-sz.edu.cn/?p=private',
      'https://127.0.0.1',
    ]) {
      expect(PublicReader.allowRedirect(origin, Uri.parse(url)), isFalse);
    }
    final book = Uri.parse(
      'https://suat-handbook.netlify.app/briefing/2026-12-25',
    );
    expect(PublicReader.allowRedirect(book, book.resolve('/other')), isFalse);
    expect(
      PublicReader.allowRedirect(book, book.resolve('/briefing/2026-12-25/')),
      isTrue,
    );
  });
}
