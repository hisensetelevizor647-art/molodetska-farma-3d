package com.molodetskafarma.game

import android.app.Activity
import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONObject

/**
 * Native Kotlin bridge exposed to the 3D engine as `window.MolodetskaNative`:
 * - Reports OpenGL ES 2.0 hardware GPU info & device RAM
 * - Handles smooth Jetpack Compose splash dismissal when the first 3D frame renders
 * - Triggers native low-latency Android haptics (horn, hitch, rewards)
 * - Runs native Android Credential Manager Google Sign-In so Firebase Multiplayer
 *   authenticates with a real Google account (zero WebView 403 disallowed_useragent errors!).
 */
class MolodetskaNativeBridge(
    private val activity: Activity,
    private val scope: CoroutineScope,
    private val webViewProvider: () -> WebView?,
    private val gpuInfoProvider: () -> GpuHardwareInfo,
    private val onSceneReadyCallback: () -> Unit,
) {

    @JavascriptInterface
    fun getGpuInfoJson(): String {
        val g = gpuInfoProvider()
        return JSONObject()
            .put("renderer", g.renderer)
            .put("vendor", g.vendor)
            .put("version", g.version)
            .put("maxTextureSize", g.maxTextureSize)
            .put("totalRamMb", g.totalRamMb)
            .put("isLowRam", g.isLowRam)
            .toString()
    }

    @JavascriptInterface
    fun notifySceneReady() {
        activity.runOnUiThread {
            onSceneReadyCallback()
        }
    }

    @JavascriptInterface
    fun vibrate(durationMs: Int) {
        val safeMs = durationMs.coerceIn(10, 120).toLong()
        try {
            val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = activity.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                vm?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                activity.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }
            vibrator?.vibrate(
                VibrationEffect.createOneShot(safeMs, VibrationEffect.DEFAULT_AMPLITUDE),
            )
        } catch (_: Throwable) {
            // Device without vibrator motor
        }
    }

    @JavascriptInterface
    fun requestGoogleIdToken(serverClientId: String) {
        scope.launch(Dispatchers.Main) {
            try {
                val credentialManager = CredentialManager.create(activity)
                val googleIdOption = GetGoogleIdOption.Builder()
                    .setFilterByAuthorizedAccounts(false)
                    .setServerClientId(serverClientId)
                    .setAutoSelectEnabled(false)
                    .build()
                val request = GetCredentialRequest.Builder()
                    .addCredentialOption(googleIdOption)
                    .build()
                val result = credentialManager.getCredential(
                    context = activity,
                    request = request,
                )
                val cred = result.credential
                if (cred is CustomCredential &&
                    cred.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                ) {
                    val token = GoogleIdTokenCredential.createFrom(cred.data).idToken
                    deliverGoogleToken(token, null)
                } else {
                    deliverGoogleToken(null, "Не вдалося отримати Google-токен. Спробуйте швидкий вхід за імʼям.")
                }
            } catch (e: GetCredentialException) {
                deliverGoogleToken(
                    null,
                    e.errorMessage?.toString()
                        ?: "Google-вхід скасовано або недоступний. Використайте швидкий вхід за імʼям.",
                )
            } catch (t: Throwable) {
                deliverGoogleToken(
                    null,
                    t.message ?: "Помилка Google-входу. Спробуйте швидкий вхід за імʼям.",
                )
            }
        }
    }

    private fun deliverGoogleToken(token: String?, error: String?) {
        val wv = webViewProvider() ?: return
        val tokJs = if (token != null) JSONObject.quote(token) else "null"
        val errJs = if (error != null) JSONObject.quote(error) else "null"
        activity.runOnUiThread {
            wv.evaluateJavascript(
                "window.__onAndroidGoogleIdToken && window.__onAndroidGoogleIdToken($tokJs, $errJs);",
                null,
            )
        }
    }
}
