package com.molodetskafarma.game

import android.app.ActivityManager
import android.content.Context
import android.opengl.GLES20
import android.opengl.GLSurfaceView
import android.os.SystemClock
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10

data class GpuHardwareInfo(
    val renderer: String = "OpenGL ES 2.0",
    val vendor: String = "Android",
    val version: String = "OpenGL ES 2.0",
    val maxTextureSize: Int = 2048,
    val totalRamMb: Int = 4096,
    val isLowRam: Boolean = false,
)

/**
 * Native OpenGL ES 2.0 GLSurfaceView & shader renderer.
 * - Compiles and runs an authentic GLSL ES 1.00 golden-wheat sunset/sky shader at 60 FPS
 *   behind the Jetpack Compose launch screen (zero black screen, zero spinner).
 * - Queries hardware GL_RENDERER / GL_VENDOR / GL_MAX_TEXTURE_SIZE directly from GLES20
 *   and reports device RAM so the 3D farm engine tunes itself cleanly to the phone GPU.
 */
class GlEs20FarmBackdropView(
    context: Context,
    private val onGpuDetected: (GpuHardwareInfo) -> Unit,
) : GLSurfaceView(context) {

    init {
        setEGLContextClientVersion(2)
        setRenderer(FarmBackdropRenderer(context.applicationContext, onGpuDetected))
        renderMode = RENDERMODE_CONTINUOUSLY
    }

    private class FarmBackdropRenderer(
        private val appContext: Context,
        private val onGpuDetected: (GpuHardwareInfo) -> Unit,
    ) : Renderer {

        private var programId = 0
        private var positionLoc = 0
        private var timeLoc = 0
        private var resolutionLoc = 0
        private var viewportW = 1f
        private var viewportH = 1f
        private var startTimeMs = SystemClock.uptimeMillis()

        private val quadVertices: FloatBuffer = ByteBuffer
            .allocateDirect(8 * 4)
            .order(ByteOrder.nativeOrder())
            .asFloatBuffer()
            .apply {
                put(floatArrayOf(-1f, -1f, 1f, -1f, -1f, 1f, 1f, 1f))
                position(0)
            }

        override fun onSurfaceCreated(gl: GL10?, config: EGLConfig?) {
            GLES20.glClearColor(0.04f, 0.09f, 0.06f, 1.0f)

            val renderer = GLES20.glGetString(GLES20.GL_RENDERER) ?: "OpenGL ES 2.0"
            val vendor = GLES20.glGetString(GLES20.GL_VENDOR) ?: "Android"
            val version = GLES20.glGetString(GLES20.GL_VERSION) ?: "OpenGL ES 2.0"
            val maxTexArr = IntArray(1)
            GLES20.glGetIntegerv(GLES20.GL_MAX_TEXTURE_SIZE, maxTexArr, 0)

            val am = appContext.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
            val memInfo = ActivityManager.MemoryInfo()
            am?.getMemoryInfo(memInfo)
            val totalRamMb = (memInfo.totalMem / (1024L * 1024L)).toInt().coerceAtLeast(1024)
            val isLowRam = am?.isLowRamDevice == true || totalRamMb <= 4096

            onGpuDetected(
                GpuHardwareInfo(
                    renderer = renderer,
                    vendor = vendor,
                    version = version,
                    maxTextureSize = maxTexArr[0].coerceAtLeast(1024),
                    totalRamMb = totalRamMb,
                    isLowRam = isLowRam,
                ),
            )

            val vShader = compileShader(GLES20.GL_VERTEX_SHADER, VERTEX_SHADER)
            val fShader = compileShader(GLES20.GL_FRAGMENT_SHADER, FRAGMENT_SHADER)
            programId = GLES20.glCreateProgram().also { prog ->
                GLES20.glAttachShader(prog, vShader)
                GLES20.glAttachShader(prog, fShader)
                GLES20.glLinkProgram(prog)
            }
            positionLoc = GLES20.glGetAttribLocation(programId, "aPos")
            timeLoc = GLES20.glGetUniformLocation(programId, "uTime")
            resolutionLoc = GLES20.glGetUniformLocation(programId, "uRes")
            startTimeMs = SystemClock.uptimeMillis()
        }

        override fun onSurfaceChanged(gl: GL10?, width: Int, height: Int) {
            viewportW = width.coerceAtLeast(1).toFloat()
            viewportH = height.coerceAtLeast(1).toFloat()
            GLES20.glViewport(0, 0, width, height)
        }

        override fun onDrawFrame(gl: GL10?) {
            GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
            if (programId == 0) return

            val elapsedSec = (SystemClock.uptimeMillis() - startTimeMs) / 1000f
            GLES20.glUseProgram(programId)
            GLES20.glUniform1f(timeLoc, elapsedSec)
            GLES20.glUniform2f(resolutionLoc, viewportW, viewportH)
            GLES20.glEnableVertexAttribArray(positionLoc)
            GLES20.glVertexAttribPointer(positionLoc, 2, GLES20.GL_FLOAT, false, 0, quadVertices)
            GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
            GLES20.glDisableVertexAttribArray(positionLoc)
        }

        private fun compileShader(type: Int, src: String): Int {
            val shader = GLES20.glCreateShader(type)
            GLES20.glShaderSource(shader, src)
            GLES20.glCompileShader(shader)
            return shader
        }

        companion object {
            private const val VERTEX_SHADER = """
                attribute vec2 aPos;
                varying vec2 vUv;
                void main() {
                    vUv = aPos * 0.5 + 0.5;
                    gl_Position = vec4(aPos, 0.0, 1.0);
                }
            """

            private const val FRAGMENT_SHADER = """
                precision mediump float;
                varying vec2 vUv;
                uniform float uTime;
                uniform vec2 uRes;

                void main() {
                    vec2 uv = vUv;
                    // Sunlit Ukrainian farm sky -> golden wheat horizon -> emerald valley
                    vec3 topSky = vec3(0.05, 0.14, 0.11);
                    vec3 midSky = vec3(0.09, 0.25, 0.16);
                    vec3 horizon = vec3(0.32, 0.44, 0.18);
                    vec3 col = mix(horizon, midSky, smoothstep(0.18, 0.58, uv.y));
                    col = mix(col, topSky, smoothstep(0.52, 1.0, uv.y));

                    // Warm sun glow near horizon
                    vec2 sunPos = vec2(0.5 + 0.04 * sin(uTime * 0.35), 0.42);
                    float dSun = length((uv - sunPos) * vec2(uRes.x / max(uRes.y, 1.0), 1.0));
                    col += vec3(0.45, 0.36, 0.12) * exp(-dSun * 3.2);

                    // Soft rolling wheat-field waves in foreground
                    float wave1 = 0.26 + 0.025 * sin(uv.x * 5.0 + uTime * 0.65) + 0.012 * cos(uv.x * 11.0 - uTime * 0.4);
                    float wave2 = 0.16 + 0.020 * sin(uv.x * 7.5 - uTime * 0.85);
                    if (uv.y < wave1) {
                        col = mix(col, vec3(0.16, 0.30, 0.13), 0.72);
                    }
                    if (uv.y < wave2) {
                        float shimmer = 0.5 + 0.5 * sin(uv.x * 28.0 + uTime * 2.1);
                        col = mix(vec3(0.28, 0.24, 0.08), vec3(0.48, 0.38, 0.12), shimmer * 0.45);
                    }

                    // Gentle vignette
                    float vig = 1.0 - 0.35 * length((uv - 0.5) * 1.35);
                    gl_FragColor = vec4(col * clamp(vig, 0.45, 1.0), 1.0);
                }
            """
        }
    }
}
