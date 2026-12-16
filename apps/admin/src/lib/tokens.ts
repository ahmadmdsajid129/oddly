/**
 * @file tokens.ts
 * @package @oddly/admin
 *
 * Control Room dark design tokens & WCAG contrast ratio helper.
 */

export const CONTROL_ROOM_TOKENS = {
  bg: "#0F0D2E",
  s1: "#17154A",
  s2: "#201D5C",
  s3: "#2A2670",
  tx: "#F4F1FF",
  tx2: "#A9A3D6",
  tx3: "#7C76B0",
  violet: "#8B6CFF",
  mint: "#3DDBB0",
  coral: "#FF6B5E",
  dangerTx: "#FF5D7A",
  sun: "#FFD23F",
  lilac: "#CDBFFF",
} as const;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

