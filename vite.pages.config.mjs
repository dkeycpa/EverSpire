import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  base: "/EverSpire/",
  resolve: { tsconfigPaths: true },
  build: { outDir: "dist/pages" },
  plugins: [
    tailwindcss(),
    tanstackStart({
      pages: [{ path: "/EverSpire/" }],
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
