import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import subsetFont from "subset-font";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONT_DIR = path.resolve(
  __dirname,
  "../../node_modules/@fontsource/jetbrains-mono/files"
);

const fontBuffers = new Map();
const subsetCache = new Map();

async function getFontBuffer(weight) {
  if (!fontBuffers.has(weight)) {
    const file = path.join(FONT_DIR, `jetbrains-mono-latin-${weight}-normal.woff2`);
    fontBuffers.set(weight, await readFile(file));
  }
  return fontBuffers.get(weight);
}

/**
 * Subset JetBrains Mono to only the characters present in `text` and return
 * base64 @font-face CSS rules for the requested weights.
 */
export async function buildEmbeddedFontCss(text, weights = [400, 700]) {
  const uniqueChars = Array.from(new Set([...text, " "])).sort().join("");
  const rules = [];

  for (const weight of weights) {
    const cacheKey = `${weight}:${uniqueChars}`;
    let base64 = subsetCache.get(cacheKey);
    if (!base64) {
      const raw = await getFontBuffer(weight);
      const subset = await subsetFont(raw, uniqueChars, { targetFormat: "woff2" });
      base64 = Buffer.from(subset).toString("base64");
      subsetCache.set(cacheKey, base64);
    }
    rules.push(
      `@font-face{font-family:'JetBrains Mono';font-style:normal;font-weight:${weight};src:url(data:font/woff2;base64,${base64}) format('woff2');}`
    );
  }

  return rules.join("");
}
