import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  images: { formats: ["image/avif", "image/webp"] },
  // Common "admin" addresses lead to the seller hub (temporary redirects, so they can change later).
  async redirects() {
    return [
      { source: "/admin", destination: "/seller", permanent: false },
      { source: "/admin/:path*", destination: "/seller", permanent: false },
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
