// Montra's public API, read through our own /api/montra proxy. Display only: every address we send value to is read
// from the chain.
import type { Address } from "viem";

export type Hop = {
  kind: string;
  poolId: string;
  currency0: Address;
  currency1: Address;
  fee: number;
  tickSpacing: number;
  hooks: Address;
};
export type MontraAsset = {
  address: Address;
  symbol: string;
  name: string | null;
  decimals: number;
  kind: string; // wrapped | quote | launch | composite | token
  usd: number | null;
  usdBasis: string | null;
  usdAt: number | null; // ms
  trusted: boolean;
  rewardAsset: Address | null;
  launch: boolean;
  route: { hops: Hop[] } | null;
  blocked: unknown | null;
};

export type CompositeDetail = {
  address: Address;
  name: string;
  symbol: string;
  holders: number;
  value: { usd: number | null; hype: string | null; trusted: boolean; unpriced: Address[]; stale: Address[] } | null;
  recipe: (MontraAsset & { weightBps: number | null; perShare: string })[];
  hypeUsd: number | null;
};

export const STALE_MS = 10 * 60 * 1000;

export async function fetchAssets(): Promise<MontraAsset[]> {
  const r = await fetch("/api/montra/composites/assets");
  if (!r.ok) throw new Error(`assets ${r.status}`);
  const j = await r.json();
  return (j.assets ?? []).map((a: MontraAsset) => ({ ...a, address: a.address.toLowerCase() as Address }));
}

export async function fetchComposite(address: string): Promise<CompositeDetail | null> {
  const r = await fetch(`/api/montra/composites/${address.toLowerCase()}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`composite ${r.status}`);
  return r.json();
}

export function priceOf(assets: MontraAsset[] | undefined, token: string) {
  return assets?.find((a) => a.address === token.toLowerCase());
}
