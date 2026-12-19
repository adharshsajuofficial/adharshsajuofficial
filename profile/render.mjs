import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { THEMES } from "./lib/palette.mjs";
import { buildEmbeddedFontCss } from "./lib/fonts.mjs";
import { renderIcon } from "./lib/icons.mjs";
import { samplePortraitGrid } from "./lib/portrait.mjs";
import { getPixelWordSet } from "./lib/pixel-font.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const CONFIG_PATH = path.join(__dirname, "config.json");
const DATA_PATH = path.join(__dirname, "data", "github.json");
const CARDS_DIR = path.join(__dirname, "cards");
const README_PATH = path.join(ROOT_DIR, "README.md");

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function slugify(str) {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function shortHash(text) {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex = ((h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0"));
  return hex.slice(0, 7);
}

function wrapText(text, maxChars) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += " " + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildSampleGitHubData(username) {
  const rand = seededRand(20250419);
  const weeks = [];
  const end = new Date("2026-12-19T00:00:00Z");
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 52 * 7);
  // Align to Sunday
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());

  let totalContributions = 0;
  const cur = new Date(start);
  for (let w = 0; w < 53; w++) {
    const contributionDays = [];
    for (let d = 0; d < 7; d++) {
      const dateStr = cur.toISOString().slice(0, 10);
      let count = 0;
      if (cur <= end) {
        // Create realistic clusters + a clear 14-day streak
        const inStreak = w >= 34 && w <= 35;
        const r = rand();
        if (inStreak) {
          count = 3 + Math.floor(rand() * 8);
        } else if (r > 0.42) {
          count = 1 + Math.floor(Math.pow(rand(), 2) * 10);
        }
      }
      totalContributions += count;
      contributionDays.push({
        date: dateStr,
        contributionCount: count,
      });
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
    weeks.push({ contributionDays });
  }

  return {
    isSample: true,
    username,
    stats: {
      commits: 412,
      prs: 28,
      issues: 19,
      stars: 47,
      repos: 18,
      followers: 24,
    },
    languages: [
      { name: "Python", size: 480000, percentage: 48.0 },
      { name: "TypeScript", size: 260000, percentage: 26.0 },
      { name: "JavaScript", size: 150000, percentage: 15.0 },
      { name: "CSS", size: 60000, percentage: 6.0 },
      { name: "HTML", size: 50000, percentage: 5.0 },
    ],
    calendar: {
      totalContributions,
      weeks,
    },
  };
}

function computeStreaks(weeks) {
  const days = [];
  for (const w of weeks) {
    for (const d of w.contributionDays || []) {
      days.push(d);
    }
  }
  days.sort((a, b) => a.date.localeCompare(b.date));

  let longest = { length: 0, startDate: null, endDate: null };
  let run = { length: 0, startDate: null, endDate: null };

  for (const d of days) {
    if (d.contributionCount > 0) {
      if (run.length === 0) run.startDate = d.date;
      run.length += 1;
      run.endDate = d.date;
      if (run.length > longest.length) {
        longest = { ...run };
      }
    } else {
      run = { length: 0, startDate: null, endDate: null };
    }
  }

  // Current streak from the latest day with >0 (allowing today to be 0 if yesterday > 0)
  let current = { length: 0, startDate: null, endDate: null };
  let idx = days.length - 1;
  if (idx >= 0 && days[idx].contributionCount === 0) {
    idx -= 1;
  }
  while (idx >= 0 && days[idx].contributionCount > 0) {
    current.length += 1;
    current.startDate = days[idx].date;
    if (!current.endDate) current.endDate = days[idx].date;
    idx -= 1;
  }

  const firstDate = days[0]?.date || "";
  const lastDate = days[days.length - 1]?.date || "";
  return { longest, current, firstDate, lastDate };
}

function fmtShortDate(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00Z");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

function baseSvgShell({ width, height, theme, fontCss, styles, body, title }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <style>
    ${fontCss}
    svg { font-family: 'JetBrains Mono', monospace; }
    ${styles}
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation: none !important;
        transition: none !important;
      }
    }
  </style>
  <rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" rx="12" fill="${theme.card}" stroke="${theme.border}" stroke-width="1"/>
  ${body}
</svg>
`;
}

function sampleBadge(theme, x, y) {
  return `<g transform="translate(${x},${y})">
    <rect x="0" y="0" width="96" height="22" rx="4" fill="${theme.badgeBg}" stroke="${theme.border}" stroke-width="1"/>
    <text x="48" y="14.5" text-anchor="middle" font-size="10.5" font-weight="400" fill="${theme.secondary}">Sample data</text>
  </g>`;
}

// 1. HEADER CARD (1280 x 420)
async function renderHeaderCard(config, portraitGrid, theme) {
  const width = 1280;
  const height = 420;
  const roleLines = wrapText(config.role, 56);
  const allText = `${config.name} ${config.role} ${config.location} @${config.username}`;
  const fontCss = await buildEmbeddedFontCss(allText, [400, 700]);

  // Left: 40x40 face grid
  const faceX = 36;
  const faceY = 31;
  const cell = 7;
  const gap = 2;
  const pitch = cell + gap;
  const faceRects = [];

  for (let r = 0; r < portraitGrid.length; r++) {
    for (let c = 0; c < portraitGrid[r].length; c++) {
      const px = portraitGrid[r][c];
      const x = faceX + c * pitch;
      const y = faceY + r * pitch;
      const delay = (((r + c) / 78) * 1.1).toFixed(3);
      if (px.empty) {
        faceRects.push(
          `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.5" fill="${theme.squares[0]}" opacity="0.4"/>`
        );
      } else {
        const shadeIdx = theme.name === "light" ? 6 - px.level : px.level;
        const fill = theme.faceShades[shadeIdx];
        faceRects.push(
          `<rect class="fp" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="1.5" fill="${fill}" style="animation-delay:${delay}s"/>`
        );
      }
    }
  }

  // Right: 47x11 contribution field with 5x7 pixel font name
  const gridX = 424;
  const gridY = 44;
  const cols = 47;
  const rows = 11;
  const gCell = 14;
  const gGap = 3;
  const gPitch = gCell + gGap;
  const { lit, widthCols } = getPixelWordSet(config.name, 2, Math.max(0, Math.floor((cols - (config.name.length * 6 - 1)) / 2)));
  const rand = seededRand(1337);
  const bgSquares = [];
  const nameSquares = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = gridX + c * gPitch;
      const y = gridY + r * gPitch;
      const isName = lit.has(`${r},${c}`);
      const bgLevel = Math.floor(rand() * 3);
      const bgFill = theme.squares[bgLevel];
      const bgOp = bgLevel === 0 ? "0.45" : bgLevel === 1 ? "0.4" : "0.28";

      bgSquares.push(
        `<rect x="${x}" y="${y}" width="${gCell}" height="${gCell}" rx="3" fill="${bgFill}" opacity="${bgOp}"/>`
      );

      if (isName) {
        const colNorm = (c / Math.max(1, cols - 1)) * 1.15 + (r / rows) * 0.15;
        nameSquares.push(
          `<rect class="np" x="${x}" y="${y}" width="${gCell}" height="${gCell}" rx="3" fill="${theme.accent}" style="animation-delay:${colNorm.toFixed(3)}s"/>`
        );
      }
    }
  }

  const gridW = cols * gPitch - gGap;
  const gridH = rows * gPitch - gGap;

  // Sweep highlight clipped to the grid area
  const sweep = `
    <defs>
      <clipPath id="name-grid-clip">
        <rect x="${gridX}" y="${gridY}" width="${gridW}" height="${gridH}" rx="4"/>
      </clipPath>
      <linearGradient id="sweep-grad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="${theme.sweep}" stop-opacity="0"/>
        <stop offset="50%" stop-color="${theme.sweep}" stop-opacity="1"/>
        <stop offset="100%" stop-color="${theme.sweep}" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <g clip-path="url(#name-grid-clip)">
      <rect class="sweep" x="${gridX - 180}" y="${gridY}" width="160" height="${gridH}" fill="url(#sweep-grad)" transform="skewX(-18)"/>
    </g>
  `;

  const roleSvg = roleLines
    .map(
      (line, i) =>
        `<text x="${gridX}" y="${276 + i * 28}" font-size="18" font-weight="400" fill="${theme.text}">${esc(line)}</text>`
    )
    .join("\n");

  const locY = 276 + roleLines.length * 28 + 20;
  const locSvg = `
    <g transform="translate(${gridX},${locY - 12})">
      <rect x="0" y="0" width="6" height="6" rx="1" fill="${theme.accent}"/>
      <rect x="7" y="0" width="6" height="6" rx="1" fill="${theme.squares[2]}"/>
      <rect x="0" y="7" width="6" height="6" rx="1" fill="${theme.squares[2]}"/>
      <rect x="7" y="7" width="6" height="6" rx="1" fill="${theme.squares[1]}"/>
    </g>
    <text x="${gridX + 24}" y="${locY}" font-size="15" font-weight="400" fill="${theme.secondary}">${esc(config.location)}  ·  @${esc(config.username)}</text>
  `;

  const styles = `
    .fp {
      transform-box: fill-box;
      transform-origin: center;
      animation: popSquare 12s infinite;
    }
    .np {
      transform-box: fill-box;
      transform-origin: center;
      animation: namePop 12s infinite;
    }
    .sweep {
      opacity: 0;
      animation: sweepLight 12s infinite;
    }
    @keyframes popSquare {
      0%, 70% { opacity: 1; transform: scale(1); }
      75%, 79% { opacity: 0.08; transform: scale(0.45); }
      88%, 100% { opacity: 1; transform: scale(1); }
    }
    @keyframes namePop {
      0%, 70% { opacity: 1; transform: scale(1); }
      74%, 79% { opacity: 0; transform: scale(0.35); }
      87%, 100% { opacity: 1; transform: scale(1); }
    }
    @keyframes sweepLight {
      0%, 88% { opacity: 0; transform: translateX(0) skewX(-18deg); }
      91% { opacity: 0.9; }
      97% { opacity: 0.9; transform: translateX(1020px) skewX(-18deg); }
      98%, 100% { opacity: 0; transform: translateX(1020px) skewX(-18deg); }
    }
  `;

  const body = `
    <g>${faceRects.join("")}</g>
    <g>${bgSquares.join("")}</g>
    <g>${nameSquares.join("")}</g>
    ${sweep}
    ${roleSvg}
    ${locSvg}
  `;

  return baseSvgShell({
    width,
    height,
    theme,
    fontCss,
    styles,
    body,
    title: `${config.name} - ${config.role}`,
  });
}

