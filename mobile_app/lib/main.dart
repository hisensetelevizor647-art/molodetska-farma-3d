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
  InAppLocalhostServer? _localhostServer;
  InAppWebViewController? _webViewController;

  int _serverPort = 18080;
  bool _serverReady = false;
  bool _pageLoaded = false;
  double _loadProgress = 0.0;
  String? _errorMessage;
  DateTime? _lastBackPressed;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _startLocalServer();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
    }
  }

  Future<void> _startLocalServer() async {
    setState(() {
      _errorMessage = null;
      _serverReady = false;
      _pageLoaded = false;
      _loadProgress = 0.05;
    });

    // Try a few ports in case one is already bound
    for (final port in [18080, 18081, 18082, 18083]) {
      try {
        final server = InAppLocalhostServer(
          documentRoot: 'assets/www',
          port: port,
        );
        await server.start();
        if (!mounted) return;
        setState(() {
          _localhostServer = server;
          _serverPort = port;
          _serverReady = true;
          _loadProgress = 0.2;
        });
        return;
      } catch (_) {
        // Try next port
      }
    }

    if (!mounted) return;
    setState(() {
      _errorMessage = 'Не вдалося запустити локальний сервер гри.';
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _localhostServer?.close();
    WakelockPlus.disable();
    super.dispose();
  }

  Future<void> _reloadGame() async {
    if (_localhostServer == null || !_serverReady) {
      await _startLocalServer();
      return;
    }
    setState(() {
      _errorMessage = null;
      _pageLoaded = false;
      _loadProgress = 0.1;
    });
    await _webViewController?.loadUrl(
      urlRequest: URLRequest(
        url: WebUri('http://localhost:$_serverPort/index.html?mobile=1'),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final gameUrl = 'http://localhost:$_serverPort/index.html?mobile=1';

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
            if (_serverReady)
              InAppWebView(
                initialUrlRequest: URLRequest(url: WebUri(gameUrl)),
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
                  applicationNameForUserAgent: 'MolodetskaFarmaApp/1.0',
                ),
                onWebViewCreated: (controller) {
                  _webViewController = controller;
                },
                onProgressChanged: (controller, progress) {
                  if (!mounted) return;
                  setState(() {
                    _loadProgress = 0.2 + (progress / 100.0) * 0.8;
                  });
                },
                onLoadStop: (controller, url) async {
                  if (!mounted) return;
                  // Slight delay so initial Three.js frame renders smoothly
                  await Future<void>.delayed(const Duration(milliseconds: 350));
                  if (!mounted) return;
                  setState(() {
                    _pageLoaded = true;
                  });
                },
                onReceivedError: (controller, request, error) {
                  if (request.isForMainFrame ?? false) {
                    if (!mounted) return;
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
