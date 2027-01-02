import { colors } from "@oddly/ui-tokens";
import { type EngineObject, type houseScenery } from "./schema";

const ink = colors.ink;
export function line(ctx: CanvasRenderingContext2D, points: number[][], fill?: string) {
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x!, y!) : ctx.moveTo(x!, y!));
  if (fill) { ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
  ctx.stroke();
}
export function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, fill: string) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); ctx.stroke();
}
export function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
}

export function paintHouseRoom(ctx: CanvasRenderingContext2D, style: (typeof houseScenery)[number]) {
  const wall = { hall: colors.lavender, kitchen: colors.mint, landing: colors.lilac, attic: colors.coral, bedroom: colors.lavender, pantry: colors.sun }[style];
  ctx.save();
  ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = ink;
  line(ctx, [[12, 40], [784, 30], [789, 384], [13, 394]], wall);
  line(ctx, [[13, 394], [789, 384], [800, 500], [0, 500]], colors.cream);
  ctx.globalAlpha = .26;
  for (let x = 33; x < 794; x += 33) line(ctx, [[x, 46], [x - 3, 383]]);
  for (let x = -95; x < 920; x += 82) line(ctx, [[x, 392], [x + (x - 390) * .24, 499]]);
  line(ctx, [[3, 430], [795, 422]]); line(ctx, [[0, 465], [800, 454]]);
  ctx.globalAlpha = 1;
  rect(ctx, 19, 376, 764, 14, colors.paper);
  // Crumpled window, crooked picture frames, and a warm pool of lamplight.
  rect(ctx, 53, 170, 117, 109, colors.paper);
  rect(ctx, 63, 179, 97, 90, colors.lilac);
  ellipse(ctx, 112, 219, 18, 19, colors.sun);
  line(ctx, [[65, 233], [159, 225]]); line(ctx, [[112, 180], [113, 267]]);
  line(ctx, [[45, 175], [176, 167]]);
  line(ctx, [[30, 278], [190, 278], [186, 292], [34, 292]], colors.paper);
  for (const [x, y] of (style === "kitchen" || style === "pantry" ? [[208, 188], [287, 193], [400, 188]] : [[198, 176], [276, 206], [387, 184]])) {
    rect(ctx, x!, y!, 55, 57, colors.cream);
    line(ctx, [[x! + 10, y! + 42], [x! + 23, y! + 21], [x! + 33, y! + 39], [x! + 43, y! + 26]], colors.mint);
  }
  if (style === "kitchen" || style === "pantry") {
    rect(ctx, 214, 295, 342, 76, colors.paper); rect(ctx, 207, 288, 356, 14, colors.lilac);
    for (let x = 220; x < 550; x += 84) { rect(ctx, x, 309, 70, 52, colors.cream); ellipse(ctx, x + 10, 332, 3, 3, ink); }
  } else {
    line(ctx, [[248, 374], [560, 369], [612, 430], [195, 440]], colors.cream);
    line(ctx, [[268, 389], [543, 386], [570, 415], [236, 422]], colors.coral);
    ctx.globalAlpha = .45;
    for (let x = 268; x < 545; x += 27) line(ctx, [[x, 389], [x - 8, 419]]);
    ctx.globalAlpha = 1;
  }
  line(ctx, [[718, 75], [710, 150]]);
  line(ctx, [[697, 144], [725, 144], [740, 175], [683, 178]], colors.sun);
  ellipse(ctx, 712, 178, 29, 6, colors.cream);
  ctx.restore();
}