// 2. ABOUT CARD (1280 x dynamic)
async function renderAboutCard(config, theme) {
  const width = 1280;
  const commits = config.about || [];
  const wrappedCommits = commits.map((c, idx) => ({
    ...c,
    idx,
    hash: shortHash(c.message),
    isHead: idx === 0,
    lines: wrapText(c.message, 92),
  }));

  const topPad = 78;
  const rowGap = 22;
  let yCursor = topPad;
  const positioned = wrappedCommits.map((c) => {
    const startY = yCursor;
    const blockH = 26 + c.lines.length * 22;
    yCursor += blockH + rowGap;
    return { ...c, startY, blockH };
  });
  const height = yCursor + 18;

  const allText = [
    "ABOUT // git log --graph --oneline",
    "(HEAD -> main)",
    ...wrappedCommits.flatMap((c) => [c.hash, c.message, c.date || ""]),
  ].join(" ");
  const fontCss = await buildEmbeddedFontCss(allText, [400, 700]);

  const branchX = 48;
  const firstNodeY = positioned[0].startY + 8;
  const lastNodeY = positioned[positioned.length - 1].startY + 8;
  const branchLen = Math.max(10, lastNodeY - firstNodeY);

  const commitSvg = positioned
    .map((c, i) => {
      const delay = (i * 0.28).toFixed(2);
      const nodeY = c.startY;
      const headBadge = c.isHead
        ? `<tspan fill="${theme.accent}" font-weight="700"> (HEAD -&gt; main)</tspan>`
        : "";
      const dateSpan = c.date
        ? `<text x="${width - 36}" y="${nodeY + 13}" text-anchor="end" font-size="13" fill="${theme.secondary}">${esc(c.date)}</text>`
        : "";
      const msgLines = c.lines
        .map(
          (line, li) =>
            `<text x="82" y="${nodeY + 38 + li * 22}" font-size="14" fill="${theme.text}">${esc(line)}</text>`
        )
        .join("");

      return `
        <g class="commit-item" style="animation-delay:${delay}s">
          <rect x="${branchX - 7}" y="${nodeY + 1}" width="14" height="14" rx="3" fill="${c.isHead ? theme.accent : theme.squares[2]}" stroke="${theme.card}" stroke-width="2"/>
          <text x="82" y="${nodeY + 13}" font-size="13.5" font-weight="700" fill="${theme.secondary}">${esc(c.hash)}${headBadge}</text>
          ${dateSpan}
          ${msgLines}
        </g>
      `;
    })
    .join("\n");

  const styles = `
    .branch-line {
      stroke-dasharray: ${branchLen};
      stroke-dashoffset: 0;
      animation: drawBranch 12s infinite;
    }
    .commit-item {
      animation: commitPop 12s infinite;
    }
    @keyframes drawBranch {
      0%, 72% { stroke-dashoffset: 0; }
      76%, 79% { stroke-dashoffset: ${branchLen}; }
      91%, 100% { stroke-dashoffset: 0; }
    }
    @keyframes commitPop {
      0%, 72% { opacity: 1; transform: translateY(0); }
      75%, 79% { opacity: 0; transform: translateY(-6px); }
      88%, 100% { opacity: 1; transform: translateY(0); }
    }
  `;

  const body = `
    <g transform="translate(36,28)">
      <rect x="0" y="2" width="12" height="12" rx="2" fill="${theme.accent}"/>
      <text x="22" y="13" font-size="13.5" font-weight="700" fill="${theme.secondary}">ABOUT // git log --graph --oneline</text>
    </g>
    <line class="branch-line" x1="${branchX}" y1="${firstNodeY}" x2="${branchX}" y2="${lastNodeY}" stroke="${theme.squares[2]}" stroke-width="3" stroke-linecap="round"/>
    ${commitSvg}
  `;

  return baseSvgShell({
    width,
    height,
    theme,
    fontCss,
    styles,
    body,
    title: "About - Git Log",
  });
}

