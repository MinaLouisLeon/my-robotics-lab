import type { NextConfig } from "next";

// The site is a static export (plan W6): Vercel serves the files in out/,
// and the Tauri desktop app (v1.1) wraps the same build. No server-only features.
const nextConfig: NextConfig = {
  output: "export",
  reactCompiler: true,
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
