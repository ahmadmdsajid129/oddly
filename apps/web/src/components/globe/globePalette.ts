/**
 * @file globePalette.ts
 * @package @oddly/web
 *
 * Canonical Oddly Sticker Pop colours and per-lane 3D globe skins (Stage G3D-2).
 */

export const GLOBE_COLORS = {
  cream: "#FFF8F0",
  ink: "#14123A",
  violet: "#6C4CF1",
  mint: "#3DDBB0",
  coral: "#FF6B5E",
  sun: "#FFD23F",
  lavender: "#EEEAFE",
  lilac: "#CDBFFF",
  spaceDeep: "#14123A",
  spaceEdge: "#1F1A5C",
} as const;

export interface LaneSkin {
  accent: string;
  accentGlow: string;
  landCap: string;
  landSide: string;
}

export function getLaneSkin(lane?: string): LaneSkin {
  switch (lane) {
    case "memes":
      return {
        accent: GLOBE_COLORS.coral,
        accentGlow: "rgba(255,107,94,0.32)",
        landCap: "#E6D5F8",
        landSide: "rgba(255,107,94,0.32)",
      };
    case "situations":
      return {
        accent: GLOBE_COLORS.mint,
        accentGlow: "rgba(61,219,176,0.32)",
        landCap: "#D5EDE8",
        landSide: "rgba(61,219,176,0.32)",
      };
    case "everyday":
    default:
      return {
        accent: GLOBE_COLORS.violet,
        accentGlow: "rgba(108,76,241,0.30)",
        landCap: GLOBE_COLORS.lilac,
        landSide: "rgba(108,76,241,0.35)",
      };
  }
}

