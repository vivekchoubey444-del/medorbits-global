# =============================================================================
# MEDORBITS GLOBAL
# File: /mobile/android/app/proguard-rules.pro
# Version: 3.2.2
# Purpose: Android R8 / ProGuard release optimization
# Framework: Capacitor 7
# =============================================================================

# -----------------------------------------------------------------------------
# Preserve annotation and generic metadata
# -----------------------------------------------------------------------------

-keepattributes *Annotation*
-keepattributes Signature
-keepattributes InnerClasses
-keepattributes EnclosingMethod
-keepattributes Exceptions

# -----------------------------------------------------------------------------
# Capacitor framework
# -----------------------------------------------------------------------------

-keep class com.getcapacitor.** {
    *;
}

-keep interface com.getcapacitor.** {
    *;
}

-keepclassmembers class * {
    @com.getcapacitor.annotation.CapacitorPlugin <methods>;
}

-keepclassmembers class * {
    @com.getcapacitor.annotation.PluginMethod <methods>;
}

# Preserve JavaScript-accessible plugin methods.
-keepclassmembers class * extends com.getcapacitor.Plugin {
    public <methods>;
}

# -----------------------------------------------------------------------------
# Android activity and application components
# -----------------------------------------------------------------------------

-keep public class com.medorbits.app.MainActivity {
    public <init>();
}

-keep class * extends android.app.Application {
    public <init>();
}

-keep class * extends android.app.Activity {
    public <init>();
}

# -----------------------------------------------------------------------------
# JavaScript bridge and reflection
# -----------------------------------------------------------------------------

-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

-keepclassmembers class * {
    native <methods>;
}

# -----------------------------------------------------------------------------
# Serialization and model compatibility
# -----------------------------------------------------------------------------

-keepclassmembers class * implements java.io.Serializable {
    private static final long serialVersionUID;
    private java.lang.Object writeReplace();
    private java.lang.Object readResolve();
}

# -----------------------------------------------------------------------------
# Parcelable compatibility
# -----------------------------------------------------------------------------

-keepclassmembers class * implements android.os.Parcelable {
    public static final android.os.Parcelable$Creator CREATOR;
}

# -----------------------------------------------------------------------------
# Preserve enum serialization methods
# -----------------------------------------------------------------------------

-keepclassmembers enum * {
    public static **[] values();
    public static ** valueOf(java.lang.String);
}

# -----------------------------------------------------------------------------
# Preserve runtime-visible annotations
# -----------------------------------------------------------------------------

-keepclassmembers class * {
    @java.lang.Deprecated <methods>;
}

# -----------------------------------------------------------------------------
# AndroidX compatibility
# -----------------------------------------------------------------------------

-keep class androidx.** { *; }
-dontwarn androidx.**

# -----------------------------------------------------------------------------
# Optional JavaScript / WebView integrations
# -----------------------------------------------------------------------------

-keepclassmembers class * {
    @android.webkit.JavascriptInterface <fields>;
}

# -----------------------------------------------------------------------------
# Diagnostics
# -----------------------------------------------------------------------------

# Keep source line information for production crash diagnostics.
-keepattributes SourceFile,LineNumberTable

# -----------------------------------------------------------------------------
# Optimization
# -----------------------------------------------------------------------------

# Allow standard R8 optimization and shrinking.
# Avoid broad global keep rules for application classes.
# Add library-specific rules only when required by actual dependencies.

# =============================================================================
# END OF MEDORBITS PROGUARD CONFIGURATION
# =============================================================================
