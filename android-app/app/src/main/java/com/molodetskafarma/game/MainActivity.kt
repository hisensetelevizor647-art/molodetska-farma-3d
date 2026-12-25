package com.molodetskafarma.game

import android.annotation.SuppressLint
import android.content.ComponentCallbacks2
import android.content.pm.ActivityInfo
import android.graphics.Color as AndroidColor
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.ConsoleMessage
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.compose.setContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {

    companion object {
        private const val GAME_URL =
            "https://appassets.androidplatform.net/assets/www/index.html?mobile=1"
    }

    private val activityScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var gameWebView: WebView? = null
    private var lastBackPressMs = 0L

    private var gpuInfo by mutableStateOf(GpuHardwareInfo())
    private var loadProgress by mutableFloatStateOf(0.08f)
    private var sceneReady by mutableStateOf(false)
    private var errorMessage by mutableStateOf<String?>(null)
    private var backExitBannerVisible by mutableStateOf(false)

    private lateinit var nativeBridge: MolodetskaNativeBridge
    private lateinit var assetLoader: WebViewAssetLoader

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        hideSystemBars()

        // Zero-copy native C++ AssetManager streaming straight into Chromium OpenGL ES 2.0/3.0
        assetLoader = WebViewAssetLoader.Builder()
            .setDomain("appassets.androidplatform.net")
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        nativeBridge = MolodetskaNativeBridge(
            activity = this,
            scope = activityScope,
            webViewProvider = { gameWebView },
            gpuInfoProvider = { gpuInfo },
            onSceneReadyCallback = {
                loadProgress = 1f
                sceneReady = true
            },
        )

        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    val now = System.currentTimeMillis()
                    if (now - lastBackPressMs < 2200L) {
                        finish()
                    } else {
                        lastBackPressMs = now
                        backExitBannerVisible = true
                    }
                }
            },
        )

        setContent {
            val colors = darkColorScheme(
                primary = Color(0xFF4ADE80),
                secondary = Color(0xFFFACC15),
                background = Color(0xFF0A160E),
                surface = Color(0xFF112217),
            )
            MaterialTheme(colorScheme = colors) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = Color(0xFF0A160E),
                ) {
                    ComposeGameShell(
                        gpuInfo = gpuInfo,
                        loadProgress = loadProgress,
                        sceneReady = sceneReady,
                        errorMessage = errorMessage,
                        backExitBannerVisible = backExitBannerVisible,
                        onHideBackBanner = { backExitBannerVisible = false },
                        onGpuDetected = { info -> gpuInfo = info },
                        onRetry = { reloadGame() },
                        createWebView = { createConfiguredWebView() },
                    )
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createConfiguredWebView(): WebView {
        gameWebView?.let { existing ->
            (existing.parent as? ViewGroup)?.removeView(existing)
            return existing
        }

        val wv = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
            setBackgroundColor(AndroidColor.parseColor("#0A160E"))
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            overScrollMode = View.OVER_SCROLL_NEVER
            isHapticFeedbackEnabled = false
            isLongClickable = false
            setOnLongClickListener { true }

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                useWideViewPort = true
                loadWithOverviewMode = true
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                cacheMode = WebSettings.LOAD_DEFAULT
                mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                userAgentString = "$userAgentString MolodetskaFarmaApp/2.0-Compose"
            }

            addJavascriptInterface(nativeBridge, "MolodetskaNative")

            webChromeClient = object : WebChromeClient() {
                override fun onProgressChanged(view: WebView?, newProgress: Int) {
                    val mapped = 0.12f + (newProgress / 100f) * 0.84f
                    if (mapped > loadProgress) {
                        loadProgress = mapped
                    }
                }

                override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean = true
            }

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest?,
                ): WebResourceResponse? {
                    val url = request?.url ?: return null
                    if (url.host != "appassets.androidplatform.net") return null

                    val normalized = normalizeAssetUri(url)
                    val res = assetLoader.shouldInterceptRequest(normalized) ?: return null
                    val path = normalized.path.orEmpty().lowercase()
                    val mime = when {
                        path.endsWith(".glb") -> "model/gltf-binary"
                        path.endsWith(".wasm") -> "application/wasm"
                        path.endsWith(".js") || path.endsWith(".mjs") -> "application/javascript"
                        path.endsWith(".css") -> "text/css"
                        path.endsWith(".svg") -> "image/svg+xml"
                        path.endsWith(".png") -> "image/png"
                        path.endsWith(".jpg") || path.endsWith(".jpeg") -> "image/jpeg"
                        path.endsWith(".webp") -> "image/webp"
                        path.endsWith(".webmanifest") || path.endsWith(".json") -> "application/json"
                        else -> res.mimeType ?: "application/octet-stream"
                    }
                    val headers = HashMap(res.responseHeaders ?: emptyMap())
                    headers["Access-Control-Allow-Origin"] = "*"
                    headers["Cache-Control"] = if (path.endsWith(".html")) {
                        "no-cache"
                    } else {
                        "public, max-age=31536000, immutable"
                    }
                    res.mimeType = mime
                    res.responseHeaders = headers
                    return res
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    // Fallback dismissal if notifySceneReady arrives later
                    view?.postDelayed({
                        if (!sceneReady && errorMessage == null) {
                            loadProgress = 1f
                            sceneReady = true
                        }
                    }, 3500L)
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?,
                ) {
                    super.onReceivedError(view, request, error)
                    if (request?.isForMainFrame == true) {
                        errorMessage = "Помилка завантаження 3D-світу: ${error?.description}"
                    }
                }

                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: RenderProcessGoneDetail?,
                ): Boolean {
                    reloadGame()
                    return true
                }
            }

            loadUrl(GAME_URL)
        }

        gameWebView = wv
        return wv
    }

    private fun normalizeAssetUri(uri: Uri): Uri {
        val p = uri.path.orEmpty()
        val fixedPath = when {
            p.isEmpty() || p == "/" || p == "/assets" || p == "/assets/" || p == "/assets/www" || p == "/assets/www/" ->
                "/assets/www/index.html"
            p.startsWith("/assets/www/") -> p
            p.startsWith("/assets/") -> "/assets/www/${p.removePrefix("/assets/")}"
            p.startsWith("/www/") -> "/assets$p"
            else -> "/assets/www/${p.removePrefix("/")}"
        }
        return uri.buildUpon().path(fixedPath).build()
    }

    private fun reloadGame() {
        errorMessage = null
        sceneReady = false
        loadProgress = 0.1f
        gameWebView?.loadUrl(GAME_URL)
    }

    private fun hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    override fun onResume() {
        super.onResume()
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        hideSystemBars()
        gameWebView?.onResume()
    }

    override fun onPause() {
        gameWebView?.onPause()
        super.onPause()
    }

    @Suppress("DEPRECATION")
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            gameWebView?.clearCache(false)
        }
    }

    override fun onDestroy() {
        activityScope.cancel()
        gameWebView?.destroy()
        gameWebView = null
        super.onDestroy()
    }
}

