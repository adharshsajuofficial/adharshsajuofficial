import * as simpleIcons from "simple-icons";

const LINE_ICONS = {
  esp32: (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="6" y="6" width="12" height="12" rx="2"/>
      <rect x="9.5" y="9.5" width="5" height="5" rx="0.8"/>
      <path d="M9 3v3M12 3v3M15 3v3M9 18v3M12 18v3M15 18v3M3 9h3M3 12h3M3 15h3M18 9h3M18 12h3M18 15h3"/>
    </g>
  `,
  linkedin: (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="3"/>
      <path d="M8 11v5M8 8v.01M12 16v-5M12 13a2.5 2.5 0 0 1 5 0v3"/>
    </g>
  `,
  email: (color) => `
    <g fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2"/>
      <path d="m3 7 9 6 9-6"/>
    </g>
  `,
};

/**
 * Render a 24x24 icon at (x, y) scaled to `size` px in single-color `color`.
 */
export function renderIcon(iconSlug, name, { x, y, size, color }) {
  const key = iconSlug
    ? `si${iconSlug.charAt(0).toUpperCase()}${iconSlug.slice(1)}`
    : null;
  const si = key ? simpleIcons[key] : null;
  const scale = size / 24;

  if (si?.path) {
    return `<g transform="translate(${x},${y}) scale(${scale.toFixed(4)})"><path d="${si.path}" fill="${color}"/></g>`;
  }

  const fallbackKey = (iconSlug || name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const lineFn = LINE_ICONS[fallbackKey] || LINE_ICONS.email;
  return `<g transform="translate(${x},${y}) scale(${scale.toFixed(4)})">${lineFn(color)}</g>`;
}
