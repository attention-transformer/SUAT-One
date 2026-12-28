import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

/// Only the signed source list and dated handbook links are readable. The
/// native reader sends no browser cookies, auth headers or device identifiers.
final class PublicReader {
  static const _book = 'suat-handbook.netlify.app';
  static const _repo = 'raw.githubusercontent.com';
  static const _folder = '/kale2222/suat-handbook/main/data/briefings/';
  static final _day = RegExp(r'^20\d\d-\d\d-\d\d$');
  static const _apex = {'suat-sz.edu.cn', 'www.suat-sz.edu.cn'};
  static final _detail = RegExp(
    r'^brief-(20\d{2}-(?:(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])|[wW](?:0[1-9]|[1-4]\d|5[0-3])))$',
  );
  final Map<String, Uri> _sources;
  final Set<HttpClient> _running = {};
  bool _closed = false;
  final Future<Uint8List> Function(String key)? institute;
  final void Function()? cancelInstitute;
  PublicReader(
    Map<String, String> sources, {
    this.institute,
    this.cancelInstitute,
  }) : _sources = Map.unmodifiable(
         sources.map((id, url) {
           final uri = Uri.parse(url);
           if (!RegExp(r'^[a-zA-Z0-9_-]{1,60}$').hasMatch(id) ||
               id == 'book' ||
               id.startsWith('brief-') ||
               id.startsWith('daily-') ||
               !trusted(uri) ||
               uri.host == _repo ||
               uri.host == _book) {
             throw const FormatException('Unknown campus source');
           }
           return MapEntry(id, uri);
         }),
       );

  static bool trusted(Uri url) =>
      url.scheme == 'https' &&
      url.userInfo.isEmpty &&
      !url.hasPort &&
      !url.hasFragment &&
      !url.hasQuery &&
      (url.host == 'suat-sz.edu.cn' ||
          url.host.endsWith('.suat-sz.edu.cn') ||
          url.host == 'www.siat.ac.cn' ||
          url.host == _book ||
          url.host == _repo &&
              url.path.startsWith(_folder) &&
              RegExp(r'^20\d\d-\d\d-\d\d\.json$')
                  .hasMatch(url.path.substring(_folder.length)));

  static bool allowRedirect(Uri origin, Uri next) =>
      trusted(origin) &&
      trusted(next) &&
      (origin.host != _repo || origin == next) &&
      (origin.host == next.host ||
          _apex.contains(origin.host) && _apex.contains(next.host)) &&
      (origin.host != _book ||
          origin.path.replaceFirst(RegExp(r'/$'), '') ==
              next.path.replaceFirst(RegExp(r'/$'), ''));

  Uri? resolve(String key) {
    if (key == 'book') return Uri.https(_book, '/sitemap.xml');
    if (key.startsWith('daily-')) {
      final day = key.substring(6);
      if (!_day.hasMatch(day)) return null;
      final date = DateTime.tryParse(day);
      if (date == null || date.toIso8601String().substring(0, 10) != day) {
        return null;
      }
      return Uri.https(_repo, '$_folder$day.json');
    }
    final detail = _detail.firstMatch(key);
    if (detail != null) return Uri.https(_book, '/briefing/${detail[1]}');
    return _sources[key];
  }

  bool allowedRequest(HttpRequest req, Uri entry) {
    final origin = req.headers.value('origin');
    return req.method == 'GET' &&
        !req.uri.hasQuery &&
        req.headers.value('X-Daily-Reader') == '1' &&
        (origin == null || origin == entry.origin);
  }

  Future<void> serve(String key, HttpResponse res) async {
    final uri = resolve(key);
    res.headers
      ..set(HttpHeaders.cacheControlHeader, 'no-store')
      ..set('X-Content-Type-Options', 'nosniff')
      ..set('Content-Security-Policy', "default-src 'none'; sandbox")
      ..set('Cross-Origin-Resource-Policy', 'same-origin');
    res.headers.contentType = ContentType.binary;
    if (_closed || uri == null) {
      res.statusCode = HttpStatus.notFound;
      return;
    }
    if (_running.length >= 4) {
      res.statusCode = HttpStatus.tooManyRequests;
      return;
    }
    final http = HttpClient()
      ..userAgent = 'SUAT-One/2.0 (personal campus reader)'
      ..connectionTimeout = const Duration(seconds: 8);
    _running.add(http);
    try {
      final local = institute;
      final job = uri.host == 'www.siat.ac.cn' && local != null
          ? local(key)
          : fetch(http, uri);
      final data = await job.timeout(const Duration(seconds: 15));
      res.contentLength = data.length;
      res.add(data);
    } on TimeoutException {
      if (uri.host == 'www.siat.ac.cn') cancelInstitute?.call();
      res.statusCode = HttpStatus.gatewayTimeout;
      res.headers.set('X-Daily-Issue', 'timeout');
    } on TlsException {
      res.statusCode = HttpStatus.badGateway;
      res.headers.set('X-Daily-Issue', 'tls');
    } on SocketException {
      res.statusCode = HttpStatus.badGateway;
      res.headers.set('X-Daily-Issue', 'socket');
    } on ReadFailure catch (error) {
      res.statusCode = error.status;
      if (error.issue.isNotEmpty) res.headers.set('X-Daily-Issue', error.issue);
    } catch (_) {
      res.statusCode = HttpStatus.badGateway;
    } finally {
      http.close(force: true);
      _running.remove(http);
    }
  }

  Future<Uint8List> fetch(HttpClient http, Uri origin) async {
    var target = origin;
    for (var i = 0; i < 3; i++) {
      if (!allowRedirect(origin, target)) {
        throw const ReadFailure(502, 'redirect');
      }
      final request = await http.getUrl(target);
      request.followRedirects = false;
      request.headers.set(
        HttpHeaders.acceptHeader,
        'text/html, application/xml, */*;q=0.4',
      );
      final response = await request.close();
      if (response.isRedirect) {
        final next = response.headers.value(HttpHeaders.locationHeader);
        if (next == null) throw const ReadFailure(502, 'redirect');
        target = target.resolve(next);
        await response.take(1).drain<void>();
        continue;
      }
      if (response.statusCode != 200) {
        final status = response.statusCode;
        throw ReadFailure(
          status >= 400 && status <= 599 ? status : 502,
          status == 429 ? 'limit' : '',
        );
      }
      if (response.contentLength > 3145728) {
        throw const ReadFailure(413, 'size');
      }
      final buffer = BytesBuilder(copy: false);
      await for (final chunk in response) {
        if (buffer.length + chunk.length > 3145728) {
          throw const ReadFailure(413, 'size');
        }
        buffer.add(chunk);
      }
      return buffer.takeBytes();
    }
    throw const ReadFailure(502, 'redirect');
  }

  void cancel() {
    if (_running.isNotEmpty) cancelInstitute?.call();
    for (final client in _running) {
      client.close(force: true);
    }
  }

  void close() {
    _closed = true;
    cancel();
  }
}

final class ReadFailure implements Exception {
  final int status;
  final String issue;
  const ReadFailure(this.status, this.issue);
}