export function paintHouseProp(ctx: CanvasRenderingContext2D, o: EngineObject) {
  const w = o.width / 2, h = o.height / 2;
  ctx.save();
  ctx.scale(w / 40, h / 40);
  ctx.strokeStyle = ink; ctx.lineWidth = 2.5;
  switch (o.prop) {
    case "runner":
      ellipse(ctx, 0, 29, 32, 8, colors.lilac);
      ctx.beginPath(); ctx.moveTo(-25, 24); ctx.bezierCurveTo(-40, -49, 31, -55, 28, 24);
      ctx.quadraticCurveTo(17, 12, 8, 24); ctx.quadraticCurveTo(-2, 12, -11, 24); ctx.quadraticCurveTo(-19, 33, -25, 24);
      ctx.fillStyle = colors.paper; ctx.fill(); ctx.stroke();
      ellipse(ctx, -1, -10, 2.5, 5, ink); ellipse(ctx, 13, -11, 2.5, 5, ink); break;
    case "watcher":
      ellipse(ctx, 0, 0, 33, 23, o.fill === "coral" ? colors.coral : colors.paper);
      if (o.fill === "coral") { ellipse(ctx, 0, 0, 14, 14, colors.sun); ellipse(ctx, 1, 1, 6, 9, ink); }
      else line(ctx, [[-20, 1], [-7, 9], [8, 9], [21, 0]]);
      break;
    case "door":
    case "hatch":
      rect(ctx, -37, -39, 74, 79, colors.ink);
      if (o.fill === "mint") {
        rect(ctx, -33, -35, 66, 73, colors.mint);
        line(ctx, [[-33, -35], [11, -28], [12, 34], [-33, 39]], colors.lavender);
        ellipse(ctx, 4, 6, 3.3, 4, colors.sun);
      } else {
        rect(ctx, -33, -35, 66, 72, colors.lavender);
        rect(ctx, -25, -28, 50, 29, colors.lilac);
        rect(ctx, -25, 8, 50, 19, colors.lilac);
        ellipse(ctx, 23, 5, 4, 3.5, o.fill === "coral" ? colors.coral : colors.sun);
      }
      break;
    case "rug":
      line(ctx, [[-24, -27], [24, -30], [35, 22], [-33, 29]], colors.coral);
      line(ctx, [[-12, -18], [13, -21], [24, 15], [-22, 19]], colors.cream);
      for (let x = -29; x < 35; x += 9) line(ctx, [[x, 25], [x - 2, 34]]);
      break;
    case "bell":
      ellipse(ctx, 0, 18, 9, 12, colors.sun);
      line(ctx, [[-28, 15], [-17, 5], [-15, -17], [-6, -26], [9, -26], [17, -19], [20, 5], [28, 15]], colors.sun);
      ellipse(ctx, 0, -28, 5, 4, colors.paper); break;
    case "kettle":
      ellipse(ctx, 22, -5, 16, 16, colors.paper);
      line(ctx, [[-18, -3], [-36, -17], [-25, 14], [-11, 20]], colors.mint);
      ellipse(ctx, 2, 9, 23, 19, colors.mint); ellipse(ctx, 2, -9, 15, 5, colors.paper); break;
    case "drawer":
      rect(ctx, -34, -27, 68, 55, colors.lilac); rect(ctx, -30, -22, 59, 43, colors.paper);
      line(ctx, [[-10, 1], [-7, 9], [10, 9], [13, 0]]); break;
    case "rain":
      line(ctx, [[-21, 28], [25, -32], [38, -23], [-10, 36]], colors.mint);
      for (let y = -20; y < 31; y += 12) ellipse(ctx, 2 - y * .73, y, 3, 2, colors.sun);
      break;
    case "chimes":
      line(ctx, [[-31, -19], [1, -33], [31, -19], [-31, -19]]);
      for (let i = 0; i < 4; i++) rect(ctx, -29 + i * 16, -14, 8, 31 + i * 3, colors.lilac);
      break;
    case "clock":
      ellipse(ctx, 0, 0, 30, 30, colors.sun); ellipse(ctx, 0, 0, 24, 24, colors.paper);
      line(ctx, [[-10, 5], [0, 0], [3, -18]]); break;
    case "curtain":
      line(ctx, [[-32, -28], [32, -28], [29, 26], [9, 19], [-11, 28], [-32, 20]], colors.coral);
      for (let x = -25; x < 28; x += 12) line(ctx, [[x, -28], [x - 5, 20]]);
      break;
  }
  ctx.restore();
}
