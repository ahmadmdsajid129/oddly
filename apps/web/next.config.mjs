const chatStreamOrigin = new URL(process.env.API_URL || "http://localhost:4000").origin;
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@oddly/shared", "@oddly/ui-tokens", "@oddly/api-client"],
  experimental: {
    serverComponentsExternalPackages: [
      "@resvg/resvg-js",
      "@prisma/client",
      "piscina",
      "ioredis",
      "pg",
    ],
  },
  webpack: (config, { isServer, webpack }) => {
    config.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js"],
      ".mjs": [".mts", ".mjs"],
    };
    config.resolve.alias = {
      ...config.resolve.alias,
      "@resvg/resvg-js": false,
    };
    if (!isServer) {
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^node:/, (resource) => {
          resource.request = resource.request.replace(/^node:/, "");
        })
      );
      config.resolve.alias = {
        ...config.resolve.alias,
        "@resvg/resvg-js": false,
        "@prisma/client": false,
        piscina: false,
        ioredis: false,
        pg: false,
      };
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        os: false,
        crypto: false,
        stream: false,
        net: false,
        tls: false,
        dns: false,
        child_process: false,
        async_hooks: false,
      };
    }
    return config;
  },
  async headers() {
    return [false, true].map((preview) => ({
      source: preview ? "/playground-preview" : "/:path((?!playground-preview$).*)",
      headers: [
        {
          key: "Content-Security-Policy",
          value:
            "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://accounts.google.com/gsi/client https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; img-src 'self' data: blob: https://*.googleusercontent.com; connect-src 'self' https://accounts.google.com/gsi/ https://challenges.cloudflare.com https://app.posthog.com https://*.ingest.sentry.io https://oddly-api.onrender.com " + chatStreamOrigin + "; frame-src https://accounts.google.com/gsi/ https://challenges.cloudflare.com; object-src 'none'; frame-ancestors " +
            (preview ? "https://oddly-ky1a.vercel.app" : "'none'") +
            "; base-uri 'self'; form-action 'self'",
        },
        {
          key: "Strict-Transport-Security",
          value: "max-age=31536000; includeSubDomains; preload",
        },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
        ...(preview ? [] : [{ key: "X-Frame-Options", value: "DENY" }]),
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        {
          key: "Permissions-Policy",
          value: "camera=(), microphone=(), geolocation=()",
        },
      ],
    }));
  },
  async rewrites() {
    const apiUrl = process.env.API_URL || "http://localhost:4000";
    return [
      {
        source: "/v1/health",
        destination: `${apiUrl}/health`,
      },
      {
        source: "/v1/:path*",
        destination: `${apiUrl}/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
