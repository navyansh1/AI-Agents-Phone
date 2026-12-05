# The shell audio helper is launched by name via app_process (never referenced from app code),
# so R8 must keep its entry point and the runtime shim it uses.
-keep class expo.modules.phoneagent.ShellAudio { public static void main(java.lang.String[]); *; }
-keep class expo.modules.phoneagent.ShellRuntime { *; }
-keep class expo.modules.phoneagent.ShellRuntime$* { *; }
# libadb-android / Conscrypt use reflection for TLS and pairing.
-keep class io.github.muntashirakon.adb.** { *; }
-keep class org.conscrypt.** { *; }
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
