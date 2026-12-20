// The live fairness check: each leg's share of the recipe's value at Montra's prices, against the weight the
// organiser gave it. Nothing here is on chain: Potluck reads no price, and joining a pot is consent to its weights.
import { formatUnits } from "viem";
import { STALE_MS, type MontraAsset } from "./montra";

export const TOLERANCE_BPS = 300; // ±3 percentage points

export type LegFairness = {
  usd: number | null; // the leg's target at its price
  valueBps: number | null; // its share of the priced total
  deltaBps: number | null; // valueBps − weightBps
  flags: string[];
};

export function fairness(
  legs: { target: bigint; decimals: number; weightBps: number; price?: MontraAsset }[],
  now = Date.now(),
): { legs: LegFairness[]; totalUsd: number | null; ok: boolean; complete: boolean } {
  const usd = legs.map((l) => {
    const p = l.price;
    if (!p || p.usd == null) return null;
    if (p.usdAt != null && now - p.usdAt > STALE_MS) return null;
    return Number(formatUnits(l.target, l.decimals)) * p.usd;
  });
  const complete = usd.every((u) => u != null);
  const total = complete ? usd.reduce<number>((s, u) => s + (u as number), 0) : null;
  const out = legs.map((l, i): LegFairness => {
    const flags: string[] = [];
    const p = l.price;
    if (!p) flags.push("unknown to Montra: no price");
    else if (p.usd == null) flags.push("unpriced");
    else if (p.usdAt != null && now - p.usdAt > STALE_MS) flags.push("price stale");
    if (p && !p.trusted) flags.push(p.launch ? "launch token: priced from its pool (untrusted)" : "untrusted price");
    if (p?.blocked) flags.push("blocked by Montra");
    const u = usd[i];
    const valueBps = total && u != null ? Math.round((u / total) * 10_000) : null;
    const deltaBps = valueBps == null ? null : valueBps - l.weightBps;
    if (deltaBps != null && Math.abs(deltaBps) > TOLERANCE_BPS)
      flags.push(deltaBps > 0 ? "under-weighted: brings more value than its weight" : "over-weighted: brings less value than its weight");
    return { usd: u, valueBps, deltaBps, flags };
  });
  const ok = complete && out.every((l) => l.flags.length === 0);
  return { legs: out, totalUsd: total, ok, complete };
}

/// Weights proportional to value, in bps summing to exactly 10,000 (largest remainder), each at least 1.
export function suggestWeights(usd: (number | null)[]): number[] | null {
  if (usd.length === 0 || usd.some((u) => u == null || !(u > 0))) return null;
  const total = usd.reduce<number>((s, u) => s + (u as number), 0);
  const raw = usd.map((u) => ((u as number) / total) * 10_000);
  const w = raw.map((r) => Math.max(1, Math.floor(r)));
  let diff = 10_000 - w.reduce((s, x) => s + x, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; diff !== 0 && k < order.length * 4; k++) {
    const i = order[k % order.length][1];
    if (diff > 0) { w[i]++; diff--; } else if (w[i] > 1) { w[i]--; diff++; }
  }
  return w;
}
