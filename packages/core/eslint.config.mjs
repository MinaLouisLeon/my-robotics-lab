// The same rules as the web app (React, hooks, React Compiler, TypeScript).
import { defineConfig } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // a library, not a Next app: it has no pages/ folder for this rule to read
  { rules: { "@next/next/no-html-link-for-pages": "off" } },
]);
