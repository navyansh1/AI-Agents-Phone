const { withAppBuildGradle } = require('expo/config-plugins');
module.exports = config => withAppBuildGradle(config, config => {
  // Development prototype only: run-as can read the local bridge bootstrap token.
  // React Native still bundles JS because release is not a debuggableVariants entry.
  config.modResults.contents = config.modResults.contents.replace(/release\s*\{\s*\/\//, 'release {\n            debuggable true\n            //');
  return config;
});
