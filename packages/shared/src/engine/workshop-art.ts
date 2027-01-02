import { colors } from "@oddly/ui-tokens";
import type { carryScenery, museumScenery, EngineObject } from "./schema";
import { ellipse, line, rect } from "./house-art";

type Carry = (typeof carryScenery)[number];
type Gallery = (typeof museumScenery)[number];
const carryPaper = { market: colors.sun, stairs: colors.lavender, breezeway: colors.mint, lift: colors.lilac, stoop: colors.coral };
const galleryPaper = { curios: colors.lilac, post: colors.mint, weather: colors.lavender, echo: colors.sun, mirrors: colors.coral };

export function paintCarryRoom(ctx: CanvasRenderingContext2D, style: Carry) {
  ctx.save();
  ctx.strokeStyle = colors.ink; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.lineJoin = "round";
  line(ctx, [[12, 48], [788, 36], [784, 374], [14, 382]], carryPaper[style]);
  line(ctx, [[14, 370], [787, 362], [799, 500], [0, 500]], colors.cream);
  ctx.globalAlpha = .25;
  for (let x = 45; x < 795; x += 66) line(ctx, [[x, 47], [x + 1, 366]]);
  for (let x = 30; x < 800; x += 91) line(ctx, [[x, 372], [x + (x - 400) / 4, 498]]);
  line(ctx, [[7, 410], [791, 403]]);
  ctx.globalAlpha = 1;
  if (style === "market" || style === "stoop") {
    for (let x = 30; x < 719; x += 61) line(ctx, [[x, 62], [x + 54, 61], [x + 68, 121], [x + 16, 124]], x % 2 ? colors.paper : colors.coral);
    for (const x of [212, 394, 582]) {
      rect(ctx, x - 67, 188, 134, 62, colors.paper);
      line(ctx, [[x - 74, 246], [x + 76, 242], [x + 66, 264], [x - 67, 270]], colors.lavender);
    }
  } else if (style === "stairs" || style === "lift") {
    for (const x of [153, 397]) {
      rect(ctx, x, 160, 177, 200, colors.lavender);
      rect(ctx, x + 13, 176, 151, 178, colors.lilac);
      line(ctx, [[x + 89, 181], [x + 89, 345]]);
      if (style === "stairs") for (let i = 0; i < 4; i++) line(ctx, [[x + 20 + i * 25, 331 - i * 28], [x + 47 + i * 25, 331 - i * 28]]);
    }
  } else {
    for (const x of [84, 293, 524]) {
      rect(ctx, x, 143, 137, 169, colors.paper);
      rect(ctx, x + 9, 151, 119, 151, colors.lavender);
      line(ctx, [[x + 64, 153], [x + 70, 297]]);
      line(ctx, [[x + 11, 228], [x + 126, 223]]);
      line(ctx, [[x - 8, 310], [x + 146, 307]]);
    }
  }
  const left = style === "market" ? 360 : style === "stairs" ? 318 : style === "breezeway" ? 399 : 308;
  line(ctx, [[left, 372], [left + 36, 363], [left + 88, 366], [left + 104, 381], [left - 5, 387]], colors.lilac);
  if (style === "lift" || style === "stoop") line(ctx, [[508, 372], [541, 359], [598, 362], [632, 376], [523, 388]], colors.coral);
  ctx.restore();
}

