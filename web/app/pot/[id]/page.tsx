"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useAccount, useReadContract, useReadContracts } from "wagmi";
import { erc20Abi, type Address } from "viem";
import { compositeAbi, potluckAbi } from "@/lib/abis";
import { FIRST_SHARES, POTLUCK, WHYPE, addrUrl, compositeUrl } from "@/lib/chain";
import { fairness, TOLERANCE_BPS } from "@/lib/fairness";
import { fmtPct, fmtUnits, fmtUsd, short, timeLeft, tryParseUnits } from "@/lib/format";
import { useMontraAssets, usePot, useTokenMeta, type TokenMeta } from "@/lib/hooks";
import { priceOf } from "@/lib/montra";
import { fillPct } from "@/lib/potmath";
import { useTx } from "@/lib/tx";
import { AllocBar, Avatar, Badge, FillBar, Icon, NeedsWallet, TokenIcon, TokenStack, TxStatus } from "@/components/ui";
import { WrapHype } from "@/components/WrapHype";

export default function PotPage() {
  const params = useParams<{ id: string }>();
  const valid = /^\d{1,12}$/.test(params.id ?? "");
  const id = valid ? BigInt(params.id) : 0n;
  const pot = usePot(id, valid);
  const p = pot.data;
  const { meta } = useTokenMeta(p?.assets);
  const assets = useMontraAssets();

  if (!valid)
    return (
      <div className="page">
        <p className="warnbox">“{params.id}” is not a pot number. <Link href="/">See all pots</Link>.</p>
      </div>
    );
  if (pot.isLoading)
    return (
      <div className="page">
        <div className="skel" style={{ width: 120 }} />
        <div className="skel" style={{ width: 360, height: 34 }} />
        <div className="stats mini">{[0, 1, 2, 3].map((k) => <div className="stat" key={k}><div className="skel" style={{ width: "60%" }} /><div className="skel" style={{ height: 20 }} /></div>)}</div>
      </div>
    );
  if (pot.error || !p)
    return (
      <div className="page">
        <p className="warnbox" data-testid="pot-error">
          {pot.error?.message.includes("UnknownPot") ? `There is no pot #${params.id} yet.` : `Pot #${params.id} could not be read. ${pot.error?.message.split("\n")[0] ?? ""}`}{" "}
          <Link href="/">See all pots</Link>.
        </p>
      </div>
    );

  const legs = p.assets.map((a, i) => ({
    address: a as Address,
    meta: meta[i],
    target: p.targets[i],
    filled: p.filled[i],
    weightBps: Number(p.weightsBps[i]),
    price: priceOf(assets.data, a),
    claims: (p.claimMask >> BigInt(i)) & 1n,
  }));
  const fair = fairness(legs.map((l) => ({ target: l.target, decimals: l.meta.decimals, weightBps: l.weightBps, price: l.price })));
  const pct = fillPct(p);
  const deadline = new Date(Number(p.deadline) * 1000);

  return (
    <div className="page">
      <div className="crumbs">
        <Link href="/">Pots</Link> <span>/</span> <span className="mono">#{id.toString()}</span>
      </div>

      <div className="pothead">
        <div className="ttl">
          <TokenStack tokens={legs.map((l) => ({ symbol: l.meta.symbol, address: l.address }))} size={40} max={4} />
          <div style={{ minWidth: 0 }}>
            <h1>
              {p.name} <span className="sym">${p.symbol}</span>
            </h1>
            <div className="meta">
              <Badge status={p.status} />
              <span className="pill mono">Pot #{id.toString()}</span>
              <a className="pill" href={addrUrl(p.organizer)} target="_blank" rel="noreferrer">
                <Avatar address={p.organizer} size={14} /> Organised by <span className="mono">{short(p.organizer)}</span>
              </a>
              {p.status === 2 && (
                <a className="pill ember" href={compositeUrl(p.composite)} target="_blank" rel="noreferrer">
                  Composite <span className="mono">{short(p.composite)}</span> {Icon.ext}
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="stats mini">
        <div className="stat">
          <span className="k">Recipe value</span>
          <span className="v">{fmtUsd(fair.totalUsd)}</span>
          <span className="s">first share, at Montra prices</span>
        </div>
        <div className="stat">
          <span className="k">Filled</span>
          <span className="v">{pct.toFixed(pct >= 100 ? 0 : 1)}%</span>
          <span className="s">{legs.filter((l) => l.filled >= l.target).length} of {legs.length} legs full</span>
        </div>
        <div className="stat">
          <span className="k">Contributors</span>
          <span className="v">{p.contributors.toString()}</span>
          <span className="s">contributor{p.contributors === 1n ? "" : "s"} at the table</span>
        </div>
        <div className="stat">
          <span className="k">{p.status === 2 ? "Status" : "Deadline"}</span>
          <span className="v">{p.status === 2 ? "Cooked" : p.status === 3 ? "Passed" : timeLeft(Number(p.deadline)).replace(" left", "")}</span>
          <span className="s">{p.status === 2 ? "claim any time" : deadline.toUTCString().replace(" GMT", " UTC").slice(5)}</span>
        </div>
      </div>

      <div className="potgrid">
        <div className="col" style={{ gap: 20 }}>
          <section className="card flush">
            <div className="card-h">
              <h2>Recipe</h2>
              <span className="xs dim">Names aren&apos;t unique on Montra. Check the addresses.</span>
            </div>
            <div style={{ padding: "16px 20px 4px" }}>
              <AllocBar legs={legs.map((l) => ({ symbol: l.meta.symbol, address: l.address, bps: l.weightBps }))} />
            </div>
            <div className="scroll-x">
              <table className="tbl legs-tbl" data-testid="recipe">
                <thead>
                  <tr>
                    <th>Token</th>
                    <th style={{ minWidth: 180 }}>Filled / target</th>
                    <th className="r">Weight</th>
                    <th className="r" title="This leg's share of the recipe's value at Montra's prices">Value share</th>
                    <th className="r">Δ</th>
                    <th>Check</th>
                  </tr>
                </thead>
                <tbody>
                  {legs.map((l, i) => {
                    const f = fair.legs[i];
                    return (
                      <tr key={l.address} className={f.flags.length ? "flagged" : ""}>
                        <td>
                          <span className="tokname">
                            <TokenIcon symbol={l.meta.symbol} address={l.address} size={28} />
                            <span className="col" style={{ gap: 0 }}>
                              <span>
                                <b>{l.meta.symbol}</b>
                                {l.claims === 1n && <span className="chip small">claim leg</span>}
                              </span>
                              <a className="xs dim mono" href={addrUrl(l.address)} target="_blank" rel="noreferrer">{short(l.address)}</a>
                            </span>
                          </span>
                        </td>
                        <td>
                          <FillBar
                            filled={l.filled}
                            target={l.target}
                            label={<span className="mono xs muted">{fmtUnits(l.filled, l.meta.decimals)} / {fmtUnits(l.target, l.meta.decimals)}</span>}
                          />
                        </td>
                        <td className="r num">{fmtPct(l.weightBps)}</td>
                        <td className="r">
                          <span className="num">{fmtPct(f.valueBps)}</span>
                          <div className="xs dim mono">{fmtUsd(f.usd)}</div>
                        </td>
                        <td className={`r num ${f.deltaBps != null && Math.abs(f.deltaBps) > TOLERANCE_BPS ? "bad" : "muted"}`}>
                          {f.deltaBps == null ? "–" : `${f.deltaBps > 0 ? "+" : ""}${(f.deltaBps / 100).toFixed(2)}`}
                        </td>
                        <td>
                          {f.flags.length ? f.flags.map((x) => <div key={x} className="flag">{Icon.warn} {x}</div>) : <span className="good">{Icon.check}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className={`fairbox ${fair.ok ? "ok" : "warn"}`} data-testid="fairness">
              <span style={{ paddingTop: 2 }}>{fair.ok ? Icon.check : Icon.warn}</span>
              <div>
                {fair.ok ? (
                  <>
                    <b>Fair at today&apos;s prices.</b> Every leg&apos;s value share is within ±{TOLERANCE_BPS / 100}% of its
                    weight, and every price is trusted and fresh.
                  </>
                ) : fair.complete ? (
                  <>
                    <b>Check the weights.</b> At Montra&apos;s prices, at least one leg&apos;s value share differs from its
                    weight by more than ±{TOLERANCE_BPS / 100}%, or a price is not trusted. Joining is consent to the
                    organiser&apos;s weights.
                  </>
                ) : (
                  <>
                    <b>Not every leg has a price.</b> The fairness check cannot be completed; judge the weights yourself.
                  </>
                )}
                {fair.totalUsd != null && <> Recipe value: <b>{fmtUsd(fair.totalUsd)}</b> for the first share.</>}
                {assets.isError && <> (Montra prices unavailable right now.)</>}
              </div>
            </div>
          </section>

          <Contributors id={id} meta={meta} />
        </div>

        <aside className="side">
          {p.status === 2 ? (
            <Cooked id={id} composite={p.composite as Address} meta={meta} sharesReceived={p.sharesReceived} sharesClaimed={p.sharesClaimed} />
          ) : (
            <Actions id={id} status={p.status} legs={legs} />
          )}
        </aside>
      </div>
    </div>
  );
}

type Leg = { address: Address; meta: TokenMeta; target: bigint; filled: bigint; weightBps: number };

function Actions({ id, status, legs }: { id: bigint; status: number; legs: Leg[] }) {
  const { address } = useAccount();
  const user = (address ?? "0x0000000000000000000000000000000000000001") as Address;
  const mineQ = useReadContracts({
    contracts: [
      { address: POTLUCK, abi: potluckAbi, functionName: "contributionsOf", args: [id, user] },
      { address: POTLUCK, abi: potluckAbi, functionName: "projectedShares", args: [id, user, FIRST_SHARES] },
    ],
    query: { enabled: !!address, refetchInterval: 6_000 },
  });
  const tokQ = useReadContracts({
    contracts: legs.flatMap((l) => [
      { address: l.address, abi: erc20Abi, functionName: "balanceOf", args: [user] } as const,
      { address: l.address, abi: erc20Abi, functionName: "allowance", args: [user, POTLUCK] } as const,
    ]),
    query: { enabled: !!address, refetchInterval: 6_000 },
  });
  const mine = (mineQ.data?.[0]?.result as readonly bigint[] | undefined) ?? legs.map(() => 0n);
  const projected = mineQ.data?.[1]?.result as bigint | undefined;
  const bal = (i: number) => tokQ.data?.[2 * i]?.result as bigint | undefined;
  const allowance = (i: number) => tokQ.data?.[2 * i + 1]?.result as bigint | undefined;
  const cookTx = useTx();
  const refundTx = useTx();
  const hasAny = mine.some((x) => x > 0n);

  return (
    <section className="card flush act">
      <div className="card-h">
        <h2>{status === 3 ? "Refund" : status === 1 ? "Cook" : "Bring a dish"}</h2>
        <Badge status={status} />
      </div>
      <div className="act-body">
        <NeedsWallet>
          {status === 1 && (
            <div className="cookbox">
              <div>
                <b>Every dish is in.</b>
                <p className="small muted" style={{ marginTop: 4 }}>
                  Anyone can cook. Potluck seeds a new composite through Montra&apos;s factory and holds its first share for
                  the contributors to claim.
                </p>
              </div>
              <button className="btn big block glow" data-testid="cook" disabled={cookTx.state.status === "signing" || cookTx.state.status === "pending"}
                onClick={() => cookTx.send({ address: POTLUCK, abi: potluckAbi, functionName: "cook", args: [id] })}>
                {Icon.flame} Cook the pot
              </button>
              <TxStatus s={cookTx.state} />
            </div>
          )}
          {status === 3 && (
            <div className="cookbox red">
              <p className="small">The deadline passed before every dish was in. Take back exactly what you brought.</p>
              <button className="btn block" data-testid="refund" disabled={!hasAny}
                onClick={() => refundTx.send({ address: POTLUCK, abi: potluckAbi, functionName: "refund", args: [id] })}>
                Refund my tokens
              </button>
              <TxStatus s={refundTx.state} />
            </div>
          )}
          {hasAny && projected != null && (
            <div className="inset position">
              <div className="kv"><span className="k">Your shares if cooked now</span><span className="v">{fmtUnits(projected, 18, 6)}</span></div>
              <div className="kv"><span className="k">Your slice</span><span className="v good">{((Number(projected) / Number(FIRST_SHARES)) * 100).toFixed(2)}%</span></div>
            </div>
          )}
          {legs.map((l, i) => (
            <LegAction key={l.address} id={id} i={i} leg={l} canContribute={status === 0}
              mine={mine[i] ?? 0n} balance={bal(i)} allowance={allowance(i)} />
          ))}
          {legs.some((l) => l.address.toLowerCase() === WHYPE.toLowerCase()) && status === 0 && <WrapHype />}
        </NeedsWallet>
      </div>
    </section>
  );
}

function LegAction(props: { id: bigint; i: number; leg: Leg; canContribute: boolean; mine: bigint; balance?: bigint; allowance?: bigint }) {
  const { id, i, leg, mine, balance, allowance, canContribute } = props;
  const [amt, setAmt] = useState("");
  const approve = useTx();
  const contribute = useTx();
  const withdraw = useTx();
  const remaining = leg.target - leg.filled;
  const v = tryParseUnits(amt, leg.meta.decimals);
  const needsApproval = v != null && (allowance ?? 0n) < v;
  const busy = [approve, contribute, withdraw].some((t) => t.state.status === "signing" || t.state.status === "pending");
  const tooMuch = v != null && (v > remaining || (balance != null && v > balance));
  const fill = () => {
    const m = balance != null && balance < remaining ? balance : remaining;
    setAmt(fmtUnits(m, leg.meta.decimals, leg.meta.decimals).replace(/,/g, ""));
  };
  return (
    <div className="leg-action" data-testid={`leg-${i}`}>
      <div className="hd">
        <span className="tokname">
          <TokenIcon symbol={leg.meta.symbol} address={leg.address} size={22} />
          <b>{leg.meta.symbol}</b>
        </span>
        {remaining === 0n ? <span className="pill ok">{Icon.check} full</span> : <span className="pill mono">{fmtUnits(remaining, leg.meta.decimals)} needed</span>}
      </div>
      <div className="facts">
        you hold {fmtUnits(balance, leg.meta.decimals)} · you brought {fmtUnits(mine, leg.meta.decimals)} · still needed{" "}
        {fmtUnits(remaining, leg.meta.decimals)}
      </div>
      {canContribute && remaining > 0n && (
        <>
          <div className="amt">
            <input inputMode="decimal" value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="0.0" data-testid={`amount-${i}`} aria-label={`${leg.meta.symbol} amount`} />
            <button className="btn xs ghost" onClick={fill}>max</button>
          </div>
          {needsApproval ? (
            <button className="btn block" data-testid={`approve-${i}`} disabled={busy || !v || tooMuch}
              onClick={() => approve.send({ address: leg.address, abi: erc20Abi, functionName: "approve", args: [POTLUCK, v!] })}>
              Approve {leg.meta.symbol}
            </button>
          ) : (
            <button className="btn block" data-testid={`contribute-${i}`} disabled={busy || !v || v === 0n || tooMuch}
              onClick={async () => {
                const r = await contribute.send({ address: POTLUCK, abi: potluckAbi, functionName: "contribute", args: [id, BigInt(i), v!] });
                if (r) setAmt("");
              }}>
              Bring it
            </button>
          )}
        </>
      )}
      {tooMuch && <div className="xs bad">More than {v! > remaining ? "the leg still needs" : "you hold"}.</div>}
      {mine > 0n && (
        <button className="btn quiet small" data-testid={`withdraw-${i}`} disabled={busy}
          onClick={() => withdraw.send({ address: POTLUCK, abi: potluckAbi, functionName: "withdraw", args: [id, BigInt(i), mine] })}>
          Take back my {fmtUnits(mine, leg.meta.decimals)} {leg.meta.symbol}
        </button>
      )}
      <TxStatus s={approve.state} />
      <TxStatus s={contribute.state} />
      <TxStatus s={withdraw.state} />
    </div>
  );
}

function Cooked({ id, composite, meta, sharesReceived, sharesClaimed }: { id: bigint; composite: Address; meta: TokenMeta[]; sharesReceived: bigint; sharesClaimed: bigint }) {
  const { address } = useAccount();
  const user = (address ?? "0x0000000000000000000000000000000000000001") as Address;
  const r = useReadContracts({
    contracts: [
      { address: POTLUCK, abi: potluckAbi, functionName: "claimable", args: [id, user] },
      { address: composite, abi: compositeAbi, functionName: "balanceOf", args: [user] },
      { address: POTLUCK, abi: potluckAbi, functionName: "claimed", args: [id, user] },
    ],
    query: { refetchInterval: 6_000 },
  });
  const claimable = (r.data?.[0]?.result as bigint | undefined) ?? 0n;
  const held = (r.data?.[1]?.result as bigint | undefined) ?? 0n;
  const claimed = r.data?.[2]?.result as boolean | undefined;
  const yours = claimable + (address ? held : 0n);
  const preview = useReadContract({ address: composite, abi: compositeAbi, functionName: "previewRedeem", args: [yours > 0n ? yours : 10n ** 18n] });
  const claim = useTx();
  const claimedPct = sharesReceived === 0n ? 0 : Number((sharesClaimed * 10_000n) / sharesReceived) / 100;
  return (
    <section className="card flush act">
      <div className="card-h">
        <h2>Cooked</h2>
        <a className="link small row tight" href={compositeUrl(composite)} target="_blank" rel="noreferrer" data-testid="composite-link">
          {short(composite)} on Montra {Icon.ext}
        </a>
      </div>
      <div className="act-body">
        <div className="inset position">
          <div className="kv"><span className="k">Shares cooked</span><span className="v">{fmtUnits(sharesReceived, 18, 6)}</span></div>
          <div className="kv"><span className="k">Claimed so far</span><span className="v">{fmtUnits(sharesClaimed, 18, 6)} <span className="dim">({claimedPct.toFixed(0)}%)</span></span></div>
          <div className="kv"><span className="k">Composite</span><a className="v link" href={addrUrl(composite)} target="_blank" rel="noreferrer">{short(composite)} ↗</a></div>
        </div>
        <NeedsWallet>
          {claimable > 0n ? (
            <div className="cookbox">
              <span className="xs muted">Your slice</span>
              <span className="big-num">{fmtUnits(claimable, 18, 6)}</span>
              <button className="btn big block glow" data-testid="claim"
                onClick={() => claim.send({ address: POTLUCK, abi: potluckAbi, functionName: "claim", args: [id] })}>
                Claim my shares
              </button>
              <TxStatus s={claim.state} />
            </div>
          ) : (
            <div className={`cookbox ${claimed ? "done" : ""}`} style={{ gap: 4 }}>
              {claimed && <span className="good row tight">{Icon.check} <b>Claimed</b></span>}
              <span className="small muted">{claimed ? "You have claimed your shares." : "Nothing for this wallet to claim."}</span>
            </div>
          )}
        </NeedsWallet>
        <div>
          <h3 style={{ marginBottom: 6 }}>{yours > 0n ? `What your ${fmtUnits(yours, 18, 6)} shares hold` : "What one whole share holds"}</h3>
          <ul className="holds" data-testid="holds">
            {(preview.data ?? []).map((amt, i) => (
              <li key={i}>
                <span className="tokname">
                  {meta[i] && <TokenIcon symbol={meta[i].symbol} address={meta[i].address} size={20} />}
                  {meta[i]?.symbol ?? "?"}
                </span>
                <b>{fmtUnits(amt, meta[i]?.decimals ?? 18, 8)}</b>
              </li>
            ))}
          </ul>
          <p className="xs dim" style={{ marginTop: 8 }}>
            Read from the composite&apos;s own previewRedeem at this block. Redeem in kind or trade it any time on Montra.
          </p>
        </div>
        <a className="btn ghost block" href={compositeUrl(composite)} target="_blank" rel="noreferrer">
          Open on Montra {Icon.ext}
        </a>
      </div>
    </section>
  );
}

function Contributors({ id, meta }: { id: bigint; meta: TokenMeta[] }) {
  const joiners = useReadContract({ address: POTLUCK, abi: potluckAbi, functionName: "joiners", args: [id, 0n, 200n], query: { refetchInterval: 8_000 } });
  const list = (joiners.data ?? []) as readonly Address[];
  const c = useReadContracts({
    contracts: list.map((u) => ({ address: POTLUCK, abi: potluckAbi, functionName: "contributionsOf", args: [id, u] }) as const),
    query: { enabled: list.length > 0, refetchInterval: 8_000 },
  });
  const rows = useMemo(
    () => list.map((u, k) => ({ u, amounts: (c.data?.[k]?.result as readonly bigint[] | undefined) ?? [] })),
    [list, c.data],
  );
  if (list.length === 0) return null;
  return (
    <section className="card flush">
      <div className="card-h">
        <h2>Who brought what</h2>
        <span className="pill mono">{list.length}</span>
      </div>
      <div className="scroll-x">
        <table className="tbl" data-testid="contributors">
          <thead>
            <tr><th>Wallet</th><th>Brought</th></tr>
          </thead>
          <tbody>
            {rows.map(({ u, amounts }) => (
              <tr key={u} className="hov">
                <td>
                  <a className="who" href={addrUrl(u)} target="_blank" rel="noreferrer">
                    <Avatar address={u} />
                    <span className="addr">{short(u)}</span>
                  </a>
                </td>
                <td>
                  {amounts.some((a) => a > 0n)
                    ? amounts.map((a, i) =>
                        a > 0n ? (
                          <span key={i} className="chip">
                            {meta[i] && <TokenIcon symbol={meta[i].symbol} address={meta[i].address} size={16} />}
                            <span className="mono">{fmtUnits(a, meta[i]?.decimals ?? 18)}</span> {meta[i]?.symbol}
                          </span>
                        ) : null,
                      )
                    : <span className="muted small">took everything back</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
