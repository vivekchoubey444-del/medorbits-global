# =============================================================================
# MEDORBITS GLOBAL -- ANDROID PROGUARD RULES
# File: /mobile/android/app/proguard-rules.pro
# Version: 3.2.2
#
# Purpose:
#   - Enable safe code shrinking and obfuscation.
#   - Preserve Android framework entry points.
#   - Protect reflection-based serialization.
#   - Preserve networking and dependency-injection integrations.
#   - Remove unnecessary debug metadata in release builds.
#
# IMPORTANT:
#   Add keep rules for libraries actually used by the application.
#   Do not assume these rules replace library-specific consumer rules.
# =============================================================================


# =============================================================================
# 1. GENERAL OPTIMIZATION
# =============================================================================

# Preserve source file and line information for useful production stack traces.
-keepattributes SourceFile,LineNumberTable

# Preserve annotations and generic signatures used by reflection.
-keepattributes *Annotation*
-keepattributes Signature
-keepattributes InnerClasses,EnclosingMethod

# Allow optimization and obfuscation of eligible application classes.
# Android Gradle Plugin supplies the standard optimization configuration.


# =============================================================================
# 2. ANDROID COMPONENTS
# =============================================================================

# Preserve Android framework-instantiated application components.
-keep public class * extends android.app.Application

-keep public class * extends android.app.Activity

-keep public class * extends android.app.Service

-keep public class * extends android.content.BroadcastReceiver

-keep public class * extends android.content.ContentProvider

# Preserve Android framework callbacks.
-keepclassmembers class * {
    public void onClick(android.view.View);
}

# Preserve custom views instantiated through XML.
-keep public class * extends android.view.View {
    public <init>(android.content.Context);
    public <init>(android.content.Context, android.util.AttributeSet);
    public <init>(android.content.Context, android.util.AttributeSet, int);
}


# =============================================================================
# 3. ANDROIDX
# =============================================================================

# Preserve lifecycle-related annotations and metadata.
-keepattributes RuntimeVisibleAnnotations,RuntimeInvisibleAnnotations

# Preserve Parcelable implementations used by Android components.
-keepclassmembers class * implements android.os.Parcelable {
    public static final android.os.Parcelable$Creator CREATOR;
}


# =============================================================================
# 4. SERIALIZATION -- GSON
# =============================================================================

# Preserve fields annotated for Gson serialization.
-keepclassmembers,allowobfuscation class * {
    @com.google.gson.annotations.SerializedName <fields>;
}

# Preserve Gson generic type information.
-keepattributes Signature

# Preserve Gson type adapter implementations.
-keep class * extends com.google.gson.TypeAdapter

-keep class * implements com.google.gson.TypeAdapterFactory

-keep class * implements com.google.gson.JsonSerializer

-keep class * implements com.google.gson.JsonDeserializer


# =============================================================================
# 5. SERIALIZATION -- KOTLIN
# =============================================================================

# Preserve Kotlin metadata when reflection-based Kotlin libraries require it.
-keep class kotlin.Metadata { *; }

# Preserve Kotlin serialization annotations.
-keepattributes *Annotation*


# =============================================================================
# 6. NETWORKING -- OKHTTP
# =============================================================================

# Preserve OkHttp classes that may be accessed through reflection.
-keepclassmembers class okhttp3.** {
    @javax.annotation.Nullable <fields>;
}

# Preserve network interceptor implementations.
-keep class * implements okhttp3.Interceptor {
    public <init>(...);
}


# =============================================================================
# 7. RETROFIT
# =============================================================================

# Preserve Retrofit service interface annotations.
-keepattributes RuntimeVisibleAnnotations,RuntimeInvisibleAnnotations,AnnotationDefault

# Preserve Retrofit service interfaces.
-keep,allowobfuscation interface * {
    @retrofit2.http.* <methods>;
}

# Preserve generic return types required by Retrofit.
-keepattributes Signature


# =============================================================================
# 8. ROOM DATABASE
# =============================================================================

# Preserve Room database classes and entities where reflection or generated
# code requires them.
-keep class * extends androidx.room.RoomDatabase

-keep @androidx.room.Entity class * {
    <fields>;
}

# Preserve Room type converters.
-keepclassmembers class * {
    @androidx.room.TypeConverter <methods>;
}


# =============================================================================
# 9. FIREBASE
# =============================================================================

# Preserve Firebase messaging service entry points.
-keep public class * extends com.google.firebase.messaging.FirebaseMessagingService

# Preserve Firebase component callbacks.
-keepclassmembers class * {
    @com.google.firebase.messaging.FirebaseMessagingService <methods>;
}


# =============================================================================
# 10. DEPENDENCY INJECTION
# =============================================================================

# Preserve runtime annotations used by dependency injection frameworks.
-keepattributes RuntimeVisibleAnnotations,RuntimeInvisibleAnnotations,AnnotationDefault

# Preserve classes annotated with javax.inject.Inject constructors.
-keepclassmembers class * {
    @javax.inject.Inject <init>(...);
}

# Preserve classes annotated with jakarta.inject.Inject constructors.
-keepclassmembers class * {
    @jakarta.inject.Inject <init>(...);
}


# =============================================================================
# 11. NATIVE METHODS AND JNI
# =============================================================================

# Preserve native method declarations and their owning classes.
-keepclasseswithmembernames class * {
    native <methods>;
}


# =============================================================================
# 12. ENUMS
# =============================================================================

# Preserve enum methods used by reflection and serialization.
-keepclassmembers enum * {
    public static **[] values();
    public static ** valueOf(java.lang.String);
}


# =============================================================================
# 13. WEBVIEW JAVASCRIPT INTERFACE
# =============================================================================

# Preserve methods exposed through Android WebView JavaScript interfaces.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}


# =============================================================================
# 14. CUSTOM SERIALIZATION
# =============================================================================

# Preserve Java serialization entry points.
-keepclassmembers class * implements java.io.Serializable {
    private static final long serialVersionUID;
    private void writeObject(java.io.ObjectOutputStream);
    private void readObject(java.io.ObjectInputStream);
    private void readObjectNoData();
}


# =============================================================================
# 15. REMOVE DEBUG-ONLY LOGGING
# =============================================================================

# Remove verbose and debug logging calls in release builds.
# Keep warning and error logs available for production diagnostics.
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
}


# =============================================================================
# 16. OPTIONAL LIBRARY RULES
# =============================================================================

# Add library-specific rules only when the corresponding dependency is used.
#
# Examples:
#
# -keep class com.example.payment.** { *; }
# -keep class com.example.analytics.** { *; }
#
# Do not add broad package rules without checking the library's requirements.


# =============================================================================
# 17. SECURITY NOTES
# =============================================================================

# ProGuard/R8 obfuscation is not encryption.
# Never embed API secrets, private keys, passwords, or server credentials
# in the Android application.
#
# Keep production API credentials on the server.
# Use HTTPS and certificate validation.
# Validate authorization on the backend.
# Review mapping.txt and restrict access to release build artifacts.
#
# =============================================================================
# END OF FILE
# =============================================================================