// 3. STACK CARD (1280 x 336)
async function renderStackCard(config, theme) {
  const width = 1280;
  const height = 336;
  const tools = config.stack || [];
  const allText = `STACK // ${tools.length} TOOLS ${tools.map((t) => t.name).join(" ")}`;
  const fontCss = await buildEmbeddedFontCss(allText, [400, 700]);

  const cols = 8;
  const tileW = 136;
  const tileH = 110;
  const gapX = 16;
  const gapY = 16;
  const startX = 40;
  const startY = 72;

  const tilesSvg = tools
    .map((tool, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = startX + col * (tileW + gapX);
      const y = startY + row * (tileH + gapY);
      const delay = (i * 0.08).toFixed(2);
      const iconSvg = renderIcon(tool.icon, tool.name, {
        x: x + (tileW - 30) / 2,
        y: y + 22,
        size: 30,
        color: theme.text,
      });

      return `
        <g class="tile" style="animation-delay:${delay}s">
          <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="8" fill="${theme.card}" stroke="${theme.border}" stroke-width="1"/>
          <rect x="${x + 8}" y="${y + 8}" width="6" height="6" rx="1.5" fill="${theme.accent}"/>
          ${iconSvg}
          <text x="${x + tileW / 2}" y="${y + 84}" text-anchor="middle" font-size="12.5" font-weight="400" fill="${theme.text}">${esc(tool.name)}</text>
        </g>
      `;
    })
    .join("\n");

  const styles = `
    .tile {
      transform-box: fill-box;
      transform-origin: center;
      animation: flipTile 11s infinite;
    }
    @keyframes flipTile {
      0%, 70% { opacity: 1; transform: scaleX(1); }
      74%, 78% { opacity: 0; transform: scaleX(0.05); }
      86%, 100% { opacity: 1; transform: scaleX(1); }
    }
  `;

  const body = `
    <g transform="translate(40,28)">
      <rect x="0" y="2" width="12" height="12" rx="2" fill="${theme.accent}"/>
      <text x="22" y="13" font-size="13.5" font-weight="700" fill="${theme.secondary}">STACK // ${tools.length} TOOLS</text>
    </g>
    ${tilesSvg}
  `;

  return baseSvgShell({
    width,
    height,
    theme,
    fontCss,
    styles,
    body,
    title: "Tech Stack",
  });
}

