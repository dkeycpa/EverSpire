import { readFile, writeFile } from "node:fs/promises";
import { injectGrokPwaHead, renderWebManifest } from "./grok-pwa-shared.mjs";

const playtest = process.env.VITE_EVER_SPIRE_ASCENSION_PLAYTEST === "true";
const base = playtest ? "/EverSpire/playtest/" : "/EverSpire/";
const name = playtest ? "EverSpire Ascension Playtest" : "EverSpire";
const output = new URL(playtest ? "../dist/pages-playtest/client/" : "../dist/pages/client/", import.meta.url);
const index = new URL("index.html", output);
const html = await readFile(index, "utf8");
const head = injectGrokPwaHead(html.replaceAll(`href="${base}__grok/`, 'href="/__grok/'), {
  appName: name,
});
await writeFile(
  index,
  head.replaceAll('href="/__grok/', `href="${base}__grok/`),
);

const manifest = JSON.parse(renderWebManifest());
manifest.name = name;
manifest.short_name = playtest ? "EverSpire Playtest" : "EverSpire";
manifest.id = base;
manifest.start_url = base;
manifest.scope = base;
manifest.icons[0].src = `${base}__grok/icon-180.png`;
await writeFile(new URL("__grok/manifest.webmanifest", output), JSON.stringify(manifest, null, 2));
await writeFile(new URL(".nojekyll", output), "");
