import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // keep visited tabs in the client cache for 30 s -> switching back is instant
  experimental: {
    staleTimes: { dynamic: 30 },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
