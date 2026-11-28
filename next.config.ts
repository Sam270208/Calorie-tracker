import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page reads live, personal data from the database, so the app renders
  // dynamically rather than using Cache Components / prerendering.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
