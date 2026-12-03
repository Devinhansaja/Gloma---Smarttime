import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The end-to-end test runs a second dev server with its own build folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  devIndicators: false,
  images: { formats: ["image/avif", "image/webp"] },
  // Database drivers run on the server only and must not be bundled (PGlite ships WASM + data files).
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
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
