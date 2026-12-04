import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The end-to-end test runs a second dev server with its own build folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  devIndicators: false,
  images: { formats: ["image/avif", "image/webp"] },
  // Database drivers run on the server only and must not be bundled (PGlite ships WASM + data files).
  serverExternalPackages: ["@electric-sql/pglite", "pg", "sharp"],
  // Server functions never read these at run time (videos and images are served as static files); keeps them under
  // the host's function size limit.
  outputFileTracingExcludes: { "/**": ["public/**", "docs/**", ".data/**", "tests/**", "scripts/**", ".next-*/**"] },
  // Product photos (up to 15 MB each, several per upload) and verification documents go through server actions.
  // The proxy buffers request bodies; its limit must match, or larger uploads would be cut short.
  experimental: { serverActions: { bodySizeLimit: "60mb" }, proxyClientMaxBodySize: "60mb" },
  // Common account addresses lead to the real pages (temporary redirects, so they can change later).
  async redirects() {
    return [
      { source: "/dashboard", destination: "/seller", permanent: false },
      { source: "/dashboard/:path*", destination: "/seller", permanent: false },
      { source: "/account", destination: "/seller", permanent: false },
      { source: "/login", destination: "/signin", permanent: false },
      { source: "/sign-in", destination: "/signin", permanent: false },
      { source: "/register", destination: "/create-shop", permanent: false },
      { source: "/signup", destination: "/create-shop", permanent: false },
      { source: "/become-a-supplier", destination: "/supplier-signup", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/videos/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/posters/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
