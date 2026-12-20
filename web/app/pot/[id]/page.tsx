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
import { useTx } from "@/lib/tx";
import { Badge, FillBar, NeedsWallet, TxStatus } from "@/components/ui";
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
  if (pot.isLoading) return <div className="page"><p className="muted">Loading pot…</p></div>;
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

  return (
    <div className="page">
      <div className="row between">
        <div>
          <div className="muted small">
            <Link href="/">Pots</Link> / #{id.toString()}
          </div>
          <h1 className="pot-title">
            {p.name} <span className="muted">${p.symbol}</span>
          </h1>
          <div className="muted small">
            Organised by <a href={addrUrl(p.organizer)} target="_blank" rel="noreferrer">{short(p.organizer)}</a> ·{" "}
            {p.contributors.toString()} contributor{p.contributors === 1n ? "" : "s"} ·{" "}
            {p.status === 2
              ? "cooked"
              : `deadline ${new Date(Number(p.deadline) * 1000).toUTCString()} (${p.status === 3 ? "passed" : timeLeft(Number(p.deadline))})`}
          </div>
        </div>
        <Badge status={p.status} />
      </div>
      <p className="small muted">
        Names are not unique: anyone can call a composite anything. Check the token addresses below, not the name.
      </p>

      <section className="card">
        <h2>The recipe</h2>
        <div className="scroll-x"><table className="legs" data-testid="recipe">
          <thead>
            <tr>
              <th>Dish (token)</th>
              <th>Filled / target</th>
              <th>Split weight</th>
              <th title="This leg's share of the recipe's value at Montra's prices">Value share</th>
              <th>Δ</th>
              <th>Checks</th>
            </tr>
          </thead>
          <tbody>
            {legs.map((l, i) => {
              const f = fair.legs[i];
              return (
                <tr key={l.address} className={f.flags.length ? "flagged" : ""}>
                  <td>
                    <b>{l.meta.symbol}</b>
                    {l.claims === 1n && <span className="chip small">claim leg</span>}
                    <div className="small">
                      <a href={addrUrl(l.address)} target="_blank" rel="noreferrer">{short(l.address)}</a>
                    </div>
                  </td>
                  <td style={{ minWidth: 200 }}>
                    <FillBar
                      filled={l.filled}
                      target={l.target}
                      label={
                        <span className="small">
                          {fmtUnits(l.filled, l.meta.decimals)} / {fmtUnits(l.target, l.meta.decimals)}
                        </span>
                      }
                    />
                  </td>
                  <td>{fmtPct(l.weightBps)}</td>
                  <td>
                    {fmtPct(f.valueBps)}
                    <div className="small muted">{fmtUsd(f.usd)}</div>
                  </td>
                  <td className={f.deltaBps != null && Math.abs(f.deltaBps) > TOLERANCE_BPS ? "bad" : ""}>
                    {f.deltaBps == null ? "–" : `${f.deltaBps > 0 ? "+" : ""}${(f.deltaBps / 100).toFixed(2)}`}
                  </td>
                  <td className="small">{f.flags.length ? f.flags.map((x) => <div key={x} className="bad">⚠ {x}</div>) : <span className="good">✓</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
        <div className={`fairbox ${fair.ok ? "ok" : "warn"}`} data-testid="fairness">
          {fair.ok ? (
            <>
              ✓ <b>Fair at today&apos;s prices.</b> Every leg&apos;s value share is within ±{TOLERANCE_BPS / 100}% of its
              weight, and every price is trusted and fresh.
            </>
          ) : fair.complete ? (
            <>
              ⚠ <b>Check the weights.</b> At Montra&apos;s prices, at least one leg&apos;s value share differs from its
              weight by more than ±{TOLERANCE_BPS / 100}%, or a price is not trusted. Joining is consent to the
              organiser&apos;s weights.
            </>
          ) : (
            <>
              ⚠ <b>Not every leg has a price.</b> The fairness check cannot be completed; judge the weights yourself.
            </>
          )}
          {fair.totalUsd != null && <> Recipe value: <b>{fmtUsd(fair.totalUsd)}</b> for the first share.</>}
          {assets.isError && <> (Montra prices unavailable right now.)</>}
        </div>
      </section>

      {p.status === 2 ? (
        <Cooked id={id} composite={p.composite as Address} meta={meta} sharesReceived={p.sharesReceived} sharesClaimed={p.sharesClaimed} />
      ) : (
        <Actions id={id} status={p.status} legs={legs} />
      )}

      <Contributors id={id} meta={meta} />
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
    <section className="card">
      <h2>Your place at the table</h2>
      <NeedsWallet>
        {status === 1 && (
          <div className="cookbox">
            <p>
              <b>Every dish is in.</b> Anyone can cook: Potluck seeds a new composite through Montra&apos;s factory and
              holds its first share for the contributors to claim.
            </p>
            <button className="btn big" data-testid="cook" disabled={cookTx.state.status === "signing" || cookTx.state.status === "pending"}
              onClick={() => cookTx.send({ address: POTLUCK, abi: potluckAbi, functionName: "cook", args: [id] })}>
              🍳 Cook the pot
            </button>
            <TxStatus s={cookTx.state} />
          </div>
        )}
        {status === 3 && (
          <div className="cookbox">
            <p>The deadline passed before every dish was in. Take back exactly what you brought.</p>
            <button className="btn" data-testid="refund" disabled={!hasAny}
              onClick={() => refundTx.send({ address: POTLUCK, abi: potluckAbi, functionName: "refund", args: [id] })}>
              Refund my tokens
            </button>
            <TxStatus s={refundTx.state} />
          </div>
        )}
        {hasAny && projected != null && (
          <p>
            If cooked now, you would receive <b>{fmtUnits(projected, 18, 6)}</b> of the {fmtUnits(FIRST_SHARES, 18, 3)} first
            shares ({((Number(projected) / Number(FIRST_SHARES)) * 100).toFixed(2)}%).
          </p>
        )}
        <div className="leg-actions">
          {legs.map((l, i) => (
            <LegAction key={l.address} id={id} i={i} leg={l} open={status <= 1 || status === 3} canContribute={status === 0}
              mine={mine[i] ?? 0n} balance={bal(i)} allowance={allowance(i)} />
          ))}
        </div>
        {legs.some((l) => l.address.toLowerCase() === WHYPE.toLowerCase()) && status === 0 && <WrapHype />}
      </NeedsWallet>
    </section>
  );
}

function LegAction(props: { id: bigint; i: number; leg: Leg; open: boolean; canContribute: boolean; mine: bigint; balance?: bigint; allowance?: bigint }) {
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
      <div className="row between">
        <b>{leg.meta.symbol}</b>
        <span className="small muted">
          you hold {fmtUnits(balance, leg.meta.decimals)} · you brought {fmtUnits(mine, leg.meta.decimals)} · still needed{" "}
          {fmtUnits(remaining, leg.meta.decimals)}
        </span>
      </div>
      {canContribute && remaining > 0n && (
        <div className="row">
          <input value={amt} onChange={(e) => setAmt(e.target.value)} placeholder={`${leg.meta.symbol} amount`} data-testid={`amount-${i}`} />
          <button className="btn ghost small" onClick={fill}>max</button>
          {needsApproval ? (
            <button className="btn small" data-testid={`approve-${i}`} disabled={busy || !v || tooMuch}
              onClick={() => approve.send({ address: leg.address, abi: erc20Abi, functionName: "approve", args: [POTLUCK, v!] })}>
              Approve
            </button>
          ) : (
            <button className="btn small" data-testid={`contribute-${i}`} disabled={busy || !v || v === 0n || tooMuch}
              onClick={async () => {
                const r = await contribute.send({ address: POTLUCK, abi: potluckAbi, functionName: "contribute", args: [id, BigInt(i), v!] });
                if (r) setAmt("");
              }}>
              Bring it
            </button>
          )}
        </div>
      )}
      {tooMuch && <div className="small bad">More than {v! > remaining ? "the leg still needs" : "you hold"}.</div>}
      {mine > 0n && (
        <button className="btn ghost small" data-testid={`withdraw-${i}`} disabled={busy}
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
  return (
    <section className="card cooked">
      <h2>🍲 Cooked</h2>
      <p>
        This pot is now a Montra composite:{" "}
        <a href={compositeUrl(composite)} target="_blank" rel="noreferrer" data-testid="composite-link">
          {short(composite)} on Montra ↗
        </a>{" "}
        · <a href={addrUrl(composite)} target="_blank" rel="noreferrer">explorer ↗</a>
      </p>
      <p className="small muted">
        {fmtUnits(sharesReceived, 18, 6)} shares cooked, {fmtUnits(sharesClaimed, 18, 6)} claimed so far. Every holder
        can redeem in kind at any time on Montra, or trade the share.
      </p>
      <NeedsWallet>
        {claimable > 0n ? (
          <div className="cookbox">
            <p>
              Your slice: <b>{fmtUnits(claimable, 18, 6)}</b> shares.
            </p>
            <button className="btn big" data-testid="claim"
              onClick={() => claim.send({ address: POTLUCK, abi: potluckAbi, functionName: "claim", args: [id] })}>
              Claim my shares
            </button>
            <TxStatus s={claim.state} />
          </div>
        ) : (
          <p className="muted">{claimed ? "You have claimed your shares." : "Nothing for this wallet to claim."}</p>
        )}
      </NeedsWallet>
      <h3>{yours > 0n ? `What your ${fmtUnits(yours, 18, 6)} shares hold` : "What one whole share holds"}</h3>
      <ul className="holds" data-testid="holds">
        {(preview.data ?? []).map((amt, i) => (
          <li key={i}>
            <b>{fmtUnits(amt, meta[i]?.decimals ?? 18, 8)}</b> {meta[i]?.symbol ?? "?"}
          </li>
        ))}
      </ul>
      <p className="small muted">Read from the composite&apos;s own previewRedeem at this block.</p>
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
    <section className="card">
      <h2>Who brought what</h2>
      <div className="scroll-x"><table className="legs" data-testid="contributors">
        <tbody>
          {rows.map(({ u, amounts }) => (
            <tr key={u}>
              <td><a href={addrUrl(u)} target="_blank" rel="noreferrer">{short(u)}</a></td>
              <td>
                {amounts.some((a) => a > 0n)
                  ? amounts.map((a, i) => (a > 0n ? <span key={i} className="chip">{fmtUnits(a, meta[i]?.decimals ?? 18)} {meta[i]?.symbol}</span> : null))
                  : <span className="muted">took everything back</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </section>
  );
}
