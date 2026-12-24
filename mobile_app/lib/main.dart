import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Lock landscape orientation for comfortable 3D driving controls
  await SystemChrome.setPreferredOrientations([
    DeviceOrientation.landscapeLeft,
    DeviceOrientation.landscapeRight,
  ]);

  // Immersive fullscreen (hide status & navigation bars)
  await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);

  // Keep screen awake while playing
  await WakelockPlus.enable();

  runApp(const MolodetskaFarmaApp());
}

class MolodetskaFarmaApp extends StatelessWidget {
  const MolodetskaFarmaApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Молодецька Ферма 3D',
      debugShowCheckedModeBanner: false,
      theme: ThemeData.dark().copyWith(
        scaffoldBackgroundColor: const Color(0xFF0E1B12),
      ),
      home: const GameWebViewScreen(),
    );
  }
}

class GameWebViewScreen extends StatefulWidget {
  const GameWebViewScreen({super.key});

  @override
  State<GameWebViewScreen> createState() => _GameWebViewScreenState();
}

class _GameWebViewScreenState extends State<GameWebViewScreen>
    with WidgetsBindingObserver {
  static const String _gameEntryUrl =
      'https://appassets.androidplatform.net/assets/www/index.html?mobile=1';

  InAppWebViewController? _webViewController;
  Timer? _splashFallbackTimer;

  bool _pageLoaded = false;
  double _loadProgress = 0.08;
  String? _errorMessage;
  DateTime? _lastBackPressed;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _armSplashFallback();
  }

  void _armSplashFallback() {
    _splashFallbackTimer?.cancel();
    _splashFallbackTimer = Timer(const Duration(seconds: 6), () {
      if (mounted && !_pageLoaded && _errorMessage == null) {
        setState(() {
          _pageLoaded = true;
        });
      }
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    }
  }

  @override
  void dispose() {
    _splashFallbackTimer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    WakelockPlus.disable();
    super.dispose();
  }

  Future<void> _reloadGame() async {
    setState(() {
      _errorMessage = null;
      _pageLoaded = false;
      _loadProgress = 0.1;
    });
    _armSplashFallback();
    await _webViewController?.loadUrl(
      urlRequest: URLRequest(url: WebUri(_gameEntryUrl)),
    );
  }

  String _resolveAssetPath(String rawPath) {
    var p = rawPath;
    while (p.startsWith('/')) {
      p = p.substring(1);
    }
    if (p.isEmpty ||
        p == 'assets' ||
        p == 'assets/www' ||
        p == 'assets/www/') {
      return 'assets/www/index.html';
    }
    if (p.startsWith('assets/www/')) {
      return p;
    }
    if (p.startsWith('assets/')) {
      return 'assets/www/$p';
    }
    if (p.startsWith('www/')) {
      return 'assets/$p';
    }
    return 'assets/www/$p';
  }

  bool _isTextAsset(String path) {
    final lower = path.toLowerCase();
    return lower.endsWith('.html') ||
        lower.endsWith('.htm') ||
        lower.endsWith('.js') ||
        lower.endsWith('.mjs') ||
        lower.endsWith('.css') ||
        lower.endsWith('.svg') ||
        lower.endsWith('.json') ||
        lower.endsWith('.webmanifest') ||
        lower.endsWith('.txt') ||
        lower.endsWith('.xml') ||
        lower.endsWith('.map');
  }

  String _guessMimeType(String path) {
    final lower = path.toLowerCase();
    if (lower.endsWith('.html') || lower.endsWith('.htm') || lower.endsWith('/')) {
      return 'text/html';
    }
    if (lower.endsWith('.js') || lower.endsWith('.mjs')) {
      return 'application/javascript';
    }
    if (lower.endsWith('.css')) return 'text/css';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    if (lower.endsWith('.webmanifest') || lower.endsWith('.json')) {
      return 'application/json';
    }
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.wasm')) return 'application/wasm';
    if (lower.endsWith('.glb')) return 'model/gltf-binary';
    if (lower.endsWith('.gltf')) return 'model/gltf+json';
    if (lower.endsWith('.bin')) return 'application/octet-stream';
    if (lower.endsWith('.woff2')) return 'font/woff2';
    if (lower.endsWith('.woff')) return 'font/woff';
    if (lower.endsWith('.mp3')) return 'audio/mpeg';
    if (lower.endsWith('.ogg')) return 'audio/ogg';
    if (lower.endsWith('.wav')) return 'audio/wav';
    return 'application/octet-stream';
  }

  Future<WebResourceResponse?> _serveBundledAsset(WebResourceRequest request) async {
    final url = request.url;
    if (url.host != 'appassets.androidplatform.net') {
      return null;
    }
    final assetKey = _resolveAssetPath(url.path);
    try {
      final data = await rootBundle.load(assetKey);
      final bytes = data.buffer.asUint8List(
        data.offsetInBytes,
        data.lengthInBytes,
      );
      return WebResourceResponse(
        contentType: _guessMimeType(assetKey),
        contentEncoding: _isTextAsset(assetKey) ? 'utf-8' : null,
        statusCode: 200,
        reasonPhrase: 'OK',
        headers: const {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
          'Access-Control-Allow-Headers': '*',
          'Cache-Control': 'no-cache',
        },
        data: bytes,
      );
    } catch (_) {
      return null;
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        final now = DateTime.now();
        if (_lastBackPressed == null ||
            now.difference(_lastBackPressed!) > const Duration(seconds: 2)) {
          _lastBackPressed = now;
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Натисніть «Назад» ще раз, щоб вийти з гри'),
              duration: Duration(seconds: 2),
            ),
          );
        } else {
          exit(0);
        }
      },
      child: Scaffold(
        backgroundColor: const Color(0xFF0E1B12),
        body: Stack(
          children: [
            InAppWebView(
              initialUrlRequest: URLRequest(url: WebUri(_gameEntryUrl)),
              initialSettings: InAppWebViewSettings(
                javaScriptEnabled: true,
                domStorageEnabled: true,
                databaseEnabled: true,
                mediaPlaybackRequiresUserGesture: false,
                allowsInlineMediaPlayback: true,
                supportZoom: false,
                builtInZoomControls: false,
                displayZoomControls: false,
                useHybridComposition: true,
                hardwareAcceleration: true,
                transparentBackground: false,
                mixedContentMode: MixedContentMode.MIXED_CONTENT_ALWAYS_ALLOW,
                allowFileAccess: true,
                allowContentAccess: true,
                allowFileAccessFromFileURLs: true,
                allowUniversalAccessFromFileURLs: true,
                cacheEnabled: true,
                useShouldInterceptRequest: true,
                applicationNameForUserAgent: 'MolodetskaFarmaApp/1.0',
              ),
              onWebViewCreated: (controller) {
                _webViewController = controller;
              },
              shouldInterceptRequest: (controller, request) async {
                return _serveBundledAsset(request);
              },
              onProgressChanged: (controller, progress) {
                if (!mounted) return;
                setState(() {
                  _loadProgress = 0.1 + (progress / 100.0) * 0.9;
                });
              },
              onLoadStop: (controller, url) async {
                if (!mounted) return;
                await Future<void>.delayed(const Duration(milliseconds: 350));
                if (!mounted) return;
                _splashFallbackTimer?.cancel();
                setState(() {
                  _pageLoaded = true;
                });
              },
              onRenderProcessGone: (controller, detail) async {
                if (!mounted) return;
                await _reloadGame();
              },
              onReceivedError: (controller, request, error) {
                if (request.isForMainFrame ?? false) {
                  if (!mounted) return;
                  _splashFallbackTimer?.cancel();
                  setState(() {
                    _errorMessage =
                        'Помилка завантаження гри: ${error.description}';
                  });
                }
              },
              onConsoleMessage: (controller, consoleMessage) {
                debugPrint(
                  '[GameWebView ${consoleMessage.messageLevel}] ${consoleMessage.message}',
                );
              },
            ),

            // Branded loading overlay (prevents black screen during init)
            if (!_pageLoaded && _errorMessage == null)
              Container(
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [Color(0xFF14361F), Color(0xFF0A1910)],
                  ),
                ),
                child: Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(24),
                        child: Image.asset(
                          'assets/icon/app_icon.png',
                          width: 96,
                          height: 96,
                          errorBuilder: (_, __, ___) => const Icon(
                            Icons.agriculture,
                            size: 80,
                            color: Color(0xFF81C784),
                          ),
                        ),
                      ),
                      const SizedBox(height: 18),
                      const Text(
                        'Молодецька Ферма 3D',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 26,
                          fontWeight: FontWeight.bold,
                          letterSpacing: 0.5,
                        ),
                      ),
                      const SizedBox(height: 8),
                      const Text(
                        'Завантаження 3D-світу...',
                        style: TextStyle(
                          color: Color(0xFFA5D6A7),
                          fontSize: 15,
                        ),
                      ),
                      const SizedBox(height: 20),
                      SizedBox(
                        width: 240,
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(8),
                          child: LinearProgressIndicator(
                            value: _loadProgress.clamp(0.05, 1.0),
                            minHeight: 8,
                            backgroundColor: Colors.white12,
                            valueColor: const AlwaysStoppedAnimation<Color>(
                              Color(0xFF66BB6A),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),

            // Error fallback with retry button
            if (_errorMessage != null)
              Container(
                color: const Color(0xFF0E1B12),
                padding: const EdgeInsets.all(24),
                child: Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(
                        Icons.error_outline,
                        color: Colors.orangeAccent,
                        size: 56,
                      ),
                      const SizedBox(height: 12),
                      Text(
                        _errorMessage!,
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 16,
                        ),
                      ),
                      const SizedBox(height: 20),
                      ElevatedButton.icon(
                        onPressed: _reloadGame,
                        icon: const Icon(Icons.refresh),
                        label: const Text('Спробувати знову'),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFF2E7D32),
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(
                            horizontal: 24,
                            vertical: 12,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
