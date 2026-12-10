// Only the explicitly enabled, local/CI E2E APK can use cleartext. The store
// release variant keeps the default false even if the test flag is present.
const { withAndroidManifest, withAppBuildGradle } = require('expo/config-plugins');

const MARKER = '// @tamson/e2e-cleartext';
const PLACEHOLDER = `        ${MARKER}
        manifestPlaceholders['usesCleartextTraffic'] = 'false'
`;
const E2E_BUILD_TYPE = `        e2e {
            initWith release
            matchingFallbacks = ['release']
            manifestPlaceholders['usesCleartextTraffic'] = 'true'
        }
`;
const E2E_GUARD = `
androidComponents {
    beforeVariants(selector().withBuildType('e2e')) { variant ->
        variant.enable = System.getenv('EXPO_PUBLIC_APP_ENV') == 'development' &&
            (findProperty('APP_E2E_ALLOW_CLEARTEXT') ?: System.getenv('APP_E2E_ALLOW_CLEARTEXT')) == 'true' &&
            !System.getenv('EAS_BUILD') && !System.getenv('EAS_BUILD_PROFILE')
    }
}

gradle.taskGraph.whenReady { graph ->
    // APK assembly also uses bundleE2e* and signE2e* helpers. Match artifact tasks exactly.
    def blockedE2eTasks = [
        'bundleE2e', 'packageE2eBundle', 'signE2eBundle',
        'publishE2e', 'publishE2eApk', 'publishE2eBundle',
    ]
    if (graph.allTasks.any { task ->
        task.project == project && task.name in blockedE2eTasks
    }) {
        throw new GradleException('The cleartext E2E variant supports local APKs only.')
    }
}
`;

function applyCleartextPlaceholder(contents) {
  if (contents.includes(MARKER)) return contents;
  const defaultConfig = /^(\s*defaultConfig \{\n)/m;
  const endOfBuildTypes = /(^ {4}\})(\n {4}packagingOptions \{)/m;
  const endOfAndroid = /(^\})(\n\ndependencies \{)/m;
  for (const [section, pattern] of [
    ['defaultConfig', defaultConfig],
    ['end of buildTypes', endOfBuildTypes],
    ['end of android', endOfAndroid],
  ]) {
    if (!pattern.test(contents)) {
      throw new Error(`with-e2e-cleartext: could not find ${section} in android/app/build.gradle`);
    }
  }
  return contents
    .replace(defaultConfig, `$1${PLACEHOLDER}`)
    .replace(endOfBuildTypes, `${E2E_BUILD_TYPE}$1$2`)
    .replace(endOfAndroid, `$1\n${E2E_GUARD.trimEnd()}$2`);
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
