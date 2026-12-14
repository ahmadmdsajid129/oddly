import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

export const runtime = "edge";

/**
 * NX-18: Shareable Twin-Trail Card (Alias-Only, Zero PII).
 * GET /api/share/twin-trail?alias=OddTraveler&days=7&regions=3
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const alias = (searchParams.get("alias") || "Oddly Player").slice(0, 32);
  const days = Math.max(0, Number(searchParams.get("days") || "0") || 0);
  const regions = Math.max(0, Number(searchParams.get("regions") || "0") || 0);

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px",
          backgroundColor: "#FFF8F0",
          color: "#14123A",
          border: "8px solid #14123A",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div
            style={{
              padding: "10px 24px",
              borderRadius: "999px",
              backgroundColor: "#EEEAFE",
              border: "3px solid #14123A",
              fontSize: "24px",
              fontWeight: 800,
            }}
          >
            ODDLY TWIN TRAIL
          </div>
          <div style={{ fontSize: "24px", fontWeight: 700, color: "#6C4CF1" }}>
            oddly.app
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div style={{ fontSize: "58px", fontWeight: 900 }}>{alias}</div>
          <div style={{ fontSize: "30px", color: "#5B5780", fontWeight: 600 }}>
            {days} sealed days played • {regions} global regions twinned (k &ge; 20)
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "16px",
          }}
        >
          <div
            style={{
              padding: "12px 24px",
              borderRadius: "16px",
              backgroundColor: "#3DDBB0",
              border: "3px solid #14123A",
              fontSize: "22px",
              fontWeight: 800,
            }}
          >
            5 Daily Instincts
          </div>
          <div
            style={{
              padding: "12px 24px",
              borderRadius: "16px",
              backgroundColor: "#FFD23F",
              border: "3px solid #14123A",
              fontSize: "22px",
              fontWeight: 800,
            }}
          >
            Locks at 07:00 IST
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}

