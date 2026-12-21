"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { Address } from "viem";
import { useMontraAssets, usePotCount, usePotsPage, useTokenMeta } from "@/lib/hooks";
import { POTLUCK } from "@/lib/chain";
import { fmtUnits, fmtUsd, short, timeLeft } from "@/lib/format";
import { fillPct, recipeUsd } from "@/lib/potmath";
import { AllocBar, Badge, Bar, Icon, TokenIcon, TokenStack } from "@/components/ui";

const PAGE = 50n;
type Filter = "all" | "open" | "cooked" | "expired";

export default function PotsPage() {
  const router = useRouter();
  const count = usePotCount();
  const total = count.data ?? 0n;
  const start = total > PAGE ? total - PAGE : 0n;
  const page = usePotsPage(start, PAGE, total > 0n);
  const pots = useMemo(() => [...(page.data ?? [])].reverse(), [page.data]);
  const tokens = useMemo(() => [...new Set(pots.flatMap((p) => p.assets))] as Address[], [pots]);
  const { meta } = useTokenMeta(tokens);
  const assets = useMontraAssets();
  const metaOf = (a: string) => meta.find((m) => m.address === a);
  const dec = (a: string) => metaOf(a)?.decimals ?? 18;
  const tok = (a: string) => ({ address: a, symbol: metaOf(a)?.symbol ?? "?" });

  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const match = (p: (typeof pots)[number]) => {
    const s = q.trim().toLowerCase().replace(/^#/, "");
    if (!s) return true;
    return p.name.toLowerCase().includes(s) || p.symbol.toLowerCase().includes(s) || p.id.toString() === s ||
      p.assets.some((a) => (metaOf(a)?.symbol ?? "").toLowerCase().includes(s));
  };
  const inFilter = (p: (typeof pots)[number], f: Filter) =>
    f === "all" ? true : f === "open" ? p.status <= 1 : f === "cooked" ? p.status === 2 : p.status === 3;
  const shown = pots.filter((p) => inFilter(p, filter) && match(p));

  const cooked = pots.filter((p) => p.status === 2);
  const contributors = pots.reduce((s, p) => s + Number(p.contributors), 0);
  const cookedUsd = cooked.reduce<number | null>((s, p) => {
    const v = recipeUsd(p, dec, assets.data);
    return s == null || v == null ? s : s + v;
  }, 0);
  const featured = pots.find((p) => p.status <= 1) ?? [...cooked].sort((a, b) => b.assets.length - a.assets.length)[0];
  const loading = count.isLoading || (total > 0n && page.isLoading);

  return (
    <div className="page" style={{ gap: 36 }}>
      <section className="hero">
        <div>
          <span className="eyebrow">
            <span className="dot pulse" /> Live on <b>Elysium</b> · built on Montra composites
          </span>
          <h1>
            Everyone brings one token.{" "}
            <br />
            <span className="em">Everyone owns the basket.</span>
          </h1>
          <p className="lede">
            Open a pot with a recipe. People each bring <b>one</b> ingredient. When every leg is full, anyone cooks it
            into a <b>real Montra composite</b> in one transaction, and the shares are split by what each person brought.
            No swaps. No oracle. No vault.
          </p>
          <div className="ctas">
            <Link className="btn big glow" href="/open">
              {Icon.plus} Open a pot
            </Link>
            <a className="btn big ghost" href="#pots">
              Browse pots
            </a>
          </div>
          <div className="proof">
            <span>{Icon.shield} No admin, no fee, no upgrade</span>
            <span>{Icon.check} Verified contract</span>
            <span>{Icon.bolt} Mints in kind via factory.create</span>
          </div>
        </div>

        <div className="card flush feat hl">
          {featured ? (
            <>
              <div className="card-h">
                <div className="feat-title">
                  <TokenStack tokens={featured.assets.map(tok)} size={30} max={4} />
                  <div className="col" style={{ gap: 0, minWidth: 0 }}>
                    <span className="xs dim">{featured.status <= 1 ? "Filling now" : "Latest cooked"} · pot #{featured.id.toString()}</span>
                    <span className="nm">{featured.name} <span className="mono xs muted">${featured.symbol}</span></span>
                  </div>
                </div>
                <div className="col" style={{ alignItems: "flex-end", gap: 2 }}>
                  <span className="xs dim">Recipe value</span>
                  <span className="num" style={{ fontSize: 20, fontWeight: 600 }}>{fmtUsd(recipeUsd(featured, dec, assets.data))}</span>
                </div>
              </div>
              <div style={{ padding: "16px 20px 4px" }}>
                <AllocBar legs={featured.assets.map((a, i) => ({ ...tok(a), bps: Number(featured.weightsBps[i]) }))} legend={false} />
              </div>
              <div className="feat-legs">
                {featured.assets.map((a, i) => {
                  const t = featured.targets[i], f = featured.filled[i];
                  const pct = t === 0n ? 0 : Number((f * 10_000n) / t) / 100;
                  return (
                    <div className="feat-leg" key={a}>
                      <span className="tokname">
                        <TokenIcon {...tok(a)} size={22} />
                        <span className="col" style={{ gap: 0 }}>
                          <b className="small">{tok(a).symbol}</b>
                          <span className="xs dim mono">{fmtUnits(t, dec(a), 5)}</span>
                        </span>
                      </span>
                      <Bar pct={pct} />
                      <span className="mono xs muted" style={{ textAlign: "right" }}>{(Number(featured.weightsBps[i]) / 100).toFixed(1)}%</span>
                    </div>
                  );
                })}
              </div>
              <div className="feat-foot">
                <span className="row tight">
                  <Badge status={featured.status} />
                  <span className="muted">{featured.contributors.toString()} contributors</span>
                </span>
                <Link className="link row tight" href={`/pot/${featured.id}`}>
                  View pot {Icon.arrow}
                </Link>
              </div>
            </>
          ) : (
            <div className="card-b col" style={{ gap: 12 }}>
              {loading ? <><div className="skel" style={{ width: "50%" }} /><div className="skel" /><div className="skel" /><div className="skel" style={{ width: "70%" }} /></> : (
                <div className="empty"><div className="big">No pots yet</div>Open the first one.</div>
              )}
            </div>
          )}
        </div>
      </section>

      <section className="stats">
        <div className="stat">
          <span className="k">Pots opened</span>
          <span className="v">{count.isSuccess ? total.toString() : "–"}</span>
          <span className="s">on Potluck {short(POTLUCK)}</span>
        </div>
        <div className="stat">
          <span className="k">Composites cooked</span>
          <span className="v">{page.isSuccess ? cooked.length : "–"}</span>
          <span className="s">real Montra composites</span>
        </div>
        <div className="stat">
          <span className="k">Contributors</span>
          <span className="v">{page.isSuccess ? contributors : "–"}</span>
          <span className="s">wallets that brought a dish</span>
        </div>
        <div className="stat">
          <span className="k">Value cooked</span>
          <span className="v">{page.isSuccess && cookedUsd != null ? fmtUsd(cookedUsd) : "–"}</span>
          <span className="s">at Montra&apos;s prices now</span>
        </div>
      </section>

      <section className="col" style={{ gap: 14 }} id="pots">
        <div className="section-h">
          <div>
            <h2>Pots</h2>
            <div className="sub">Bring a token to an open pot, or claim your slice of a cooked one.</div>
          </div>
          <div className="row">
            <label className="search">
              {Icon.search}
              <input placeholder="Search name, token or #id" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search pots" />
            </label>
            <div className="seg">
              {(["all", "open", "cooked", "expired"] as const).map((f) => (
                <button key={f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>
                  {f}
                  <span className="ct">{pots.filter((p) => inFilter(p, f)).length}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {POTLUCK === "0x0000000000000000000000000000000000000000" && <p className="warnbox">NEXT_PUBLIC_POTLUCK_ADDRESS is not set.</p>}
        {count.error && <p className="warnbox">Could not read the Potluck contract: {count.error.message.split("\n")[0]}</p>}

        <div className="card flush">
          <div className="scroll-x">
            <table className="tbl rows">
              <thead>
                <tr>
                  <th>Pot</th>
                  <th className="hide-sm">Recipe</th>
                  <th className="r">Value</th>
                  <th className="hide-sm" style={{ width: 180 }}>Filled</th>
                  <th className="r hide-sm">Contributors</th>
                  <th>Status</th>
                  <th className="r hide-sm">Ends</th>
                </tr>
              </thead>
              <tbody>
                {loading &&
                  [0, 1, 2].map((k) => (
                    <tr key={k}>
                      {[160, 120, 60, 140, 40, 80, 60].map((w, j) => (
                        <td key={j} className={j === 1 || j === 3 || j === 4 || j === 6 ? "hide-sm" : ""}><div className="skel" style={{ width: w }} /></td>
                      ))}
                    </tr>
                  ))}
                {shown.map((p) => {
                  const pct = fillPct(p);
                  const href = `/pot/${p.id}`;
                  return (
                    <tr key={p.id.toString()} className="potrow" onClick={() => router.push(href)}>
                      <td>
                        <Link href={href} className="tokname" data-testid="pot-card" onClick={(e) => e.stopPropagation()}>
                          <TokenStack tokens={p.assets.map(tok)} size={26} max={3} />
                          <span className="col" style={{ gap: 1, minWidth: 0 }}>
                            <span className="nm">{p.name}</span>
                            <span className="sub">${p.symbol} · #{p.id.toString()}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="hide-sm">
                        <div className="row tight" style={{ maxWidth: 260 }}>
                          {p.assets.slice(0, 4).map((a, i) => (
                            <span key={a} className="chip">
                              <TokenIcon {...tok(a)} size={16} />
                              {tok(a).symbol}
                              <span className="mono dim">{(Number(p.weightsBps[i]) / 100).toFixed(0)}%</span>
                            </span>
                          ))}
                          {p.assets.length > 4 && <span className="chip dim">+{p.assets.length - 4}</span>}
                        </div>
                      </td>
                      <td className="r num">{fmtUsd(recipeUsd(p, dec, assets.data))}</td>
                      <td className="hide-sm">
                        <div className="row" style={{ flexWrap: "nowrap", gap: 10 }}>
                          <div className="grow"><Bar pct={pct} /></div>
                          <span className="mono xs muted" style={{ width: 40, textAlign: "right" }}>{pct.toFixed(pct >= 100 ? 0 : 1)}%</span>
                        </div>
                      </td>
                      <td className="r num hide-sm">{p.contributors.toString()}</td>
                      <td><Badge status={p.status} /></td>
                      <td className="r mono small muted hide-sm">
                        {p.status === 2 ? "—" : p.status === 3 ? "passed" : timeLeft(Number(p.deadline)).replace(" left", "")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!loading && count.isSuccess && shown.length === 0 && (
            <div className="empty">
              <div className="big">{total === 0n ? "No pots yet" : "No pots match"}</div>
              {total === 0n ? <Link className="link" href="/open">Open the first one →</Link> : "Try another filter or search."}
            </div>
          )}
        </div>
      </section>

      <section className="steps">
        {[
          [Icon.pot, "Open", "Write a recipe: up to 16 tokens, an amount of each, and how the shares split."],
          [Icon.hand, "Bring", "Anyone brings one token, or part of a leg. Withdraw any time before the cook."],
          [Icon.flame, "Cook", "When every leg is full, anyone cooks: one factory.create, in kind."],
          [Icon.pie, "Claim", "Each contributor claims their slice: contribution ÷ target × leg weight."],
          [Icon.exit, "Exit", "Hold, trade or redeem in kind on Montra. Past the deadline: full refund."],
        ].map(([ic, t, d], k) => (
          <div className="card" key={k}>
            <span className="ic">{ic}</span>
            <b>
              <span className="mono dim xs">0{k + 1}</span> {t}
            </b>
            <p>{d}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
