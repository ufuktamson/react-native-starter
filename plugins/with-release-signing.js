// Replaces the template's "release builds use the debug keystore" configuration.
// Release signing values come from Gradle properties (-P or ~/.gradle/gradle.properties)
// or environment variables with the same names. Release tasks fail when any value is
// missing, when the keystore file does not exist, or when the debug keystore or the
// debug key alias would be used. Debug builds are unaffected.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// @tamson/release-signing';

const SETUP = `${MARKER}
def releaseSigningValue = { String name -> (findProperty(name) ?: System.getenv(name))?.toString() }
def releaseSigning = [
    APP_RELEASE_STORE_FILE: releaseSigningValue('APP_RELEASE_STORE_FILE'),
    APP_RELEASE_STORE_PASSWORD: releaseSigningValue('APP_RELEASE_STORE_PASSWORD'),
    APP_RELEASE_KEY_ALIAS: releaseSigningValue('APP_RELEASE_KEY_ALIAS'),
    APP_RELEASE_KEY_PASSWORD: releaseSigningValue('APP_RELEASE_KEY_PASSWORD'),
]
def releaseSigningComplete = releaseSigning.every { it.value }

gradle.taskGraph.whenReady { graph ->
    def releaseRequested = graph.allTasks.any { task ->
        task.project == project && (task.name ==~ /(assemble|bundle|package|install)(Release|E2e).*/ || task.name == 'signReleaseBundle')
    }
    if (!releaseRequested) return
    def missing = releaseSigning.findAll { !it.value }.collect { it.key }
    if (!missing.isEmpty()) {
        throw new GradleException("Release signing is not configured. Missing: \${missing.join(', ')}. " +
            "Set them as Gradle properties or environment variables (see docs/release-signing.md).")
    }
    def storeFile = file(releaseSigning.APP_RELEASE_STORE_FILE).canonicalFile
    if (!storeFile.exists()) {
        throw new GradleException("Release keystore not found: \${storeFile}")
    }
    if (storeFile == file('debug.keystore').canonicalFile || storeFile.name == 'debug.keystore' ||
            releaseSigning.APP_RELEASE_KEY_ALIAS == 'androiddebugkey') {
        throw new GradleException('Refusing to sign a release build with the debug keystore or debug key alias.')
    }
}

`;

const RELEASE_SIGNING_CONFIG = `
        release {
            if (releaseSigningComplete) {
                storeFile file(releaseSigning.APP_RELEASE_STORE_FILE)
                storePassword releaseSigning.APP_RELEASE_STORE_PASSWORD
                keyAlias releaseSigning.APP_RELEASE_KEY_ALIAS
                keyPassword releaseSigning.APP_RELEASE_KEY_PASSWORD
            }
        }`;

function applyReleaseSigning(contents) {
  if (contents.includes(MARKER)) return contents;

  const androidBlock = /^android \{/m;
  const debugSigning = /(signingConfigs \{\s*\n\s*debug \{[^}]*\})/;
  const releaseUsesDebug =
    /(buildTypes \{[\s\S]*?release \{[\s\S]*?)signingConfig signingConfigs\.debug/;

  for (const [name, pattern] of [
    ['android block', androidBlock],
    ['debug signing config', debugSigning],
    ['release build type', releaseUsesDebug],
  ]) {
    if (!pattern.test(contents)) {
      throw new Error(
        `with-release-signing: could not find the ${name} in android/app/build.gradle`,
      );
    }
  }

  return contents
    .replace(androidBlock, `${SETUP}android {`)
    .replace(debugSigning, `$1${RELEASE_SIGNING_CONFIG}`)
    .replace(releaseUsesDebug, '$1signingConfig signingConfigs.release');
}

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    cfg.modResults.contents = applyReleaseSigning(cfg.modResults.contents);
    return cfg;
  });
};

module.exports.applyReleaseSigning = applyReleaseSigning;
