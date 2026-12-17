/* global __dirname */
const { spawnSync } = require("node:child_process");
const { Buffer } = require("node:buffer");
const { randomBytes } = require("node:crypto");
const { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { homedir } = require("node:os");
const { resolve } = require("node:path");

const root = resolve(__dirname, "..");
const config = JSON.parse(readFileSync(resolve(root, "eas.json"), "utf8")).build["production-apk"];
const { expo } = JSON.parse(readFileSync(resolve(root, "app.json"), "utf8"));
const env = { ...process.env, ...config.env, CI: "1", NODE_ENV: "production" };
if (env.EXPO_PUBLIC_PSPACE_URL !== "https://pspace.app" || env.EXPO_NO_DOTENV !== "1") {
  throw new Error("The production APK must use https://pspace.app without local .env overrides.");
}
env.ANDROID_HOME ||= env.ANDROID_SDK_ROOT || resolve(homedir(), "Library/Android/sdk");
if (!existsSync(env.ANDROID_HOME)) throw new Error("Set ANDROID_HOME to your installed Android SDK.");

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, env, stdio: "inherit", ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed with exit code ${result.status}.`);
}

const credentialsDir = resolve(root, ".credentials/android");
const credentialsFile = resolve(credentialsDir, "release.json");
const keystoreFile = resolve(credentialsDir, "release.jks");
mkdirSync(credentialsDir, { recursive: true, mode: 0o700 });
chmodSync(resolve(root, ".credentials"), 0o700);
chmodSync(credentialsDir, 0o700);

if (existsSync(credentialsFile) !== existsSync(keystoreFile)) {
  throw new Error("Incomplete signing credentials. Restore both release.json and release.jks from your backup.");
}
if (!existsSync(keystoreFile)) {
  const password = randomBytes(32).toString("hex");
  run("keytool", [
    "-genkeypair", "-keystore", keystoreFile, "-storetype", "PKCS12",
    "-alias", "pspace-logbook", "-keyalg", "RSA", "-keysize", "3072", "-validity", "10000",
    "-dname", "CN=PSPACE Logbook, O=PSPACE", "-storepass:env", "PSPACE_SIGNING_PASSWORD",
    "-keypass:env", "PSPACE_SIGNING_PASSWORD", "-noprompt",
  ], { env: { ...env, PSPACE_SIGNING_PASSWORD: password } });
  writeFileSync(credentialsFile, JSON.stringify({ alias: "pspace-logbook", password }), { mode: 0o600, flag: "wx" });
  chmodSync(keystoreFile, 0o600);
}

console.log(`Building standalone Android release against ${env.EXPO_PUBLIC_PSPACE_URL}`);
const packageFile = resolve(root, "package.json");
const originalScripts = JSON.parse(readFileSync(packageFile, "utf8")).scripts;
try {
  run(process.execPath, [
    resolve(root, "node_modules/expo/bin/cli"), "prebuild", "--platform", "android", "--no-install",
    "--skip-dependency-update", "react,react-native",
  ]);
} finally {
  // Prebuild rewrites the Expo Go shortcuts; keep the existing development workflow.
  const pkg = JSON.parse(readFileSync(packageFile, "utf8"));
  let changed = false;
  for (const platform of ["android", "ios"]) {
    if (originalScripts[platform] === `expo start --${platform}` && pkg.scripts[platform] === `expo run:${platform}`) {
      pkg.scripts[platform] = originalScripts[platform];
      changed = true;
    }
  }
  if (changed) writeFileSync(packageFile, `${JSON.stringify(pkg, null, 2)}\n`);
}
// Never reuse JavaScript packaged by a native build against a different backend.
rmSync(resolve(root, "android/app/build/generated/assets/createBundleReleaseJsAndAssets/index.android.bundle"), { force: true });
// Expo skips Metro's cache reset in CI; a local release must not reuse test-server transforms.
run(resolve(root, "android/gradlew"), [
  ":app:assembleRelease", "--no-daemon", "--console=plain", "--max-workers=2",
  "-I", resolve(__dirname, "android-release.init.gradle"),
  "-PreactNativeArchitectures=arm64-v8a,armeabi-v7a",
], { cwd: resolve(root, "android"), env: { ...env, CI: "0" } });

const artifactDir = resolve(root, "artifacts");
const apkFile = resolve(root, "android/app/build/outputs/apk/release/app-release.apk");
const bundled = spawnSync("unzip", ["-p", apkFile, "assets/index.android.bundle"], { maxBuffer: 64 * 1024 * 1024 });
if (bundled.error || bundled.status !== 0 || !bundled.stdout.includes(Buffer.from(env.EXPO_PUBLIC_PSPACE_URL))) {
  throw new Error("The APK bundle does not contain the production backend. No distributable was copied.");
}
mkdirSync(artifactDir, { recursive: true });
const output = resolve(artifactDir, `pspace-logbook-${expo.version}-production.apk`);
copyFileSync(apkFile, output);
console.log(`\nAPK: ${output}\nBackend: ${env.EXPO_PUBLIC_PSPACE_URL}`);
console.log("Back up .credentials/android securely. The same signing key is required for future APK updates.");
