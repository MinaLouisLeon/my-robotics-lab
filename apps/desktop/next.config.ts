import type { NextConfig } from "next";

// The desktop app's pages: a static export in out/, which Tauri serves in its window (src-tauri/tauri.conf.json).
// No server: everything the app needs from the computer goes through the Rust core.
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
