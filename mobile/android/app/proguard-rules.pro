// =============================================================================
// MEDORBITS GLOBAL
// File: /mobile/android/app/proguard-rules.pro
// Version: 3.2.2
// Purpose: Android R8 / ProGuard release optimization
// Framework: Capacitor 7
// =============================================================================

// -----------------------------------------------------------------------------
// Preserve annotation and generic metadata
// -----------------------------------------------------------------------------

-keepattributes *Annotation*
-keepattributes Signature
-keepattributes InnerClasses
-keepattributes EnclosingMethod
-keepattributes Exceptions
-keepattributes SourceFile,LineNumberTable

// -----------------------------------------------------------------------------
// Capacitor framework
// -----------------------------------------------------------------------------

// Preserve Capacitor plugin registration and reflection metadata.
-keep @com.getcapacitor.annotation.CapacitorPlugin class * {
    *;
}

// Preserve plugin methods exposed through the Capacitor bridge.
-keepclassmembers class * {
    @com.getcapacitor.annotation.PluginMethod <methods>;
}

// Preserve JavaScript-accessible plugin methods.
-keepclassmembers class * extends com.getcapacitor.Plugin {
    public <methods>;
}

// -----------------------------------------------------------------------------
// Android activity and application components
// -----------------------------------------------------------------------------

-keep public class com.medorbits.app.MainActivity {
    public <init>();
}

-keep class * extends android.app.Application {
    public <init>();
}

-keep class * extends android.app.Activity {
    public <init>();
}

// -----------------------------------------------------------------------------
// JavaScript bridge and reflection
// -----------------------------------------------------------------------------

-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

// Preserve native methods.
-keepclassmembers class * {
    native <methods>;
}

// -----------------------------------------------------------------------------
// Serialization compatibility
// -----------------------------------------------------------------------------

-keepclassmembers class * implements java.io.Serializable {
    private static final long serialVersionUID;
    private java.lang.Object writeReplace();
    private java.lang.Object readResolve();
}

// -----------------------------------------------------------------------------
// Parcelable compatibility
// -----------------------------------------------------------------------------

-keepclassmembers class * implements android.os.Parcelable {
    public static final android.os.Parcelable$Creator CREATOR;
}

// -----------------------------------------------------------------------------
// Enum compatibility
// -----------------------------------------------------------------------------

-keepclassmembers enum * {
    public static **[] values();
    public static ** valueOf(java.lang.String);
}

// -----------------------------------------------------------------------------
// Runtime annotations
// -----------------------------------------------------------------------------

-keepattributes RuntimeVisibleAnnotations
-keepattributes RuntimeVisibleParameterAnnotations
-keepattributes AnnotationDefault

// -----------------------------------------------------------------------------
// Optional JavaScript / WebView integrations
// -----------------------------------------------------------------------------

-keepclassmembers class * {
    @android.webkit.JavascriptInterface <fields>;
}

// -----------------------------------------------------------------------------
// Diagnostics
// -----------------------------------------------------------------------------

// Preserve source line information for production crash diagnostics.
-keepattributes SourceFile,LineNumberTable

// -----------------------------------------------------------------------------
// R8 optimization
// -----------------------------------------------------------------------------

// Allow standard R8 shrinking, optimization and obfuscation.
// Avoid broad framework-wide keep rules.
// Add targeted rules only when required by actual dependencies.

// =============================================================================
// END OF MEDORBITS PROGUARD CONFIGURATION
// =============================================================================
