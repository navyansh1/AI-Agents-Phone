# Standalone SIM-audio probe

This diagnostic separates a carrier/audio HAL problem from a React Native or Gemini problem. It makes **no model API calls**. It captures only signal measurements (sample count, RMS and peak), not a stored call recording. The remote tester must explicitly confirm hearing the injected greeting. A passed recorder initialization alone is not a successful call.

Compile `CallRouteTest.java` using JDK 17, an installed `android.jar` (API 34+), and Android build-tools `d8`. Include both `CallRouteTest.class` and its inner classes in the DEX input. Push the resulting `classes.dex` to `/data/local/tmp/linekeeper-route-test.dex` using ADB. Push a raw little-endian signed PCM16 **48 kHz stereo** spoken greeting to `/data/local/tmp/linekeeper-greeting.pcm`.

For a no-call recorder initialization check:

```sh
adb shell 'CLASSPATH=/data/local/tmp/linekeeper-route-test.dex app_process /system/bin CallRouteTest /data/local/tmp/linekeeper-greeting.pcm probe'
```

To make one authorized test call (the script hangs up afterward):

```sh
python3 scripts/test-phone-audio.py --serial YOUR_ADB_SERIAL --number +919876543210
```

Use `--port 5039` if a separate ADB server was selected. Check `PREFERRED_TELEPHONY`, `ACTUAL_OUTPUT_TYPE` (18 is `TYPE_TELEPHONY`), `DOWNLINK_SAMPLES`, RMS/peak and the remote listener's report. A failure must stay a failure in the hardware qualification record.

The shell context starts with the same Android attribution pattern as OpenLine (MIT). Samsung controller initialization follows scrcpy's documented workaround (#4467, Apache 2.0). See `licenses/` and the application research notes. These hidden platform APIs can change across firmware updates.
