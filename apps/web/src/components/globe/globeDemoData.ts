/**
 * @file globeDemoData.ts
 * @package @oddly/web
 *
 * Dev-only demo dataset used ONLY when NEXT_PUBLIC_GLOBE_DEMO === "1".
 * Never imported or rendered in production when the flag is off.
 */

import type { GlobeArc, UserOrbitLine } from "@oddly/api-client";

export interface DemoTwinReveal {
  alias: string;
  similarity: number;
  twinRegion: string | null;
  twinCoords: [number, number] | null;
  meCoords: [number, number] | null;
}

export const DEMO_ARCS: GlobeArc[] = [
  { id: "demo-1", from_region: "South Asia", from_coords: [19.08, 72.88], to_region: "Western Europe", to_coords: [52.52, 13.41], count: 142 },
  { id: "demo-2", from_region: "South Asia", from_coords: [19.08, 72.88], to_region: "Southeast Asia", to_coords: [1.35, 103.82], count: 118 },
  { id: "demo-3", from_region: "North America East", from_coords: [40.71, -74.01], to_region: "UK & Ireland", to_coords: [51.51, -0.13], count: 96 },
  { id: "demo-4", from_region: "East Asia", from_coords: [35.68, 139.65], to_region: "North America West", to_coords: [37.77, -122.42], count: 84 },
  { id: "demo-5", from_region: "Southeast Asia", from_coords: [1.35, 103.82], to_region: "Oceania", to_coords: [-33.87, 151.21], count: 72 },
  { id: "demo-6", from_region: "South America", from_coords: [-23.55, -46.63], to_region: "Southern Europe", to_coords: [40.42, -3.7], count: 64 },
  { id: "demo-7", from_region: "Middle East", from_coords: [25.2, 55.27], to_region: "South Asia", to_coords: [19.08, 72.88], count: 59 },
  { id: "demo-8", from_region: "East Africa", from_coords: [-1.29, 36.82], to_region: "Western Europe", to_coords: [52.52, 13.41], count: 47 },
  { id: "demo-9", from_region: "Nordics", from_coords: [59.33, 18.07], to_region: "North America East", to_coords: [40.71, -74.01], count: 39 },
  { id: "demo-10", from_region: "East Asia", from_coords: [35.68, 139.65], to_region: "Oceania", to_coords: [-33.87, 151.21], count: 31 },
];

export const DEMO_USER_ORBITS: UserOrbitLine[] = [
  {
    orbit_id: "demo-orbit-1",
    partner_region: "Western Europe",
    partner_coords: [52.52, 13.41],
    user_coords: [19.08, 72.88],
  },
  {
    orbit_id: "demo-orbit-2",
    partner_region: "East Asia",
    partner_coords: [35.68, 139.65],
    user_coords: [19.08, 72.88],
  },
];

export const DEMO_TWIN_REVEAL: DemoTwinReveal = {
  alias: "Mint-Otter-19",
  similarity: 0.89,
  twinRegion: "Western Europe",
  twinCoords: [52.52, 13.41],
  meCoords: [19.08, 72.88],
};

