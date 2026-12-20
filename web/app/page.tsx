"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Address } from "viem";
import { usePotCount, usePotsPage, useTokenMeta } from "@/lib/hooks";
import { POTLUCK } from "@/lib/chain";
import { fmtUnits, short, timeLeft } from "@/lib/format";
import { Badge, FillBar } from "@/components/ui";

const PAGE = 50n;

export default function PotsPage() {
  const count = usePotCount();
  const total = count.data ?? 0n;
  const start = total > PAGE ? total - PAGE : 0n;
  const page = usePotsPage(start, PAGE, total > 0n);
  const pots = useMemo(() => [...(page.data ?? [])].reverse(), [page.data]);
  const tokens = useMemo(() => [...new Set(pots.flatMap((p) => p.assets))] as Address[], [pots]);
  const { meta } = useTokenMeta(tokens);
  const sym = (a: string) => meta.find((m) => m.address === a);
  const [filter, setFilter] = useState<"all" | "open" | "cooked" | "expired">("all");
  const shown = pots.filter((p) =>
    filter === "all" ? true : filter === "open" ? p.status <= 1 : filter === "cooked" ? p.status === 2 : p.status === 3,
  );

  return (
    <div className="page">
      <section className="hero">
        <h1>Bring a dish, leave with a share of the whole meal.</h1>
        <p>
          Many people each bring <b>one</b> token. When every dish is in, anyone can cook the pot into a real Montra
          composite, and everyone who brought something walks away with shares of the whole basket. No swaps, no
          slippage, no oracle: composites mint in kind.
        </p>
        <div className="row">
          <Link className="btn" href="/open">
            Open a pot
          </Link>
          <Link className="btn ghost" href="/how">
            How it works
          </Link>
        </div>
      </section>

      <div className="row between">
        <h2>Pots {total > 0n && <span className="muted">({total.toString()})</span>}</h2>
        <div className="seg">
          {(["all", "open", "cooked", "expired"] as const).map((f) => (
            <button key={f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>
              {f}
            </button>
          ))}
        </div>
      </div>

      {POTLUCK === "0x0000000000000000000000000000000000000000" && (
        <p className="warnbox">NEXT_PUBLIC_POTLUCK_ADDRESS is not set.</p>
      )}
      {count.isLoading && <p className="muted">Loading pots…</p>}
      {count.error && <p className="warnbox">Could not read the Potluck contract: {count.error.message.split("\n")[0]}</p>}
      {count.isSuccess && total === 0n && <p className="muted">No pots yet. Open the first one.</p>}

      <div className="grid">
        {shown.map((p) => (
          <Link key={p.id.toString()} href={`/pot/${p.id}`} className="card pot-card" data-testid="pot-card">
            <div className="row between">
              <div>
                <div className="pot-name">{p.name}</div>
                <div className="muted small">
                  ${p.symbol} · pot #{p.id.toString()} · by {short(p.organizer)}
                </div>
              </div>
              <Badge status={p.status} />
            </div>
            <div className="legs-mini">
              {p.assets.map((a, i) => {
                const m = sym(a);
                return (
                  <FillBar
                    key={a}
                    filled={p.filled[i]}
                    target={p.targets[i]}
                    label={
                      <>
                        <b>{m?.symbol ?? short(a)}</b>{" "}
                        <span className="muted">
                          {fmtUnits(p.filled[i], m?.decimals ?? 18, 4)} / {fmtUnits(p.targets[i], m?.decimals ?? 18, 4)} ·{" "}
                          {(Number(p.weightsBps[i]) / 100).toFixed(2)}%
                        </span>
                      </>
                    }
                  />
                );
              })}
            </div>
            <div className="row between small muted">
              <span>
                {p.contributors.toString()} contributor{p.contributors === 1n ? "" : "s"}
              </span>
              <span>{p.status === 2 ? "cooked" : p.status === 3 ? "deadline passed" : timeLeft(Number(p.deadline))}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
