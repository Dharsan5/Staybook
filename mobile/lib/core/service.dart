import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

typedef Json = Map<String, dynamic>;
final service = Provider<StayService>((ref) {
  final api = StayService();
  ref.onDispose(api.dispose);
  return api;
});

class Problem implements Exception {
  final String message;
  const Problem(this.message);
  @override
  String toString() => message;
}

class StayService extends ChangeNotifier {
  static const origin = String.fromEnvironment(
    'API_ORIGIN',
    defaultValue: kDebugMode ? 'http://127.0.0.1:4173' : '',
  );
  static const storage = FlutterSecureStorage();
  final _http = Dio(
    BaseOptions(
      baseUrl: origin,
      connectTimeout: const Duration(seconds: 6),
      receiveTimeout: const Duration(seconds: 12),
      sendTimeout: const Duration(seconds: 8),
      followRedirects: false,
    ),
  );
  String? _token;
  bool get signedIn => _token != null;
  bool ready = false;
  int? _serverClock;
  final _elapsed = Stopwatch();
  int get nowMs => _serverClock == null
      ? DateTime.now().millisecondsSinceEpoch
      : _serverClock! + _elapsed.elapsedMilliseconds;
  bool rememberSearches = true;
  int _privacyVersion = 0;
  void setHistory(bool remember) {
    rememberSearches = remember;
    _privacyVersion++;
    recent.clear();
    _cache.clear();
    notifyListeners();
  }

  final recent = <String>[];
  final _cache = <String, ({DateTime at, Json data})>{};

  Future<void> restore() async {
    try {
      _token = await storage
          .read(key: 'staybook.$origin')
          .timeout(const Duration(seconds: 5));
    } on Exception {
      _token = null;
      debugPrint('Session storage unavailable');
    }
    ready = true;
    notifyListeners();
  }

  Future<void> signOut({bool remote = true}) async {
    final pending = remote && signedIn ? call('logout') : null;
    _token = null;
    recent.clear();
    _cache.clear();
    notifyListeners();
    try {
      await storage.delete(key: 'staybook.$origin');
    } finally {
      await pending;
    }
  }

  Future<void> login(Json credentials) async {
    final data = await call('login', credentials);
    final value = data['token'] as String;
    await storage.write(key: 'staybook.$origin', value: value);
    _token = value;
    notifyListeners();
  }

  Future<Json> call(String action, [Json? body, CancelToken? cancel]) async {
    final uri = Uri.tryParse(origin);
    if (uri == null ||
        !uri.hasAuthority ||
        uri.userInfo.isNotEmpty ||
        uri.origin != origin ||
        !(uri.scheme == 'https' ||
            kDebugMode && origin == 'http://127.0.0.1:4173')) {
      throw const Problem('Set a secure API_ORIGIN to connect to Staybook.');
    }
    final public = [
      'search',
      'quote',
      'login',
      'enroll',
      'register',
      'reset',
    ].contains(action);
    final prefix = ['login', 'logout', 'register', 'enroll'].contains(action)
        ? '/api/'
        : '/api/v1/';
    final session = _token;
    final privacyVersion = _privacyVersion;
    final key = action == 'search' ? jsonEncode(body) : '';
    try {
      final r = await _http.post<dynamic>(
        '$prefix$action',
        data: body ?? {},
        cancelToken: cancel,
        options: Options(
          headers: {
            'Origin': origin,
            'Content-Type': 'application/json',
            if (!public && session != null) 'Authorization': 'Bearer $session',
          },
        ),
      );
      if (!public && session != _token && action != 'logout') {
        throw const Problem('Session changed. Please sign in again.');
      }
      final data = r.data is Json ? r.data as Json : <String, dynamic>{};
      if (data['serverTime'] case final int timestamp) {
        _serverClock = timestamp;
        _elapsed
          ..reset()
          ..start();
      }
      if (action == 'search' &&
          rememberSearches &&
          privacyVersion == _privacyVersion &&
          body?['arrival'] == null &&
          session == _token) {
        if (_cache.length >= 10) _cache.remove(_cache.keys.first);
        _cache[key] = (at: DateTime.now(), data: data);
      }
      return data;
    } on DioException catch (e) {
      final s = e.response?.statusCode;
      if (s == 401 && !public && session == _token) {
        await signOut(remote: false);
      }
      if (CancelToken.isCancel(e)) throw const Problem('Search cancelled.');
      if (s == null) {
        final cached = _cache[key];
        if (action == 'search' &&
            cached != null &&
            DateTime.now().difference(cached.at).inMinutes < 10) {
          return {...cached.data, 'cached': true};
        }
        throw const Problem(
          'Unable to connect. Check your network and try again.',
        );
      }
      final data = e.response?.data;
      throw Problem(switch (s) {
        401 =>
          action == 'login' || action == 'reset' || action == 'recovery'
              ? 'Check your details and use a fresh code.'
              : 'Session expired. Sign in again.',
        403 => 'This action is unavailable for your account.',
        429 => 'Too many attempts. Please wait before retrying.',
        415 || 404 when action == 'enroll' => 'Registration is closed.',
        409 || 422 || 404 when data is Json && data['error'] is String =>
          data['error'] as String,
        _ => 'Request failed. Please try again.',
      });
    }
  }

  @override
  void dispose() {
    _http.close(force: true);
    super.dispose();
  }
}
