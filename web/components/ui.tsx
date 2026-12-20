"use client";
import { useAccount } from "wagmi";
import { elysium, txUrl } from "@/lib/chain";
import type { TxState } from "@/lib/tx";
import type { ReactNode } from "react";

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

export function TxStatus({ s }: { s: TxState }) {
  if (s.status === "idle") return null;
  return (
    <div className={`txs ${s.status}`} data-testid="tx-status">
      {s.status === "signing" && "Confirm in your wallet…"}
      {s.status === "pending" && "Waiting for the block…"}
      {s.status === "done" && "Done."}
      {s.status === "error" && <>Failed: {s.error}</>}
      {s.hash && (
        <>
          {" "}
          <a href={txUrl(s.hash)} target="_blank" rel="noreferrer">
            view tx ↗
          </a>
        </>
      )}
    </div>
  );
}

/// Renders children only when a wallet is connected to Elysium; otherwise says what is missing.
export function NeedsWallet({ children }: { children: ReactNode }) {
  const { isConnected, chainId } = useAccount();
  if (!isConnected) return <p className="muted">Connect a wallet to take part.</p>;
  if (chainId !== elysium.id) return <p className="muted">Switch your wallet to Elysium (chain 99901).</p>;
  return <>{children}</>;
}

export function Badge({ status }: { status: number }) {
  const names = ["Open", "Ready to cook", "Cooked", "Expired"];
  const cls = ["open", "ready", "cooked", "expired"][status] ?? "open";
  return <span className={`badge ${cls}`}>{names[status] ?? "?"}</span>;
}
