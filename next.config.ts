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
    // Screens already loaded stay in the browser's memory for a few minutes, so going
    // back and forth is instant. Saving anything clears this, so numbers are never stale.
    staleTimes: { dynamic: 60, static: 300 },
  },
};

export default nextConfig;