// 4. STATS CARD (630 x 330)
async function renderStatsCard(ghData, theme) {
  const width = 630;
  const height = 330;
  const s = ghData.stats;
  const metrics = [
    { label: "Commits", value: s.commits },
    { label: "PRs", value: s.prs },
    { label: "Issues", value: s.issues },
    { label: "Stars", value: s.stars },
    { label: "Repos", value: s.repos },
  ];

  const allText = `GITHUB STATS Sample data ${metrics.map((m) => `${m.label} ${m.value}`).join(" ")}`;
  const fontCss = await buildEmbeddedFontCss(allText, [400, 700]);

  const maxBlocks = 10;
  const blockW = 48;
  const blockH = 14;
  const blockGap = 4;
  const colPitch = 112;
  const startX = 68;
  const baseY = 276;

  const towersSvg = metrics
    .map((m, colIdx) => {
      const val = Math.max(0, Number(m.value) || 0);
      const blocksCount =
        val === 0 ? 1 : Math.max(2, Math.min(maxBlocks, Math.round(Math.log10(val + 1) * 3.1)));
      const cx = startX + colIdx * colPitch + blockW / 2;
      const x = startX + colIdx * colPitch;

      const blocks = [];
      for (let b = 0; b < blocksCount; b++) {
        const y = baseY - (b + 1) * (blockH + blockGap);
        const shadeIdx = Math.min(4, 1 + Math.floor((b / maxBlocks) * 4));
        const fill = val === 0 ? theme.squares[0] : theme.squares[shadeIdx];
        const delay = (colIdx * 0.1 + b * 0.06).toFixed(2);
        blocks.push(
          `<rect class="blk" x="${x}" y="${y}" width="${blockW}" height="${blockH}" rx="3" fill="${fill}" style="animation-delay:${delay}s"/>`
        );
      }

      const topY = baseY - blocksCount * (blockH + blockGap) - 10;
      const labelDelay = (colIdx * 0.1 + blocksCount * 0.06).toFixed(2);

      return `
        <g>
          ${blocks.join("")}
          <text class="blk" x="${cx}" y="${topY}" text-anchor="middle" font-size="16" font-weight="700" fill="${theme.text}" style="animation-delay:${labelDelay}s">${val}</text>
          <text x="${cx}" y="${baseY + 22}" text-anchor="middle" font-size="12.5" fill="${theme.secondary}">${esc(m.label)}</text>
        </g>
      `;
    })
    .join("\n");

  const styles = `
    .blk {
      animation: dropBlock 11s infinite;
    }
    @keyframes dropBlock {
      0%, 70% { opacity: 1; transform: translateY(0); }
      74%, 78% { opacity: 0; transform: translateY(-20px); }
      87%, 100% { opacity: 1; transform: translateY(0); }
    }
  `;

  const body = `
    <g transform="translate(32,26)">
      <rect x="0" y="2" width="12" height="12" rx="2" fill="${theme.accent}"/>
      <text x="22" y="13" font-size="13.5" font-weight="700" fill="${theme.secondary}">GITHUB STATS</text>
    </g>
    ${ghData.isSample ? sampleBadge(theme, width - 124, 22) : ""}
    ${towersSvg}
  `;

  return baseSvgShell({
    width,
    height,
    theme,
    fontCss,
    styles,
    body,
    title: "GitHub Stats",
  });
}

