import { formatUnits, parseUnits } from "viem";

export function fmtUnits(v: bigint | undefined, decimals: number, max = 6) {
  if (v == null) return "–";
  const s = formatUnits(v, decimals);
  const [i, f = ""] = s.split(".");
  const ff = f.slice(0, max).replace(/0+$/, "");
  const ii = Number(i).toLocaleString("en-US");
  if (ff === "" && v > 0n && i === "0") return `<0.${"0".repeat(max - 1)}1`;
  return ff ? `${ii}.${ff}` : ii;
}

export function tryParseUnits(s: string, decimals: number): bigint | null {
  try {
    if (!s || !/^\d*\.?\d*$/.test(s.trim())) return null;
    return parseUnits(s.trim(), decimals);
  } catch {
    return null;
  }
}

export const fmtUsd = (n: number | null | undefined) =>
  n == null
    ? "–"
    : n >= 1
      ? `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : n >= 0.01
        ? `$${n.toPrecision(3)}`
        : n > 0
          ? "<$0.01"
          : "$0";
export const fmtPct = (bps: number | null | undefined) => (bps == null ? "–" : `${(bps / 100).toFixed(2)}%`);
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function timeLeft(deadline: number, now = Date.now() / 1000) {
  const s = deadline - now;
  if (s <= 0) return "closed";
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d > 0 ? `${d}d ${h}h left` : h > 0 ? `${h}h ${m}m left` : `${m}m left`;
}

export const STATUS = ["Open", "Ready to cook", "Cooked", "Expired"] as const;
