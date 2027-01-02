import { colors } from "@oddly/ui-tokens";
import { ellipse, line, rect } from "./house-art";
import { type cutoutScenery } from "./schema";

export function paintCutoutRoom(ctx: CanvasRenderingContext2D, style: (typeof cutoutScenery)[number]) {
  const walls = {
    printshop: colors.lavender, windtunnel: colors.mint, shredroom: colors.coral,
    stampworks: colors.sun, switchyard: colors.lilac,
  };
  ctx.save();
  ctx.strokeStyle = colors.ink;
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  line(ctx, [[12, 24], [785, 17], [777, 443], [24, 456]], walls[style]);
  line(ctx, [[0, 51], [798, 46], [791, 206], [0, 208]], colors.cream);
  ctx.globalAlpha = 0.24;
  ctx.fillStyle = colors.ink;
  for (let y = 66; y < 208; y += 20) {
    for (let x = 34; x < 796; x += 24) ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = colors.ink;
  ctx.font = "bold 18px monospace";
  ctx.fillText("DRAW ABOVE THE SEAM", 35, 88);
  line(ctx, [[29, 445], [772, 434], [796, 499], [0, 499]], colors.paper);
  for (let x = 44; x < 800; x += 75) line(ctx, [[x, 447], [x + (x - 400) / 12, 500]]);

  if (style === "windtunnel" || style === "shredroom") {
    const direction = style === "windtunnel" ? 1 : -1;
    const fan = direction === 1 ? 100 : 699;
    ellipse(ctx, fan, 318, 58, 57, colors.paper);
    for (let blade = 0; blade < 4; blade++) {
      ctx.save();
      ctx.translate(fan, 318);
      ctx.rotate(blade * Math.PI / 2 + 0.25);
      line(ctx, [[0, 0], [13, -43], [31, -35], [29, -16]], colors.violet);
      ctx.restore();
    }
    ellipse(ctx, fan, 318, 10, 10, colors.sun);
    for (let i = 0; i < 3; i++) {
      const x = fan + direction * (76 + i * 42), y = 290 + i * 32;
      line(ctx, [[x, y], [x + direction * 49, y - 7], [x + direction * 35, y - 15]]);
      line(ctx, [[x + direction * 49, y - 7], [x + direction * 36, y + 3]]);
    }
    if (style === "shredroom") {
      for (let x = 442; x < 615; x += 17) line(ctx, [[x, 363], [x + 8, 348], [x + 16, 363]], colors.paper);
    }
  } else if (style === "switchyard") {
    for (const x of [285, 546]) {
      line(ctx, [[x - 27, 446], [x - 55, 500]]);
      line(ctx, [[x + 27, 446], [x + 55, 500]]);
      for (let y = 451; y < 500; y += 14) line(ctx, [[x - 36, y], [x + 36, y]]);
    }
    rect(ctx, 682, 260, 13, 114, colors.cream);
    rect(ctx, 650, 262, 78, 43, colors.paper);
    line(ctx, [[669, 282], [709, 282], [698, 271]]);
    line(ctx, [[709, 282], [698, 293]]);
  } else {
    for (const x of [85, 661]) {
      rect(ctx, x, 302, 65, 104, colors.paper);
      rect(ctx, x - 12, 292, 89, 16, colors.ink);
      ellipse(ctx, x + 23, 335, 10, 10, colors.coral);
      ellipse(ctx, x + 44, 335, 10, 10, colors.mint);
      for (let y = 365; y < 392; y += 8) line(ctx, [[x + 11, y], [x + 54, y]]);
    }
    if (style === "stampworks") {
      for (const x of [233, 558]) {
        line(ctx, [[x - 26, 351], [x + 25, 353], [x + 19, 373], [x - 24, 374]], colors.coral);
        line(ctx, [[x - 8, 349], [x - 13, 329], [x + 12, 329], [x + 7, 350]], colors.paper);
      }
    }
  }
  ctx.restore();
}
