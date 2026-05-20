// Learn more: https://docs.expo.dev/guides/customizing-metro/
const { getDefaultConfig } = require('expo/metro-config');
const nodeLibs = require('node-libs-react-native');

const config = getDefaultConfig(__dirname);

// Provide React Native-compatible polyfills for Node.js built-ins so that
// packages like socket.io-client can resolve modules like events, stream, etc.
config.resolver.extraNodeModules = {
  ...nodeLibs,
  // server.ts is excluded from the native bundle via the .native.ts platform
  // extension; these stubs prevent bundler failures if any transitive dep
  // imports them directly.
  net: nodeLibs.net ?? require.resolve('./src/shims/empty.js'),
  tls: nodeLibs.tls ?? require.resolve('./src/shims/empty.js'),
  fs: nodeLibs.fs ?? require.resolve('./src/shims/empty.js'),
  child_process: require.resolve('./src/shims/empty.js'),
  cluster: require.resolve('./src/shims/empty.js'),
  dgram: require.resolve('./src/shims/empty.js'),
  dns: require.resolve('./src/shims/empty.js'),
  readline: require.resolve('./src/shims/empty.js'),
};

module.exports = config;
