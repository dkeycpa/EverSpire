import { readFile, writeFile } from "node:fs/promises";
import { injectGrokPwaHead, renderWebManifest } from "./grok-pwa-shared.mjs";

const base = "/EverSpire/";
const output = new URL("../dist/pages/client/", import.meta.url);
const index = new URL("index.html", output);
const html = await readFile(index, "utf8");
const head = injectGrokPwaHead(html.replaceAll(`href="${base}__grok/`, 'href="/__grok/'), {
  appName: "EverSpire",
});
await writeFile(
  index,
  head.replaceAll('href="/__grok/', `href="${base}__grok/`),
);

const manifest = JSON.parse(renderWebManifest());
manifest.name = "EverSpire";
manifest.short_name = "EverSpire";
manifest.id = base;
manifest.start_url = base;
manifest.scope = base;
manifest.icons[0].src = `${base}__grok/icon-180.png`;
await writeFile(new URL("__grok/manifest.webmanifest", output), JSON.stringify(manifest, null, 2));
await writeFile(new URL(".nojekyll", output), "");
