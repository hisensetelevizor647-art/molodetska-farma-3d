-keepclassmembers class com.molodetskafarma.game.MolodetskaNativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.molodetskafarma.game.MolodetskaNativeBridge { *; }
-keep class com.molodetskafarma.game.GpuHardwareInfo { *; }
-keepattributes JavascriptInterface,*Annotation*,Signature,InnerClasses,EnclosingMethod
-dontwarn com.google.android.libraries.identity.googleid.**
-dontwarn androidx.credentials.**
