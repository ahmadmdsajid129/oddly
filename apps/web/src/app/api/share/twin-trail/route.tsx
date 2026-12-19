import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";
import { brandSvg, colors } from "@oddly/ui-tokens";

export const runtime = "edge";

/**
 * NX-18: Shareable Twin-Trail Card (Alias-Only, Zero PII).
 * GET /api/share/twin-trail?alias=OddTraveler&days=7&regions=3
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const alias = (searchParams.get("alias") || "OmeTwin Player").slice(0, 32);
  const days = Math.max(0, Number(searchParams.get("days") || "0") || 0);
  const regions = Math.max(0, Number(searchParams.get("regions") || "0") || 0);

  return new ImageResponse(
    <div
      style={{
        width: "1200px",
        height: "630px",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "56px",
        backgroundColor: colors.cream,
        color: colors.ink,
        border: `8px solid ${colors.ink}`,
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div
          style={{
            padding: "10px 24px",
            borderRadius: "999px",
            backgroundColor: colors.lavender,
            border: `3px solid ${colors.ink}`,
            fontSize: "24px",
            fontWeight: 800,
          }}
        >
          TWIN TRAIL
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            fontSize: "24px",
            fontWeight: 700,
            color: colors.ink,
          }}
        >
          <img
            src={`data:image/svg+xml;base64,${btoa(brandSvg())}`}
            width={36}
            height={36}
            alt=""
          />
          OmeTwin
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        <div style={{ fontSize: "58px", fontWeight: 900 }}>{alias}</div>
        <div style={{ fontSize: "30px", color: colors.muted, fontWeight: 600 }}>
          {`${days} sealed days played · ${regions} global regions twinned`}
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
            backgroundColor: colors.mint,
            border: `3px solid ${colors.ink}`,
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
            backgroundColor: colors.sun,
            border: `3px solid ${colors.ink}`,
            fontSize: "22px",
            fontWeight: 800,
          }}
        >
          Locks at 07:00 IST
        </div>
      </div>
    </div>,
    { width: 1200, height: 630 }
  );
}
