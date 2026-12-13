import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const playtest = process.env.VITE_EVER_SPIRE_ASCENSION_PLAYTEST === "true";
const base = playtest ? "/EverSpire/playtest/" : "/EverSpire/";

export default defineConfig({
  base,
  resolve: { tsconfigPaths: true },
  build: { outDir: playtest ? "dist/pages-playtest" : "dist/pages" },
  plugins: [
    tailwindcss(),
    tanstackStart({
      pages: [{ path: base }],
      prerender: {
        enabled: true,
        crawlLinks: false,
        failOnError: true,
        autoStaticPathsDiscovery: false,
      },
    }),
    viteReact(),
  ],
});
