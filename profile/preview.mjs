import http from "node:http";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const CARDS_DIR = path.join(__dirname, "cards");
const README_PATH = path.join(ROOT_DIR, "README.md");
const PORT = Number(process.env.PORT || 4321);

/**
 * Convert README.md <picture> tags into fixed light or dark <img> tags
 * so both modes can be inspected side-by-side or stacked at GitHub README width.
 */
function renderReadmeForTheme(readmeHtml, theme) {
  return readmeHtml
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(
      /<picture>\s*<source[^>]*>\s*<source[^>]*>\s*<img([^>]*)src="([^"]+)"([^>]*)>\s*<\/picture>/g,
      (_, beforeSrc, _src, afterSrc) => {
        // Extract light srcset or replace -light.svg with -{theme}.svg
        const fixedSrc = _src.replace(/-(light|dark)\.svg$/, `-${theme}.svg`);
        return `<img${beforeSrc}src="/${fixedSrc}"${afterSrc}>`;
      }
    );
}

function buildPreviewHtml(readmeHtml) {
  const lightBody = renderReadmeForTheme(readmeHtml, "light");
  const darkBody = renderReadmeForTheme(readmeHtml, "dark");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>GitHub Profile README Preview</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      background: #1a1617;
      color: #f4ece8;
      padding: 24px 16px 64px;
    }
    .toolbar {
      max-width: 960px;
      margin: 0 auto 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .toolbar h1 { font-size: 16px; margin: 0; font-weight: 600; }
    .tabs { display: flex; gap: 8px; }
    .tabs button {
      border: 1px solid #3c2a2c;
      background: #271b1c;
      color: #f4ece8;
      padding: 7px 14px;
      border-radius: 6px;
      cursor: pointer;
      font-size: 13px;
    }
    .tabs button.active {
      background: #e1141a;
      border-color: #e1141a;
      color: #fff;
    }
    .section-label {
      max-width: 896px;
      margin: 28px auto 10px;
      font-size: 12px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #a98f8b;
    }
    .gh-column {
      max-width: 896px;
      margin: 0 auto;
      padding: 32px;
      border-radius: 8px;
    }
    .gh-light {
      background: #ffffff;
      border: 1px solid #d0d7de;
    }
    .gh-dark {
      background: #0d1117;
      border: 1px solid #30363d;
    }
    .gh-column p {
      margin: 0 0 10px;
      line-height: 0;
    }
    .gh-column a {
      text-decoration: none;
    }
    .gh-column img {
      display: inline-block;
      vertical-align: top;
      max-width: 100%;
      height: auto;
    }
    .hidden { display: none; }
  </style>
</head>
<body>
  <div class="toolbar">
    <h1>GitHub Profile README Preview (896px GitHub column)</h1>
    <div class="tabs">
      <button id="btn-both" class="active" onclick="setMode('both')">Light &amp; Dark</button>
      <button id="btn-light" onclick="setMode('light')">Light Only</button>
      <button id="btn-dark" onclick="setMode('dark')">Dark Only</button>
    </div>
  </div>

  <div id="wrap-light">
    <div class="section-label">Light Mode (prefers-color-scheme: light)</div>
    <div class="gh-column gh-light">${lightBody}</div>
  </div>

  <div id="wrap-dark">
    <div class="section-label">Dark Mode (prefers-color-scheme: dark)</div>
    <div class="gh-column gh-dark">${darkBody}</div>
  </div>

  <script>
    function setMode(mode) {
      document.getElementById('wrap-light').classList.toggle('hidden', mode === 'dark');
      document.getElementById('wrap-dark').classList.toggle('hidden', mode === 'light');
      document.getElementById('btn-both').classList.toggle('active', mode === 'both');
      document.getElementById('btn-light').classList.toggle('active', mode === 'light');
      document.getElementById('btn-dark').classList.toggle('active', mode === 'dark');
    }
  </script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = (req.url || "/").split("?")[0];
    if (urlPath === "/" || urlPath === "/index.html") {
      const readme = await readFile(README_PATH, "utf8");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(buildPreviewHtml(readme));
      return;
    }

    if (urlPath.startsWith("/profile/cards/") && urlPath.endsWith(".svg")) {
      const fileName = path.basename(urlPath);
      const svg = await readFile(path.join(CARDS_DIR, fileName), "utf8");
      res.writeHead(200, {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(svg);
      return;
    }

    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  } catch (err) {
    res.writeHead(500, { "Content-Type": "text/plain" });
    res.end(String(err));
  }
});

server.listen(PORT, "127.0.0.1", async () => {
  const files = await readdir(CARDS_DIR).catch(() => []);
  console.log(`Preview server running at http://127.0.0.1:${PORT}/ (${files.length} cards)`);
});
