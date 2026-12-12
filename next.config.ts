import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client", "prisma"],
  // keep the demo screen clean; compile and runtime errors still surface
  devIndicators: false,
  // Tailwind CSS v4 through its Turbopack loader (the Next.js 16 default setup).
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
      },
    },
  },
};

export default nextConfig;
