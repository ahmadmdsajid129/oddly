/**
 * @file yesterday-twin.ts
 * @package @oddly/web
 *
 * U0.19: Validates yesterday's twin result before rendering the Home teaser card
 * so guests or unsealed/empty rows never display "0% Odd (Common) / Somewhere nearby".
 */

export interface YesterdayTwinItem {
  dropId?: string | null;
  sharerPercentile?: number | null;
  twinCity?: string | null;
  sharerTier?: string | null;
}

export interface ValidYesterdayTwin {
  percentile: number;
  twinCity: string;
  tier: string;
}

export function extractValidYesterdayTwin(res: {
  ok?: boolean;
  items?: YesterdayTwinItem[];
} | null | undefined): ValidYesterdayTwin | null {
  if (!res?.ok || !Array.isArray(res.items) || res.items.length === 0) {
    return null;
  }

  const item = res.items[0];
  if (!item?.dropId) return null;

  if (
    typeof item.sharerPercentile !== "number" ||
    !Number.isFinite(item.sharerPercentile) ||
    item.sharerPercentile <= 0
  ) {
    return null;
  }

  const city = typeof item.twinCity === "string" ? item.twinCity.trim() : "";
  if (!city || city.toLowerCase() === "somewhere nearby") {
    return null;
  }

  const tier = typeof item.sharerTier === "string" ? item.sharerTier.trim() : "";
  if (!tier) return null;

  return {
    percentile: Math.round(item.sharerPercentile),
    twinCity: city,
    tier,
  };
}

