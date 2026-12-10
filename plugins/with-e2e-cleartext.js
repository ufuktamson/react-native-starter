// Release builds block cleartext HTTP (the Android default). End-to-end builds talk to local HTTP
// servers (for example the auth stub), so they opt in explicitly:
//
//   ./gradlew assembleRelease -PAPP_E2E_ALLOW_CLEARTEXT=true   (or the same environment variable)
//
// Without the flag the manifest value is "false", as before. Debug builds already allow
// cleartext through their own manifest (tools:replace).
const { withAndroidManifest, withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// @tamson/e2e-cleartext';
const PLACEHOLDER = `        ${MARKER}
        manifestPlaceholders['usesCleartextTraffic'] =
            ((findProperty('APP_E2E_ALLOW_CLEARTEXT') ?: System.getenv('APP_E2E_ALLOW_CLEARTEXT')) == 'true').toString()
`;

function applyCleartextPlaceholder(contents) {
  if (contents.includes(MARKER)) return contents;
  const defaultConfig = /^(\s*defaultConfig \{\n)/m;
  if (!defaultConfig.test(contents)) {
    throw new Error('with-e2e-cleartext: could not find defaultConfig in android/app/build.gradle');
  }
  return contents.replace(defaultConfig, `$1${PLACEHOLDER}`);
}

module.exports = function withE2eCleartext(config) {
  config = withAndroidManifest(config, (cfg) => {
    const application = cfg.modResults.manifest.application?.[0];
    if (!application)
      throw new Error('with-e2e-cleartext: no <application> in AndroidManifest.xml');
    application.$['android:usesCleartextTraffic'] = '${usesCleartextTraffic}';
    return cfg;
  });
  return withAppBuildGradle(config, (cfg) => {
    cfg.modResults.contents = applyCleartextPlaceholder(cfg.modResults.contents);
    return cfg;
  });
};

module.exports.applyCleartextPlaceholder = applyCleartextPlaceholder;
