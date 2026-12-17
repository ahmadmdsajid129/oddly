import { profile, smallProfile, recognition } from "../src/brand.js";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { colors } from "../src/tokens.js";

const require = createRequire(path.resolve(__dirname, "../../shared/package.json"));
const { Resvg } = require("@resvg/resvg-js");

const OUT_DIR = path.resolve(__dirname, "../../../apps/web/public");

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

function symbol(small = false) {
  return (
    [colors.violet, colors.coral]
      .map(
        (fill, i) =>
          '<g transform="' +
          (i ? "translate(100 0) scale(-1 1)" : "translate(0 0)") +
          '"><path d="' +
          (small ? smallProfile : profile) +
          '" fill="' +
          fill +
          '"/><circle cx="27" cy="42" r="' +
          (small ? 5 : 3.8) +
          '" fill="' +
          colors.ink +
          '"/></g>'
      )
      .join("") +
    '<path d="' +
    recognition +
    '" fill="' +
    colors.mint +
    '"/>'
  );
}

function getFaviconSvg() {
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' + symbol(true) + "</svg>";
}

function getAppIconSvg(size: number, maskable: boolean) {
  const pad = maskable ? 11 : 5;
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 100 100"><rect width="100" height="100" fill="' +
    colors.cream +
    '"/><g transform="translate(' +
    pad +
    " " +
    pad +
    ") scale(" +
    (1 - pad / 50) +
    ')">' +
    symbol() +
    "</g></svg>"
  );
}

function getOgImageSvg(): string {
  const dots = [colors.violet, colors.violet, colors.mint, colors.coral, colors.coral];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
 <rect width="1200" height="630" fill="${colors.cream}"/>
 <g transform="translate(480 64) scale(2.4)">${symbol()}</g>
 <g text-anchor="middle" fill="${colors.ink}" font-family="Arial, sans-serif">
 <text x="600" y="365" font-size="48" font-weight="bold">OmeTwin</text>
 <text x="600" y="459" font-size="40">Somewhere, someone thinks like you.</text>
 </g>
 ${dots.map((fill, i) => '<circle cx="' + (536 + i * 32) + '" cy="532" r="9" fill="' + fill + '"/>').join("")}
 </svg>`;
}

function renderPng(svg: string, width: number): Buffer {
  const resvg = new Resvg(svg, {
    fitTo: { mode: "width", value: width },
  });
  return resvg.render().asPng();
}

async function main() {
  console.log("Generating PWA and Brand assets matching Sticker Pop design tokens...");

  // 1. favicon.svg
  const faviconSvg = getFaviconSvg();
  fs.writeFileSync(path.join(OUT_DIR, "favicon.svg"), faviconSvg);
  console.log("✓ favicon.svg");

  // 2. favicon-32.png
  const favicon32Png = renderPng(faviconSvg, 32);
  fs.writeFileSync(path.join(OUT_DIR, "favicon-32.png"), favicon32Png);
  console.log("✓ favicon-32.png");

  // 3. apple-touch-icon.png (180x180)
  const appleTouchSvg = getAppIconSvg(180, false);
  const appleTouchPng = renderPng(appleTouchSvg, 180);
  fs.writeFileSync(path.join(OUT_DIR, "apple-touch-icon.png"), appleTouchPng);
  console.log("✓ apple-touch-icon.png");

  // 4. icon-192.png (192x192)
  const icon192Svg = getAppIconSvg(192, false);
  const icon192Png = renderPng(icon192Svg, 192);
  fs.writeFileSync(path.join(OUT_DIR, "icon-192.png"), icon192Png);
  console.log("✓ icon-192.png");

  // 5. icon-512.png (512x512)
  const icon512Svg = getAppIconSvg(512, false);
  const icon512Png = renderPng(icon512Svg, 512);
  fs.writeFileSync(path.join(OUT_DIR, "icon-512.png"), icon512Png);
  console.log("✓ icon-512.png");

  // 6. icon-512-maskable.png (512x512 maskable)
  const iconMaskableSvg = getAppIconSvg(512, true);
  const iconMaskablePng = renderPng(iconMaskableSvg, 512);
  fs.writeFileSync(path.join(OUT_DIR, "icon-512-maskable.png"), iconMaskablePng);
  console.log("✓ icon-512-maskable.png");

  // 7. og-default.png (1200x630)
  const ogSvg = getOgImageSvg();
  const ogPng = renderPng(ogSvg, 1200);
  fs.writeFileSync(path.join(OUT_DIR, "og-default.png"), ogPng);
  console.log("✓ og-default.png");

  console.log("All PWA assets generated successfully in apps/web/public!");
}

main().catch((err) => {
  console.error("Failed to generate PWA assets:", err);
  process.exit(1);
});
