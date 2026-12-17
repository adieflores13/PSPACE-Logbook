/* global __dirname */
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");

test("production APK targets the HTTPS PSPACE backend without local environment overrides", () => {
  const config = JSON.parse(readFileSync(resolve(__dirname, "../eas.json"), "utf8")).build["production-apk"];
  assert.equal(config.env.EXPO_PUBLIC_PSPACE_URL, "https://pspace.app");
  assert.equal(config.env.EXPO_NO_DOTENV, "1");
  assert.equal(config.android.buildType, "apk");
});

test("Android release has a stable application ID and version code", () => {
  const { android } = JSON.parse(readFileSync(resolve(__dirname, "../app.json"), "utf8")).expo;
  assert.equal(android.package, "com.pspace.logbook");
  assert.ok(Number.isInteger(android.versionCode) && android.versionCode > 0);
});
