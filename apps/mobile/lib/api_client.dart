import 'dart:convert';

import 'package:http/http.dart' as http;

class SevoraApiClient {
  SevoraApiClient({http.Client? client})
      : _client = client ?? http.Client(),
        baseUrl = const String.fromEnvironment(
          'SEVORA_API_URL',
          defaultValue: 'http://10.0.2.2:3001/api',
        );

  final http.Client _client;
  final String baseUrl;

  Future<Map<String, dynamic>> requestOtp(String phone) {
    return _request('POST', '/auth/otp/request', body: {'phone': phone});
  }

  Future<Map<String, dynamic>> verifyOtp(String phone, String otp) {
    return _request('POST', '/auth/otp/verify', body: {'phone': phone, 'otp': otp});
  }

  Future<Map<String, dynamic>> profile(String accessToken) {
    return _request('GET', '/roles/me', accessToken: accessToken);
  }

  Future<Map<String, dynamic>> selectInitialRoles(
    String accessToken,
    List<String> roles,
    String displayName,
  ) {
    return _request(
      'POST',
      '/roles/initial',
      accessToken: accessToken,
      body: {
        'roles': roles.where((role) => role != 'CUSTOMER').toList(),
        if (displayName.trim().isNotEmpty) 'displayName': displayName.trim(),
      },
    );
  }

  Future<Map<String, dynamic>> switchRole(String accessToken, String role) {
    return _request(
      'POST',
      '/roles/switch',
      accessToken: accessToken,
      body: {'role': role},
    );
  }

  Future<Map<String, dynamic>> addRole(String accessToken, String role) {
    return _request(
      'POST',
      '/roles/add',
      accessToken: accessToken,
      body: {'role': role},
    );
  }

  Future<Map<String, dynamic>> kitchenProfile(String accessToken) {
    return _request('GET', '/kitchens/me', accessToken: accessToken);
  }

  Future<Map<String, dynamic>> setKitchenAvailability(
    String accessToken,
    bool online,
  ) {
    return _request(
      'PATCH',
      '/kitchens/availability',
      accessToken: accessToken,
      body: {'online': online},
    );
  }

  Future<Map<String, dynamic>> setRiderAvailability(
    String accessToken,
    bool online,
  ) {
    return _request(
      'PATCH',
      '/rider/availability',
      accessToken: accessToken,
      body: {'online': online},
    );
  }

  Future<Map<String, dynamic>> _request(
    String method,
    String path, {
    String? accessToken,
    Map<String, dynamic>? body,
  }) async {
    final uri = Uri.parse('$baseUrl$path');
    final headers = <String, String>{'Content-Type': 'application/json'};
    if (accessToken != null) headers['Authorization'] = 'Bearer $accessToken';
    final request = http.Request(method, uri)
      ..headers.addAll(headers);
    if (body != null) request.body = jsonEncode(body);
    final streamed = await _client.send(request);
    final response = await http.Response.fromStream(streamed);
    final payload = response.body.isEmpty
        ? <String, dynamic>{}
        : jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode < 200 || response.statusCode >= 300) {
      final message = payload['message'];
      throw Exception(message is String ? message : 'Request failed (${response.statusCode})');
    }
    return payload;
  }
}
