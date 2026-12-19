import sharp from "sharp";

/**
 * Sample the portrait image into a 40x40 grid of cells.
 * Each cell is either `{ empty: true }` (plain background) or `{ empty: false, level: 0..6 }`
 * where 0 = darkest feature (hair/eyes) and 6 = brightest feature (skin highlights).
 */
export async function samplePortraitGrid(imagePath, gridSize = 40) {
  const image = sharp(imagePath);
  const meta = await image.metadata();
  const w = meta.width || 2048;
  const h = meta.height || 2048;

  // Crop centered on face & hair
  const cropSize = Math.round(Math.min(w, h) * 0.68);
  const left = Math.max(0, Math.round((w - cropSize) / 2));
  const top = Math.max(0, Math.round(h * 0.09));

  const { data } = await image
    .extract({
      left,
      top,
      width: Math.min(cropSize, w - left),
      height: Math.min(cropSize, h - top),
    })
    .resize(gridSize, gridSize, { kernel: sharp.kernel.lanczos3 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pixels = [];
  const fgLumas = [];

  for (let i = 0; i < gridSize * gridSize; i++) {
    const r = data[i * 3];
    const g = data[i * 3 + 1];
    const b = data[i * 3 + 2];
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    const isBg = luma > 218 && chroma < 28;
    pixels.push({ isBg, luma });
    if (!isBg) fgLumas.push(luma);
  }

  fgLumas.sort((a, b) => a - b);
  const minLuma = fgLumas.length ? fgLumas[Math.floor(fgLumas.length * 0.04)] : 20;
  const maxLuma = fgLumas.length ? fgLumas[Math.floor(fgLumas.length * 0.96)] : 210;
  const span = Math.max(1, maxLuma - minLuma);

  const grid = [];
  for (let row = 0; row < gridSize; row++) {
    const rowCells = [];
    for (let col = 0; col < gridSize; col++) {
      const px = pixels[row * gridSize + col];
      if (px.isBg) {
        rowCells.push({ empty: true, level: -1 });
      } else {
        const norm = Math.max(0, Math.min(1, (px.luma - minLuma) / span));
        // level 0 = darkest, level 6 = brightest
        const level = Math.min(6, Math.floor(norm * 7));
        rowCells.push({ empty: false, level });
      }
    }
    grid.push(rowCells);
  }

  return grid;
}
