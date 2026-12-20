import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Almost every SocialBird page is personal to the signed-in user, so pages
  // render per request. Cache Components can be adopted later for public pages.
  cacheComponents: false,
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
