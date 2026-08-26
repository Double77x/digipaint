import sharp from "sharp";
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";

const sizes = [16, 32, 48, 96, 128];
const outDir = "public/icon";
const darkOutDir = `${outDir}/dark`;

mkdirSync(outDir, { recursive: true });
mkdirSync(darkOutDir, { recursive: true });

// Toolbar PNGs are chips (solid rounded background + flame) so the icon stays
// legible on any toolbar — mirrors the popup brand chip.
// Dark chip — default set, for light toolbars (Chrome default).
const onLight = readFileSync("assets/icon-chip-on-light.svg");
// Light chip — for dark toolbars / Firefox theme_icons "light" key.
const onDark = readFileSync("assets/icon-chip-on-dark.svg");

async function render(svg, size, file) {
  const png = await sharp(svg, { density: 300 })
    .resize(size, size, {
      fit: "contain",
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
  await sharp(png).toFile(file);
  console.log(`→ ${file} (${size}x${size})`);
}

await Promise.all([
  ...sizes.map((size) => render(onLight, size, `${outDir}/${size}.png`)),
  ...sizes.map((size) => render(onDark, size, `${darkOutDir}/${size}.png`)),
]);

// Popup brand logos — bare glyphs (the popup paints its own chip in CSS).
copyFileSync("assets/icon-on-light.svg", "public/logo-on-light.svg");
copyFileSync("assets/icon-on-dark.svg", "public/logo-on-dark.svg");
console.log("→ public/logo-on-light.svg");
console.log("→ public/logo-on-dark.svg");

console.log("Done");
