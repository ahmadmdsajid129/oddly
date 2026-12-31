import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/lib/auth";

const ADMIN_COOKIE_NAME = "oddly_admin_at";

async function proxyToApi(
  req: NextRequest,
  context: { params: { path: string[] } }
) {
  const apiBase = (process.env.API_URL || "http://localhost:4000").replace(/\/+$/, "");
  const segments = context.params.path || [];
  const joinedPath = segments.join("/");
  const upstreamPath = req.method === "GET" && joinedPath === "health" ? "/health" : `/v1/${joinedPath}`;
  const targetUrl = `${apiBase}${upstreamPath}${req.nextUrl.search}`;

  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const session = verifyAdminSession(token);
  if (segments[0] === "admin" && (segments[1] === "qa" || segments[1] === "studio" || segments[1] === "coincidence" || segments[1] === "content-engagement")) {
    if (!session || !["admin","owner"].includes(session.role)) {
      return NextResponse.json({message:"Owner or admin sign-in required."},{status:403});
    }
    if (!process.env.ADMIN_OPS_SECRET || !process.env.API_URL) {
      return NextResponse.json({message:"Configure the private admin API connection."},{status:503});
    }
    if (req.method !== "GET" && req.headers.get("origin") !== req.nextUrl.origin) {
      return NextResponse.json({message:"Open this tool from Mission Control."},{status:403});
    }
  }

  if (segments[0] === "admin" && !session) {
    return NextResponse.json(
      { ok: false, error: "UNAUTHORIZED", message: "Admin sign-in required." },
      { status: 401 }
    );
  }

  const headers = new Headers();
  const contentType = req.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);

  if (session) {
    headers.set("x-admin-id", session.email);
    headers.set("x-admin-role", session.role);
    if (process.env.ADMIN_OPS_SECRET) {
      headers.set("x-admin-secret", process.env.ADMIN_OPS_SECRET);
    }
  }

  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const body = hasBody ? await req.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body,
      cache: "no-store",
    });

    const text = await upstream.text();
    const resHeaders = new Headers();
    const upstreamCt = upstream.headers.get("content-type");
    if (upstreamCt) resHeaders.set("content-type", upstreamCt);

    return new NextResponse(text, {
      status: upstream.status,
      headers: resHeaders,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: "UPSTREAM_UNREACHABLE",
        message: err instanceof Error ? err.message : "Failed to reach API",
      },
      { status: 502 }
    );
  }
}

export const GET = proxyToApi;
export const POST = proxyToApi;
export const PUT = proxyToApi;
export const PATCH = proxyToApi;
export const DELETE = proxyToApi;

