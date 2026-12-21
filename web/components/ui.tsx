"use client";
import { useAccount } from "wagmi";
import { elysium, txUrl } from "@/lib/chain";
import type { TxState } from "@/lib/tx";
import type { ReactNode } from "react";

// ---------- token identity ----------

const KNOWN: Record<string, [string, string]> = {
  WHYPE: ["#2dd4bf", "#0f766e"],
  HYPE: ["#2dd4bf", "#0f766e"],
  wNVDAx: ["#84cc16", "#3f6212"],
  wSPYx: ["#60a5fa", "#1e3a8a"],
  wQQQx: ["#a78bfa", "#4c1d95"],
  MONTRA: ["#e5e7eb", "#4b5563"],
  KNTQ: ["#38bdf8", "#075985"],
};

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/// A token's two colours: fixed for the common Elysium tokens, otherwise derived from its address.
export function tokenColors(symbol: string, address: string): [string, string] {
  if (KNOWN[symbol]) return KNOWN[symbol];
  const h = hash(address.toLowerCase()) % 360;
  return [`hsl(${h} 75% 62%)`, `hsl(${(h + 28) % 360} 70% 30%)`];
}
export const tokenColor = (symbol: string, address: string) => tokenColors(symbol, address)[0];

function initials(symbol: string, size: number) {
  const s = (symbol.replace(/^w(?=[A-Z])/, "").replace(/x$/, "").replace(/[^A-Za-z0-9]/g, "") || symbol).toUpperCase();
  return s.slice(0, size >= 30 && s.length === 3 ? 3 : 2);
}

export function TokenIcon({ symbol, address, size = 24 }: { symbol: string; address: string; size?: number }) {
  const [a, b] = tokenColors(symbol, address);
  return (
    <span
      className="tok"
      title={`${symbol} · ${address}`}
      style={{ width: size, height: size, background: `linear-gradient(145deg, ${a}, ${b})`, fontSize: Math.max(7.5, size * 0.34) }}
    >
      {initials(symbol, size)}
    </span>
  );
}

export function TokenStack({ tokens, size = 24, max = 5 }: { tokens: { symbol: string; address: string }[]; size?: number; max?: number }) {
  return (
    <span className="stack">
      {tokens.slice(0, max).map((t) => (
        <TokenIcon key={t.address} symbol={t.symbol} address={t.address} size={size} />
      ))}
      {tokens.length > max && <span className="more">+{tokens.length - max}</span>}
    </span>
  );
}

export function Avatar({ address, size = 24 }: { address: string; size?: number }) {
  const h = hash(address.toLowerCase());
  const a = h % 360, b = (h >> 9) % 360;
  return <span className="avatar" style={{ width: size, height: size, background: `conic-gradient(from ${h % 360}deg, hsl(${a} 70% 55%), hsl(${b} 70% 45%), hsl(${a} 70% 55%))` }} />;
}

/// The recipe's split between its legs, as one stacked bar with a legend.
export function AllocBar({ legs, legend = true }: { legs: { symbol: string; address: string; bps: number }[]; legend?: boolean }) {
  return (
    <div>
      <div className="alloc">
        {legs.map((l) => (
          <span key={l.address} title={`${l.symbol} ${(l.bps / 100).toFixed(2)}%`} style={{ width: `${l.bps / 100}%`, background: tokenColor(l.symbol, l.address) }} />
        ))}
      </div>
      {legend && (
        <div className="legend">
          {legs.map((l) => (
            <span key={l.address}>
              <i style={{ background: tokenColor(l.symbol, l.address) }} />
              {l.symbol} <b>{(l.bps / 100).toFixed(2)}%</b>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- status ----------

export function FillBar({ filled, target, label }: { filled: bigint; target: bigint; label?: ReactNode }) {
  const pct = target === 0n ? 0 : Number((filled * 10_000n) / target) / 100;
  return (
    <div className="fill">
      {label && <div className="fill-label">{label}</div>}
      <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={`bar-in ${pct >= 100 ? "full" : ""}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <div className="fill-pct">{pct.toFixed(pct >= 100 || pct === 0 ? 0 : 1)}%</div>
    </div>
  );
}

export function Bar({ pct }: { pct: number }) {
  return (
    <div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={`bar-in ${pct >= 100 ? "full" : ""}`} style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  );
}

export function Badge({ status }: { status: number }) {
  const names = ["Open", "Ready to cook", "Cooked", "Expired"];
  const cls = ["open", "ready", "cooked", "expired"][status] ?? "open";
  const dot = ["dot ember pulse", "dot pulse", "dot ember", "dot red"][status] ?? "dot grey";
  return (
    <span className={`badge ${cls}`}>
      <span className={dot} style={status === 0 ? { background: "var(--amber)" } : undefined} />
      {names[status] ?? "?"}
    </span>
  );
}

export function TxStatus({ s }: { s: TxState }) {
  if (s.status === "idle") return null;
  return (
    <div className={`txs ${s.status}`} data-testid="tx-status">
      {s.status === "signing" && "Confirm in your wallet…"}
      {s.status === "pending" && "Waiting for the block…"}
      {s.status === "done" && "Done."}
      {s.status === "error" && <>Failed: {s.error}</>}
      {s.hash && (
        <a href={txUrl(s.hash)} target="_blank" rel="noreferrer">
          view tx ↗
        </a>
      )}
    </div>
  );
}

/// Renders children only when a wallet is connected to Elysium; otherwise says what is missing.
export function NeedsWallet({ children }: { children: ReactNode }) {
  const { isConnected, chainId } = useAccount();
  if (!isConnected) return <div className="inset muted small" style={{ textAlign: "center" }}>Connect a wallet to take part.</div>;
  if (chainId !== elysium.id) return <div className="note">Switch your wallet to Elysium (chain 99901).</div>;
  return <>{children}</>;
}

export { Icon, Logo } from "./icons";
