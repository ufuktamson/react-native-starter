// Sets the user-visible Android app name. Expo uses `name` (the native project
// name, ASCII PascalCase) for Android's `app_name`; this plugin replaces it with
// the identity's display name, which may contain spaces and non-ASCII letters.
// iOS uses CFBundleDisplayName from app.config.ts.
const { AndroidConfig, withStringsXml } = require('expo/config-plugins');

module.exports = function withDisplayName(config, { displayName }) {
  return withStringsXml(config, (cfg) => {
    cfg.modResults = AndroidConfig.Strings.setStringItem(
      [AndroidConfig.Resources.buildResourceItem({ name: 'app_name', value: displayName })],
      cfg.modResults,
    );
    return cfg;
  });
};