@Composable
private fun ComposeGameShell(
    gpuInfo: GpuHardwareInfo,
    loadProgress: Float,
    sceneReady: Boolean,
    errorMessage: String?,
    backExitBannerVisible: Boolean,
    onHideBackBanner: () -> Unit,
    onGpuDetected: (GpuHardwareInfo) -> Unit,
    onRetry: () -> Unit,
    createWebView: () -> WebView,
) {
    LaunchedEffect(backExitBannerVisible) {
        if (backExitBannerVisible) {
            delay(2200L)
            onHideBackBanner()
        }
    }

    val smoothProgress by animateFloatAsState(
        targetValue = loadProgress.coerceIn(0.05f, 1f),
        label = "splash_progress",
    )

    Box(modifier = Modifier.fillMaxSize()) {
        // Hardware-accelerated 3D Game Engine surface
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { createWebView() },
        )

        // Native OpenGL ES 2.0 + Jetpack Compose launch splash (detached completely once ready -> 0% GPU cost!)
        AnimatedVisibility(
            visible = !sceneReady && errorMessage == null,
            exit = fadeOut(),
        ) {
            Box(modifier = Modifier.fillMaxSize()) {
                AndroidView(
                    modifier = Modifier.fillMaxSize(),
                    factory = { ctx -> GlEs20FarmBackdropView(ctx, onGpuDetected) },
                )

                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(
                            Brush.verticalGradient(
                                listOf(
                                    Color(0x6606120B),
                                    Color(0x9908170E),
                                ),
                            ),
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(24.dp))
                            .background(Color(0xCC0D1E14))
                            .border(1.dp, Color(0x554ADE80), RoundedCornerShape(24.dp))
                            .padding(horizontal = 28.dp, vertical = 22.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(22.dp),
                    ) {
                        Image(
                            painter = painterResource(id = R.drawable.app_icon_tractor),
                            contentDescription = "Молодецька Ферма 3D",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(96.dp)
                                .clip(RoundedCornerShape(22.dp))
                                .border(2.dp, Color(0xAA4ADE80), RoundedCornerShape(22.dp)),
                        )

                        Column(modifier = Modifier.width(280.dp)) {
                            Text(
                                text = "МОЛОДЕЦЬКА ФЕРМА",
                                color = Color.White,
                                fontSize = 22.sp,
                                fontWeight = FontWeight.ExtraBold,
                                letterSpacing = 0.8.sp,
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = "Завантаження 3D-світу та техніки...",
                                color = Color(0xFFA7F3D0),
                                fontSize = 13.sp,
                            )
                            Spacer(modifier = Modifier.height(14.dp))
                            LinearProgressIndicator(
                                progress = { smoothProgress },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(8.dp)
                                    .clip(RoundedCornerShape(999.dp)),
                                color = Color(0xFF4ADE80),
                                trackColor = Color(0x33FFFFFF),
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            Text(
                                text = "OpenGL ES 2.0 · ${gpuInfo.renderer.take(32)} · ${(gpuInfo.totalRamMb / 1024f).let { String.format("%.1f", it) }} GB RAM",
                                color = Color(0xFF94A3B8),
                                fontSize = 10.sp,
                                maxLines = 1,
                            )
                        }
                    }
                }
            }
        }

        // Native Jetpack Compose Error Fallback
        if (errorMessage != null) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xEE0A160E))
                    .padding(24.dp),
                contentAlignment = Alignment.Center,
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Text(
                        text = errorMessage,
                        color = Color.White,
                        fontSize = 15.sp,
                        textAlign = TextAlign.Center,
                    )
                    Button(
                        onClick = onRetry,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = Color(0xFF22C55E),
                            contentColor = Color(0xFF052E16),
                        ),
                    ) {
                        Text(text = "Спробувати знову", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        // Double-back-to-exit Compose Pill
        AnimatedVisibility(
            visible = backExitBannerVisible,
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 24.dp),
            exit = fadeOut(),
        ) {
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color(0xE6111827))
                    .border(1.dp, Color(0x55FACC15), RoundedCornerShape(999.dp))
                    .padding(horizontal = 20.dp, vertical = 10.dp),
            ) {
                Text(
                    text = "Натисніть «Назад» ще раз, щоб вийти з гри",
                    color = Color.White,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }
    }
}
