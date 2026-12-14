import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

import { offlineWorker } from "./scripts/pwa.ts";

const version = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "dev";

const CORE_FONTS = [
  /^assets\/space-grotesk-core-[\w-]+\.woff2$/u,
  /^assets\/spline-sans-mono-core-[\w-]+\.woff2$/u,
];

function preloadCoreFonts(): Plugin {
  return {
    name: "rollin-preload-core-fonts",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(_html, { bundle }) {
        const files = Object.values(bundle ?? {}).map((file) => file.fileName);
        return CORE_FONTS.map((pattern) => {
          const font = files.find((file) => pattern.test(file));
          if (font === undefined) {
            throw new Error(`preloadCoreFonts: no font matching ${pattern} in the build`);
          }
          return {
            tag: "link",
            attrs: {
              rel: "preload",
              href: `/${font}`,
              as: "font",
              type: "font/woff2",
              crossorigin: "",
            },
            injectTo: "head" as const,
          };
        });
      },
    },
  };
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: { sourcemap: true },
  plugins: [react(), tailwindcss(), offlineWorker(), preloadCoreFonts()],
});
