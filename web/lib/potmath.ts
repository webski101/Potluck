import { formatUnits } from "viem";
import type { MontraAsset } from "./montra";
import { priceOf } from "./montra";

type PotLike = { assets: readonly string[]; targets: readonly bigint[]; filled: readonly bigint[]; weightsBps: readonly bigint[] };

/// How full a pot is, by weight: Σ weight × min(1, filled / target), in percent.
export function fillPct(p: PotLike) {
  let s = 0;
  p.assets.forEach((_, i) => {
    const t = p.targets[i];
    const f = t === 0n ? 0 : Math.min(1, Number((p.filled[i] * 1_000_000n) / t) / 1_000_000);
    s += f * Number(p.weightsBps[i]);
  });
  return s / 100;
}

/// The recipe's value at Montra's prices (null if any leg is unpriced).
export function recipeUsd(p: PotLike, decimals: (a: string) => number, assets: MontraAsset[] | undefined) {
  let total = 0;
  for (let i = 0; i < p.assets.length; i++) {
    const px = priceOf(assets, p.assets[i]);
    if (!px || px.usd == null) return null;
    total += Number(formatUnits(p.targets[i], decimals(p.assets[i]))) * px.usd;
  }
  return total;
}
