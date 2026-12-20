// Proxies GETs to Montra's public API so the browser never depends on its CORS policy. Only a few read-only routes
// pass, and only with address-shaped or fixed path parts.
import { NextResponse } from "next/server";

const UPSTREAM = "https://api.montramarkets.xyz/api";
const ALLOWED = [
  /^composites\/assets$/,
  /^composites\/config$/,
  /^composites$/,
  /^composites\/0x[0-9a-f]{40}$/,
  /^composites\/0x[0-9a-f]{40}\/holders$/,
];

export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const p = path.join("/").toLowerCase();
  if (!ALLOWED.some((r) => r.test(p))) return NextResponse.json({ error: "not proxied" }, { status: 404 });
  const qs = new URL(req.url).search;
  try {
    const r = await fetch(`${UPSTREAM}/${p}${qs}`, { next: { revalidate: 20 }, headers: { accept: "application/json" } });
    const body = await r.text();
    return new NextResponse(body, {
      status: r.status,
      headers: { "content-type": "application/json", "cache-control": "public, s-maxage=20, stale-while-revalidate=60" },
    });
  } catch (e) {
    return NextResponse.json({ error: "upstream unavailable" }, { status: 502 });
  }
}
