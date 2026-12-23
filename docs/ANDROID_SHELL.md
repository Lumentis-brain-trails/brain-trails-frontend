# The Android shell

On Android the site already reaches a Muse from Chrome or Edge (Web Bluetooth),
with nothing installed. The **Brain Trails app** for Android is for people who
want an icon on the home screen and a full-screen app: the same arrangement as
the [iOS shell](IOS_SHELL.md), a web view on the deployed site plus a Bluetooth
bridge ([Capacitor](https://capacitorjs.com) with
`@capacitor-community/bluetooth-le`).

The bridge is needed there too: an installed app's web view has no Web
Bluetooth, only Chrome itself does. `isNativeShell()` is true inside either
shell, so `bluetoothTransport()` answers `native` and the one Muse driver runs
over the plugin.

It is the same webapp, not a second one, and **it needs the internet**: the app
holds no pages of its own. `capacitor.config.ts` points the web view at the
deployment (`server.url`); without a connection it shows `shell/index.html`.
The SDK only builds the app; which site it opens is the address written into
the build (`BT_SHELL_URL`).

## Get an APK without installing anything

The `android` workflow builds a debug APK on GitHub and keeps it for 14 days:

```bash
gh workflow run android -f shell_url=https://dev.braintrails.online
```

Download `brain-trails-debug-apk` from the run's page, copy `app-debug.apk` to
the phone or tablet and open it (Android asks once to allow installs from that
source). The workflow also runs on a pull request that touches the shell, and
then the APK opens dev.

A debug APK is signed with a key made for that one build. Android refuses to
install it over an APK from another build: uninstall the old one first. It is
for our own devices and must not be handed to testers as a release.

## Build and run on a Mac

Needs [Android Studio](https://developer.android.com/studio), which downloads
the Android SDK on its first start and brings its own Java 21. `android/` is a
generated Gradle project that is committed; what `cap sync` writes into it
(`app/src/main/assets/`) is ignored.

```bash
npm install
npm run android:sync      # write the config into the Gradle project
npm run android:open      # open it in Android Studio, pick a device, Run
```

`npm run android:apk` syncs and builds `android/app/build/outputs/apk/debug/app-debug.apk`
from the command line (it needs `ANDROID_HOME` and Java 21).

Point a build at another environment with `BT_SHELL_URL`, as on iOS
(`BT_SHELL_URL=https://dev.braintrails.online npm run android:sync`).

The Android **emulator has no Bluetooth radio**: pairing can only be tested on a
real device.

## Permissions

- Android 12 and later: the app asks for "nearby devices" only. The manifest
  declares `BLUETOOTH_SCAN` with `neverForLocation` and the bridge initialises
  the plugin with `androidNeverForLocation: true`; the two go together.
- Android 11 and older: a Bluetooth scan needs the location permission, so the
  manifest asks for it up to API 30 and no further.
- `allowBackup` is off: the web view holds the session cookie, and that does
  not belong in a device backup.

## Signing and distribution

A release needs a keystore that Lumentis owns and keeps: the same key signs
every later update, and losing it means a new app on the store. It is not in
the repository and no workflow has it yet. Google Play needs a developer
account (25 USD once), a signed App Bundle (`./gradlew bundleRelease`) and,
for an app that touches health, the store's data-safety form.

The application id is `work.lumentis.braintrails`, as on iOS; change it in
`capacitor.config.ts` and `android/app/build.gradle` before the first store
submission, not after.