export function paintGallery(ctx: CanvasRenderingContext2D, style: Gallery) {
  ctx.save(); ctx.strokeStyle = colors.ink; ctx.lineWidth = 2.5; ctx.lineJoin = "round";
  line(ctx, [[13, 35], [787, 44], [787, 412], [13, 407]], galleryPaper[style]);
  line(ctx, [[15, 373], [785, 371], [800, 500], [0, 500]], colors.cream);
  ctx.globalAlpha = .22;
  for (let x = -120; x < 970; x += 95) line(ctx, [[x, 370], [x + (x - 400) / 3, 501]]);
  for (let y = 398; y < 495; y += 38) line(ctx, [[2, y], [798, y - 4]]);
  ctx.globalAlpha = 1;
  for (const x of [88, 716]) {
    line(ctx, [[x - 40, 351], [x - 38, 154], [x, 116], [x + 42, 156], [x + 43, 350]], colors.paper);
    line(ctx, [[x - 30, 344], [x - 29, 165], [x, 138], [x + 33, 164], [x + 33, 342]], colors.lavender);
    if (style === "post") for (let y = 188; y < 320; y += 34) rect(ctx, x - 19, y, 37, 19, colors.sun);
    if (style === "weather") for (let y = 185; y < 325; y += 37) line(ctx, [[x - 21, y], [x - 4, y + 6], [x + 20, y - 2]]);
    if (style === "mirrors") line(ctx, [[x - 16, 294], [x + 14, 188], [x + 20, 194], [x - 10, 302]], colors.paper);
    rect(ctx, x - 43, 342, 88, 13, colors.paper);
  }
  line(ctx, [[379, 42], [379, 119]]); line(ctx, [[420, 44], [420, 120]]);
  line(ctx, [[365, 118], [433, 117], [449, 147], [351, 149]], colors.sun);
  ctx.save(); ctx.globalAlpha = .3;
  line(ctx, [[360, 150], [438, 152], [527, 345], [273, 346]], colors.paper);
  ctx.restore();
  line(ctx, [[312, 282], [484, 278], [498, 296], [302, 302]], colors.paper);
  line(ctx, [[315, 299], [483, 293], [474, 367], [325, 371]], colors.lilac);
  rect(ctx, 360, 324, 78, 24, colors.paper);
  for (const x of [153, 645]) {
    ellipse(ctx, x, 340, 15, 9, colors.sun);
    line(ctx, [[x - 6, 343], [x - 11, 396], [x + 12, 394], [x + 5, 343]], colors.coral);
    ellipse(ctx, x, 394, 19, 6, colors.lilac);
  }
  ctx.restore();
}

