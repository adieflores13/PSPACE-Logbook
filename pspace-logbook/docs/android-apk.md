# Android APK

With Node dependencies, JDK 17 and the Android SDK installed, run:

```sh
npm run build:android:apk
```

The signed, standalone APK is written to `artifacts/pspace-logbook-<version>-production.apk` (currently `pspace-logbook-1.0.1-production.apk`). It supports ARM64 and ARMv7 Android devices and does not require Expo Go or Metro. Android 7.0 or later is required by this Expo version.

The `production-apk` profile in `eas.json` supplies `https://pspace.app`. Local dotenv loading is disabled during this build, so a simulator or development `.env.local` cannot replace the production backend. The command regenerates the JavaScript bundle and verifies its embedded production origin before copying the APK to `artifacts/`. Only the PSPACE Flask API is used; the TypeScript backend is not involved.

The first local build generates a private release signing key and password in `.credentials/android/`. Securely back up this entire directory, keep it private, and reuse it for subsequent APK builds. Do not commit or share it. Losing or replacing the key prevents updates to an existing installation without uninstalling it, which can remove locally stored flight records. Both signing credentials and generated artifacts are gitignored.

Native Android files are generated under the ignored `android/` directory. The signing override is applied by the local build command, not by editing these generated files. The command preserves the existing Expo Go development shortcuts (`npm start`, `npm run android` and `npm run ios`).

This local command does not require an Expo cloud account. If using the EAS cloud profile instead, configure the same signing key in EAS to preserve APK update compatibility. Increase `expo.android.versionCode` for subsequent distributed releases.
