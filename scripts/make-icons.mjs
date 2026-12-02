// Renders the app icon (SVG below) to the PNG sizes browsers and iOS need. Run: node scripts/make-icons.mjs
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

const BG = "#171717";
const FG = "#fafafa";
const ACCENT = "#10b981";

// A dumbbell over a rising line. `pad` shrinks the art for maskable icons (safe zone = 80%).
const svg = (size, pad = 0) => {
  const s = 512;
  const k = 1 - pad;
  const t = (s * (1 - k)) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${s} ${s}">
  <rect width="${s}" height="${s}" rx="${pad ? 0 : 112}" fill="${BG}"/>
  <g transform="translate(${t} ${t}) scale(${k})">
    <rect x="96" y="196" width="44" height="120" rx="14" fill="${FG}"/>
    <rect x="148" y="166" width="44" height="180" rx="14" fill="${FG}"/>
    <rect x="320" y="166" width="44" height="180" rx="14" fill="${FG}"/>
    <rect x="372" y="196" width="44" height="120" rx="14" fill="${FG}"/>
    <rect x="192" y="238" width="128" height="36" rx="10" fill="${FG}"/>
    <path d="M110 430 L210 394 L290 412 L402 366" fill="none" stroke="${ACCENT}" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;
};

const out = [
  ["public/icons/icon-192.png", 192, 0],
  ["public/icons/icon-512.png", 512, 0],
  ["public/icons/maskable-512.png", 512, 0.2],
  ["src/app/apple-icon.png", 180, 0.12],
  // Apple Watch (watchOS masks it to a circle, so no corners and extra padding).
  ["watch/FitPlanWatch/Assets.xcassets/AppIcon.appiconset/icon-1024.png", 1024, 0.22],
];
for (const [file, size, pad] of out) {
  await writeFile(file, await sharp(Buffer.from(svg(size, pad))).png().toBuffer());
  console.log("wrote", file);
}