export function paintWorkshopProp(ctx: CanvasRenderingContext2D, o: EngineObject) {
  ctx.save();
  ctx.scale(o.width / 80, o.height / 80);
  ctx.strokeStyle = colors.ink; ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.lineJoin = "round";
  switch (o.prop) {
    case "bag":
      ctx.beginPath(); ctx.moveTo(-19, -16); ctx.quadraticCurveTo(-25, -58, -9, -44); ctx.quadraticCurveTo(6, -37, 4, -17); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(5, -19); ctx.quadraticCurveTo(1, -51, 18, -47); ctx.quadraticCurveTo(31, -42, 26, -19); ctx.stroke();
      line(ctx, [[-39, -19], [29, -25], [39, 30], [12, 41], [-32, 39]], colors[o.fill]);
      line(ctx, [[23, -24], [31, 29], [12, 38]]);
      line(ctx, [[-37, -10], [26, -15]]);
      line(ctx, [[-12, 26], [-2, 13], [10, 21]], colors.cream);
      break;
    case "courier":
      ellipse(ctx, -9, 32, 18, 6, colors.lilac); ellipse(ctx, 12, 31, 15, 6, colors.lilac);
      line(ctx, [[-21, 24], [-16, -12], [13, -14], [29, 24]], colors.violet);
      ellipse(ctx, 0, -22, 19, 17, colors.paper);
      line(ctx, [[-20, -23], [-22, -34], [12, -39], [27, -28]], colors.coral);
      ellipse(ctx, 8, -19, 2, 3, colors.ink); line(ctx, [[16, 3], [37, -3]]);
      break;
    case "pear":
      ctx.beginPath(); ctx.moveTo(-8, -32); ctx.bezierCurveTo(-25, -32, -18, -14, -33, 3);
      ctx.bezierCurveTo(-49, 39, 43, 48, 30, 5); ctx.bezierCurveTo(17, -11, 21, -34, -8, -32);
      ctx.fillStyle = colors.mint; ctx.fill(); ctx.stroke();
      line(ctx, [[-4, -26], [4, -38], [13, -42]]); line(ctx, [[7, -35], [19, -44], [32, -37]], colors.mint);
      break;
    case "tin":
      rect(ctx, -24, -26, 48, 58, colors.lilac); ellipse(ctx, 0, 30, 24, 7, colors.lilac);
      rect(ctx, -24, -11, 48, 30, colors.sun); ellipse(ctx, 0, -26, 24, 8, colors.paper); ellipse(ctx, 1, -27, 7, 3, colors.lavender);
      break;
    case "plant":
      line(ctx, [[2, 3], [0, -35]]);
      line(ctx, [[0, -8], [-23, -29], [-1, -29], [0, -16], [17, -38], [27, -31], [7, -10]], colors.mint);
      line(ctx, [[-27, 0], [27, 2], [18, 37], [-18, 37]], colors.coral);
      ellipse(ctx, 0, 0, 26, 6, colors.paper);
      break;
    case "window":
      rect(ctx, -37, -34, 73, 69, colors.paper); rect(ctx, -29, -28, 58, 54, colors.lavender);
      line(ctx, [[-16, -10], [7, -15], [22, -7]]); line(ctx, [[-22, 2], [15, -1], [24, 4]]);
      if (o.fill === "mint") line(ctx, [[-29, -28], [23, -22], [23, 23], [-29, 26]], colors.mint);
      break;
    case "plaque":
      line(ctx, [[-39, -34], [33, -28], [39, 32], [-33, 37]], colors[o.fill]);
      ellipse(ctx, 23, -10, 4, 4, colors.paper); line(ctx, [[-21, 8], [18, 9]]); line(ctx, [[-18, 20], [12, 20]]);
      break;
    case "cup":
      ellipse(ctx, 27, -4, 13, 16, colors.paper); ellipse(ctx, 26, -5, 7, 9, colors.lavender);
      line(ctx, [[-33, -22], [23, -22], [17, 29], [-18, 31]], colors.sun);
      ellipse(ctx, -6, -21, 27, 8, colors.ink); break;
    case "shoe":
      line(ctx, [[-35, -29], [-10, -31], [-4, -9], [31, -3], [40, 17], [25, 27], [-38, 27]], colors.violet);
      line(ctx, [[-10, 4], [22, 5]]); line(ctx, [[-37, 20], [31, 19]]);
      break;
    case "cloud":
      ellipse(ctx, -23, 4, 17, 17, colors.paper); ellipse(ctx, -4, -9, 23, 24, colors.paper);
      ellipse(ctx, 20, 5, 21, 18, colors.paper); ellipse(ctx, 0, 13, 30, 15, colors.paper);
      break;
    case "musicbox":
      line(ctx, [[-34, -14], [-24, -27], [24, -28], [33, -12]], colors.sun);
      rect(ctx, -34, -13, 68, 45, colors.coral); ellipse(ctx, 1, 12, 6, 6, colors.sun);
      break;
    case "mirror":
      ellipse(ctx, 0, 0, 37, 39, colors.sun); ellipse(ctx, 0, 0, 30, 33, colors.lavender);
      line(ctx, [[-14, 11], [10, -17], [15, -12], [-9, 16]], colors.paper); break;
    case "echo":
      line(ctx, [[-27, -17], [-30, -39], [-8, -22], [10, -24], [30, -38], [26, -13], [33, 25], [-33, 30]], colors.lilac);
      ellipse(ctx, -14, -3, 3, 6, colors.ink); ellipse(ctx, 14, -4, 3, 6, colors.ink);
      ellipse(ctx, 0, 13, 7, 8, colors.paper); break;
    case "reaction":
      line(ctx, [[-36, -23], [-15, -22], [0, -39], [15, -23], [35, -25], [29, -6], [39, 10], [21, 18], [19, 36], [2, 24], [-16, 39], [-21, 19], [-39, 13], [-28, -6]], colors[o.fill]);
      break;
  }
  ctx.restore();
}