// 5. LANGUAGES CARD (630 x 330)
async function renderLanguagesCard(ghData, theme) {
  const width = 630;
  const height = 330;

  // Group into top 4 + Other, sum to exact 100 squares via largest remainder
  const rawLangs = (ghData.languages || []).slice();
  const top = rawLangs.slice(0, 4);
  const restPct = rawLangs.slice(4).reduce((sum, l) => sum + l.percentage, 0);
  if (restPct > 0.05) {
    top.push({ name: "Other", percentage: restPct });
  }
  const totalPct = top.reduce((sum, l) => sum + l.percentage, 0) || 100;
  const exact = top.map((l) => (l.percentage / totalPct) * 100);
  const counts = exact.map((v) => Math.floor(v));
  let remainder = 100 - counts.reduce((a, b) => a + b, 0);
  const order = exact
    .map((v, i) => ({ i, frac: v - counts[i] }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < remainder; k++) {
    counts[order[k % order.length].i] += 1;
  }

  const paletteOrder = [
    theme.squares[4],
    theme.squares[3],
    theme.squares[2],
    theme.squares[1],
    theme.squares[0],
  ];

  const entries = top.map((l, i) => ({
    name: l.name,
    pct: ((l.percentage / totalPct) * 100).toFixed(1),
    squares: counts[i],
    color: paletteOrder[i % paletteOrder.length],
  }));

  const cellColors = [];
  for (const e of entries) {
    for (let k = 0; k < e.squares; k++) {
      cellColors.push(e.color);
    }
  }
  while (cellColors.length < 100) cellColors.push(theme.squares[0]);

  const allText = `LANGUAGES Sample data ${entries.map((e) => `${e.name} ${e.pct}%`).join(" ")}`;
  const fontCss = await buildEmbeddedFontCss(allText, [400, 700]);

  const gridX = 36;
  const gridY = 78;
  const cell = 18;
  const gap = 3;
  const pitch = cell + gap;
  const gridRects = [];

  for (let idx = 0; idx < 100; idx++) {
    const r = Math.floor(idx / 10);
    const c = idx % 10;
    const x = gridX + c * pitch;
    const y = gridY + r * pitch;
    const delay = (idx * 0.013).toFixed(3);
    gridRects.push(
      `<rect class="lsq" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="${cellColors[idx]}" style="animation-delay:${delay}s"/>`
    );
  }

  const legendX = 282;
  const legendY = 98;
  const legendSvg = entries
    .map((e, i) => {
      const y = legendY + i * 38;
      return `
        <g transform="translate(${legendX},${y})">
          <rect x="0" y="0" width="14" height="14" rx="3" fill="${e.color}"/>
          <text x="24" y="12" font-size="14" font-weight="400" fill="${theme.text}">${esc(e.name)}</text>
          <text x="312" y="12" text-anchor="end" font-size="14" font-weight="700" fill="${theme.secondary}">${e.pct}%</text>
        </g>
      `;
    })
    .join("\n");

  const styles = `
    .lsq {
      transform-box: fill-box;
      transform-origin: center;
      animation: langPop 12s infinite;
    }
    @keyframes langPop {
      0%, 70% { opacity: 1; transform: scale(1); }
      74%, 78% { opacity: 0.1; transform: scale(0.35); }
      88%, 100% { opacity: 1; transform: scale(1); }
    }
  `;

  const body = `
    <g transform="translate(32,26)">
      <rect x="0" y="2" width="12" height="12" rx="2" fill="${theme.accent}"/>
      <text x="22" y="13" font-size="13.5" font-weight="700" fill="${theme.secondary}">LANGUAGES</text>
    </g>
    ${ghData.isSample ? sampleBadge(theme, width - 124, 22) : ""}
    <g>${gridRects.join("")}</g>
    ${legendSvg}
  `;

  return baseSvgShell({
    width,
    height,
    theme,
    fontCss,
    styles,
    body,
    title: "Top Languages",
  });
}

// 6. STREAK CARD (1280 x 300)
async function renderStreakCard(ghData, theme) {
  const width = 1280;
  const height = 300;
  const weeks = ghData.calendar.weeks || [];
  const total = ghData.calendar.totalContributions || 0;
  const { longest, current, firstDate, lastDate } = computeStreaks(weeks);

  const totalRange = firstDate && lastDate ? `${fmtShortDate(firstDate)} – ${fmtShortDate(lastDate)}` : "";
  const curRange = current.startDate ? `${fmtShortDate(current.startDate)} – ${fmtShortDate(current.endDate)}` : "No active streak";
  const longRange = longest.startDate ? `${fmtShortDate(longest.startDate)} – ${fmtShortDate(longest.endDate)}` : "No streak";

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const allText = [
    "CONTRIBUTION STREAK Sample data",
    "Total Contributions Current Streak Longest Streak",
    `${total} ${current.length} days ${longest.length} days`,
    totalRange,
    curRange,
    longRange,
    months.join(" "),
  ].join(" ");
  const fontCss = await buildEmbeddedFontCss(allText, [400, 700]);

  const gridX = 36;
  const gridY = 92;
  const cell = 13.5;
  const gap = 3;
  const pitch = cell + gap;

  // Find max count for 4-level quantization
  let maxCount = 1;
  for (const w of weeks) {
    for (const d of w.contributionDays || []) {
      if (d.contributionCount > maxCount) maxCount = d.contributionCount;
    }
  }

  const monthLabels = [];
  let prevMonth = -1;
  const squares = [];
  const streakSquares = [];
  let streakDayIdx = 0;

  for (let w = 0; w < weeks.length; w++) {
    const days = weeks[w].contributionDays || [];
    if (days[0]?.date) {
      const m = new Date(days[0].date + "T00:00:00Z").getUTCMonth();
      if (m !== prevMonth) {
        prevMonth = m;
        monthLabels.push(
          `<text x="${gridX + w * pitch}" y="${gridY - 12}" font-size="11.5" fill="${theme.secondary}">${months[m]}</text>`
        );
      }
    }

    for (let d = 0; d < days.length; d++) {
      const day = days[d];
      const x = gridX + w * pitch;
      const y = gridY + d * pitch;
      const c = day.contributionCount || 0;
      const level = c === 0 ? 0 : Math.min(4, Math.ceil((c / maxCount) * 4));
      const fill = theme.squares[level];
      const inLongest =
        longest.startDate &&
        longest.endDate &&
        day.date >= longest.startDate &&
        day.date <= longest.endDate;

      if (inLongest) {
        const sDelay = (streakDayIdx * 0.06).toFixed(2);
        streakDayIdx += 1;
        squares.push(
          `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${theme.squares[1]}"/>`
        );
        streakSquares.push(
          `<rect class="ssq" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${theme.accent}" style="animation-delay:${sDelay}s"/>`
        );
      } else {
        const delay = ((w / Math.max(1, weeks.length)) * 0.7).toFixed(2);
        squares.push(
          `<rect class="ysq" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="2.5" fill="${fill}" style="animation-delay:${delay}s"/>`
        );
      }
    }
  }

  // Right stats column
  const panelX = 954;
  const statsPanel = `
    <g transform="translate(${panelX},78)">
      <rect x="0" y="0" width="290" height="58" rx="8" fill="${theme.card}" stroke="${theme.border}" stroke-width="1"/>
      <text x="16" y="24" font-size="12" fill="${theme.secondary}">Total Contributions</text>
      <text x="274" y="25" text-anchor="end" font-size="18" font-weight="700" fill="${theme.text}">${total}</text>
      <text x="16" y="45" font-size="11" fill="${theme.secondary}">${esc(totalRange)}</text>

      <rect x="0" y="70" width="290" height="58" rx="8" fill="${theme.card}" stroke="${theme.border}" stroke-width="1"/>
      <text x="16" y="94" font-size="12" fill="${theme.secondary}">Current Streak</text>
      <text x="274" y="95" text-anchor="end" font-size="18" font-weight="700" fill="${theme.text}">${current.length} days</text>
      <text x="16" y="115" font-size="11" fill="${theme.secondary}">${esc(curRange)}</text>

      <rect x="0" y="140" width="290" height="58" rx="8" fill="${theme.card}" stroke="${theme.accent}" stroke-width="1.2"/>
      <text x="16" y="164" font-size="12" fill="${theme.accent}" font-weight="700">Longest Streak</text>
      <text x="274" y="165" text-anchor="end" font-size="18" font-weight="700" fill="${theme.accent}">${longest.length} days</text>
      <text x="16" y="185" font-size="11" fill="${theme.secondary}">${esc(longRange)}</text>
    </g>
  `;

  const styles = `
    .ysq {
      animation: yearFade 13s infinite;
    }
    .ssq {
      transform-box: fill-box;
      transform-origin: center;
      animation: streakLight 13s infinite;
    }
    @keyframes yearFade {
      0%, 70% { opacity: 1; }
      74%, 78% { opacity: 0.15; }
      85%, 100% { opacity: 1; }
    }
    @keyframes streakLight {
      0%, 70% { opacity: 1; transform: scale(1); }
      74%, 83% { opacity: 0; transform: scale(0.4); }
      91%, 100% { opacity: 1; transform: scale(1); }
    }
  `;

  const body = `
    <g transform="translate(36,26)">
      <rect x="0" y="2" width="12" height="12" rx="2" fill="${theme.accent}"/>
      <text x="22" y="13" font-size="13.5" font-weight="700" fill="${theme.secondary}">CONTRIBUTION STREAK</text>
    </g>
    ${ghData.isSample ? sampleBadge(theme, 232, 21) : ""}
    ${monthLabels.join("")}
    <g>${squares.join("")}</g>
    <g>${streakSquares.join("")}</g>
    ${statsPanel}
  `;

  return baseSvgShell({
    width,
    height,
    theme,
    fontCss,
    styles,
    body,
    title: "Contribution Streak",
  });
}

// 7a. PROJECTS HEADING CARD (1280 x 72)
async function renderProjectsHeadingCard(config, theme) {
  const width = 1280;
  const height = 72;
  const count = (config.projects || []).length;
  const allText = `PROJECTS // ${count} SELECTED REPOSITORIES`;
  const fontCss = await buildEmbeddedFontCss(allText, [400, 700]);

  const styles = `
    .pdot { animation: dotPulse 10s infinite; }
    @keyframes dotPulse {
      0%, 72% { opacity: 1; }
      76%, 80% { opacity: 0.2; }
      88%, 100% { opacity: 1; }
    }
  `;

  const dots = [0, 1, 2, 3]
    .map(
      (i) =>
        `<rect class="pdot" x="${width - 104 + i * 18}" y="30" width="12" height="12" rx="2" fill="${theme.squares[i + 1]}" style="animation-delay:${(i * 0.12).toFixed(2)}s"/>`
    )
    .join("");

  const body = `
    <g transform="translate(36,29)">
      <rect x="0" y="1" width="12" height="12" rx="2" fill="${theme.accent}"/>
      <text x="22" y="13" font-size="14" font-weight="700" fill="${theme.text}">PROJECTS // ${count} SELECTED REPOSITORIES</text>
    </g>
    ${dots}
  `;

  return baseSvgShell({
    width,
    height,
    theme,
    fontCss,
    styles,
    body,
    title: "Projects",
  });
}

// 7b. PROJECT CARD (630 x 260)
async function renderProjectCard(project, idx, theme) {
  const width = 630;
  const height = 260;
  const descLines = wrapText(project.description, 64).slice(0, 5);
  const tags = project.tags || [];

  const allText = `${project.name} ${descLines.join(" ")} ${project.language} ${tags.join(" ")}`;
  const fontCss = await buildEmbeddedFontCss(allText, [400, 700]);

  const titleLines = wrapText(project.name, 42);
  const titleSvg = titleLines
    .map(
      (l, i) =>
        `<text x="32" y="${46 + i * 24}" font-size="18" font-weight="700" fill="${theme.text}">${esc(l)}</text>`
    )
    .join("");

  const descStartY = 46 + titleLines.length * 24 + 14;
  const descSvg = descLines
    .map(
      (l, i) =>
        `<text x="32" y="${descStartY + i * 20}" font-size="13" font-weight="400" fill="${theme.secondary}">${esc(l)}</text>`
    )
    .join("");

  // Tags at bottom right
  let tagX = width - 32;
  const tagItems = [];
  for (let i = tags.length - 1; i >= 0; i--) {
    const t = tags[i];
    const w = Math.max(54, t.length * 7.4 + 20);
    tagX -= w;
    tagItems.push(`
      <g class="ptag" style="animation-delay:${(0.15 + i * 0.1).toFixed(2)}s">
        <rect x="${tagX}" y="${height - 48}" width="${w}" height="24" rx="4" fill="${theme.badgeBg}" stroke="${theme.border}" stroke-width="1"/>
        <text x="${tagX + w / 2}" y="${height - 32}" text-anchor="middle" font-size="11" fill="${theme.text}">${esc(t)}</text>
      </g>
    `);
    tagX -= 8;
  }

  const cornerSquares = [0, 1, 2]
    .map(
      (i) =>
        `<rect class="ptag" x="${width - 32 - (2 - i) * 14 - 10}" y="32" width="10" height="10" rx="2" fill="${theme.squares[i + 2]}" style="animation-delay:${(i * 0.1).toFixed(2)}s"/>`
    )
    .join("");

  const styles = `
    .ptag { animation: tagPop 11s infinite; }
    @keyframes tagPop {
      0%, 72% { opacity: 1; transform: translateY(0); }
      76%, 80% { opacity: 0.15; transform: translateY(4px); }
      88%, 100% { opacity: 1; transform: translateY(0); }
    }
  `;

  const body = `
    ${cornerSquares}
    ${titleSvg}
    ${descSvg}
    <g transform="translate(32,${height - 42})">
      <rect x="0" y="0" width="11" height="11" rx="2.5" fill="${theme.accent}"/>
      <text x="19" y="10" font-size="13" font-weight="700" fill="${theme.text}">${esc(project.language)}</text>
    </g>
    ${tagItems.join("")}
  `;

  return baseSvgShell({
    width,
    height,
    theme,
    fontCss,
    styles,
    body,
    title: `${project.name} - ${project.description}`,
  });
}

// 8. LINK BUTTON CARD (280 x 76)
async function renderLinkCard(link, idx, theme) {
  const width = 280;
  const height = 76;
  const allText = `${link.label} ->`;
  const fontCss = await buildEmbeddedFontCss(allText, [400, 700]);

  const iconSvg = renderIcon(link.icon, link.label, {
    x: 24,
    y: 25,
    size: 26,
    color: theme.text,
  });

  const styles = `
    .lk { animation: linkPulse 10s infinite; }
    @keyframes linkPulse {
      0%, 72% { opacity: 1; }
      76%, 80% { opacity: 0.25; }
      88%, 100% { opacity: 1; }
    }
  `;

  const body = `
    ${iconSvg}
    <text x="64" y="44" font-size="16" font-weight="700" fill="${theme.text}">${esc(link.label)}</text>
    <rect class="lk" x="${width - 36}" y="32" width="12" height="12" rx="2.5" fill="${theme.accent}" style="animation-delay:${(idx * 0.15).toFixed(2)}s"/>
  `;

  return baseSvgShell({
    width,
    height,
    theme,
    fontCss,
    styles,
    body,
    title: `${link.label} link`,
  });
}

// 9. FOOTER CARD (1280 x 110)
async function renderFooterCard(theme) {
  const width = 1280;
  const height = 110;
  const cmd = "$ git push origin main";
  const done = "Everything up-to-date";
  const fontCss = await buildEmbeddedFontCss(`${cmd} ${done}`, [400, 700]);

  const barCount = 24;
  const barX = 360;
  const barY = 46;
  const barCell = 18;
  const barGap = 4;
  const barSquares = [];

  for (let i = 0; i < barCount; i++) {
    const x = barX + i * (barCell + barGap);
    const delay = (i * 0.045).toFixed(3);
    const shade = theme.squares[Math.min(4, 1 + Math.floor((i / barCount) * 4))];
    barSquares.push(
      `<rect x="${x}" y="${barY}" width="${barCell}" height="${barCell}" rx="3" fill="${theme.squares[0]}" opacity="0.5"/>` +
        `<rect class="fsq" x="${x}" y="${barY}" width="${barCell}" height="${barCell}" rx="3" fill="${shade}" style="animation-delay:${delay}s"/>`
    );
  }

  const styles = `
    .fsq {
      transform-box: fill-box;
      transform-origin: center;
      animation: fillBar 11s infinite;
    }
    .fdone {
      animation: showDone 11s infinite;
    }
    @keyframes fillBar {
      0%, 70% { opacity: 1; transform: scale(1); }
      74%, 78% { opacity: 0; transform: scale(0.3); }
      87%, 100% { opacity: 1; transform: scale(1); }
    }
    @keyframes showDone {
      0%, 70% { opacity: 1; }
      74%, 88% { opacity: 0.15; }
      93%, 100% { opacity: 1; }
    }
  `;

  const body = `
    <text x="36" y="60" font-size="16" font-weight="700" fill="${theme.text}">${esc(cmd)}</text>
    <g>${barSquares.join("")}</g>
    <text class="fdone" x="${width - 36}" y="60" text-anchor="end" font-size="16" font-weight="700" fill="${theme.accent}">${esc(done)}</text>
  `;

  return baseSvgShell({
    width,
    height,
    theme,
    fontCss,
    styles,
    body,
    title: "Footer - git push origin main",
  });
}

function pictureTag(name, alt, widthAttr) {
  return `<picture>
  <source media="(prefers-color-scheme: dark)" srcset="profile/cards/${name}-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="profile/cards/${name}-light.svg">
  <img alt="${esc(alt)}" src="profile/cards/${name}-light.svg" width="${widthAttr}">
</picture>`;
}

function buildReadme(config) {
  const projects = config.projects || [];
  const projectPairs = [];
  for (let i = 0; i < projects.length; i += 2) {
    const pair = projects.slice(i, i + 2).map((p) => {
      const slug = slugify(p.name);
      return `<a href="${esc(p.repo)}">\n${pictureTag(`project-${slug}`, `${p.name}: ${p.description}`, "49%")}\n</a>`;
    });
    projectPairs.push(`<p align="center">\n${pair.join("\n")}\n</p>`);
  }

  const linksHtml = (config.links || [])
    .map((l) => {
      const slug = slugify(l.label);
      return `<a href="${esc(l.href)}">\n${pictureTag(`link-${slug}`, `${l.label} — ${config.name}`, "23%")}\n</a>`;
    })
    .join("\n");

  return `<!-- Generated by profile/render.mjs — edit profile/config.json instead of this file -->

<p align="center">
${pictureTag("header", `${config.name} — ${config.role} (${config.location})`, "100%")}
</p>

<p align="center">
${pictureTag("about", `About ${config.name} as a git log`, "100%")}
</p>

<p align="center">
${pictureTag("stack", `Tech stack: ${(config.stack || []).map((t) => t.name).join(", ")}`, "100%")}
</p>

<p align="center">
${pictureTag("stats", `${config.username} GitHub statistics`, "49%")}
${pictureTag("languages", `${config.username} top programming languages`, "49%")}
</p>

<p align="center">
${pictureTag("streak", `${config.username} contribution calendar and streak`, "100%")}
</p>

<p align="center">
${pictureTag("projects-heading", "Projects", "100%")}
</p>

${projectPairs.join("\n\n")}

<p align="center">
${linksHtml}
</p>

<p align="center">
${pictureTag("footer", "git push origin main — Everything up-to-date", "100%")}
</p>
`;
}

async function main() {
  const config = JSON.parse(await readFile(CONFIG_PATH, "utf8"));
  let ghData;
  try {
    const raw = await readFile(DATA_PATH, "utf8");
    ghData = { ...JSON.parse(raw), isSample: false };
    console.log("Loaded GitHub data from profile/data/github.json");
  } catch {
    ghData = buildSampleGitHubData(config.username);
    console.log("No profile/data/github.json found; rendering with labeled sample data.");
  }

  const photoPath = path.resolve(ROOT_DIR, config.photo || "avatar.jpg.png");
  const portraitGrid = await samplePortraitGrid(photoPath, 40);

  await mkdir(CARDS_DIR, { recursive: true });

  const jobs = [
    { name: "header", fn: (t) => renderHeaderCard(config, portraitGrid, t) },
    { name: "about", fn: (t) => renderAboutCard(config, t) },
    { name: "stack", fn: (t) => renderStackCard(config, t) },
    { name: "stats", fn: (t) => renderStatsCard(ghData, t) },
    { name: "languages", fn: (t) => renderLanguagesCard(ghData, t) },
    { name: "streak", fn: (t) => renderStreakCard(ghData, t) },
    { name: "projects-heading", fn: (t) => renderProjectsHeadingCard(config, t) },
    ...(config.projects || []).map((p, idx) => ({
      name: `project-${slugify(p.name)}`,
      fn: (t) => renderProjectCard(p, idx, t),
    })),
    ...(config.links || []).map((l, idx) => ({
      name: `link-${slugify(l.label)}`,
      fn: (t) => renderLinkCard(l, idx, t),
    })),
    { name: "footer", fn: (t) => renderFooterCard(t) },
  ];

  let count = 0;
  for (const job of jobs) {
    for (const theme of [THEMES.light, THEMES.dark]) {
      const svg = await job.fn(theme);
      const outPath = path.join(CARDS_DIR, `${job.name}-${theme.name}.svg`);
      await writeFile(outPath, svg, "utf8");
      count += 1;
    }
  }

  const readme = buildReadme(config);
  await writeFile(README_PATH, readme, "utf8");

  console.log(`Rendered ${count} SVG cards to profile/cards/ and updated README.md.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
