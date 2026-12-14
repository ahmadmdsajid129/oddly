/**
 * @file globeMath.ts
 * @package @oddly/web
 *
 * Pure mathematical helpers for Twin Globe (Stage G3D-2):
 *   - subsolarPoint(date)
 *   - distanceKm(a, b)
 *   - approxLocalTime(date, lon)
 *   - aggregatePinCounts(arcs)
 */

import type { GlobeArc } from "@oddly/api-client";

const DEG_TO_RAD = Math.PI / 180;
const EARTH_RADIUS_KM = 6371;

export function normalizeLongitude(lng: number): number {
  let out = ((lng + 180) % 360 + 360) % 360 - 180;
  if (out === -180) out = 180;
  return out;
}

/**
 * Approximate subsolar [lat, lng] from UTC date.
 * At 12:00 UTC on the March equinox (~day 80), lat ≈ 0° and lng ≈ 0°.
 */
export function subsolarPoint(date: Date): { lat: number; lng: number } {
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 0);
  const diffMs = date.getTime() - startOfYear;
  const dayOfYear = diffMs / 86_400_000;

  const lat = 23.44 * Math.sin(((2 * Math.PI) / 365) * (dayOfYear - 81));

  const utcHours =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3600;
  const lng = normalizeLongitude(-(utcHours - 12) * 15);

  return {
    lat: Math.round(lat * 100) / 100,
    lng: Math.round(lng * 100) / 100,
  };
}

/** Great-circle Haversine distance in km between [lat, lon] tuples. */
export function distanceKm(
  a: [number, number],
  b: [number, number]
): number {
  const dLat = (b[0] - a[0]) * DEG_TO_RAD;
  const dLon = (b[1] - a[1]) * DEG_TO_RAD;
  const lat1 = a[0] * DEG_TO_RAD;
  const lat2 = b[0] * DEG_TO_RAD;

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(EARTH_RADIUS_KM * c);
}

/** Approximate local time string from UTC date and longitude (e.g. "about 9:42 pm there"). */
export function approxLocalTime(date: Date, lon: number): string {
  const offsetHours = Math.round(lon / 15);
  const shifted = new Date(date.getTime() + offsetHours * 3_600_000);
  const hours24 = shifted.getUTCHours();
  const minutes = shifted.getUTCMinutes();
  const period = hours24 >= 12 ? "pm" : "am";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const minPadded = String(minutes).padStart(2, "0");
  return `about ${hours12}:${minPadded} ${period} there`;
}

export interface AggregatedPin {
  name: string;
  lat: number;
  lng: number;
  count: number;
}

/**
 * Aggregate unique region pins from arcs, summing match counts touching each region,
 * sorted descending by count.
 */
export function aggregatePinCounts(
  arcs: GlobeArc[],
  maxLabels = 12
): { allPins: AggregatedPin[]; labeledPins: AggregatedPin[] } {
  const pinMap = new Map<string, AggregatedPin>();

  for (const arc of arcs) {
    const from = pinMap.get(arc.from_region);
    if (from) {
      from.count += arc.count;
    } else {
      pinMap.set(arc.from_region, {
        name: arc.from_region,
        lat: arc.from_coords[0],
        lng: arc.from_coords[1],
        count: arc.count,
      });
    }

    const to = pinMap.get(arc.to_region);
    if (to) {
      to.count += arc.count;
    } else {
      pinMap.set(arc.to_region, {
        name: arc.to_region,
        lat: arc.to_coords[0],
        lng: arc.to_coords[1],
        count: arc.count,
      });
    }
  }

  const allPins = Array.from(pinMap.values()).sort((a, b) => b.count - a.count);
  return {
    allPins,
    labeledPins: allPins.slice(0, maxLabels),
  };
}

