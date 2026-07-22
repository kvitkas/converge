/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@converge/core"],
  allowedDevOrigins: ["127.0.0.1"],
  outputFileTracingRoot: new URL("../..", import.meta.url).pathname,
  webpack(config) {
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".ts", ".tsx", ".js"]
    };
    config.resolve.fallback = {
      ...config.resolve.fallback,
      "source-map-support": false
    };
    // Core intentionally resolves local fixture assets relative to import.meta.url at runtime.
    config.module.parser.javascript.url = false;
    return config;
  }
};

export default nextConfig;
