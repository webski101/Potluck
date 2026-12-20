"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { decodeEventLog, formatUnits, type Address } from "viem";
import { potluckAbi } from "@/lib/abis";
import { MIN_UNITS, POTLUCK, WHYPE } from "@/lib/chain";
import { fairness, suggestWeights, TOLERANCE_BPS } from "@/lib/fairness";
import { fmtPct, fmtUsd, short, tryParseUnits } from "@/lib/format";
import { useMontraAssets } from "@/lib/hooks";
import type { MontraAsset } from "@/lib/montra";
import { useTx } from "@/lib/tx";
import { NeedsWallet, TxStatus } from "@/components/ui";
import { WrapHype } from "@/components/WrapHype";

type Row = { asset: MontraAsset; amount: string; weight: string; claim: boolean };

function defaultDeadline() {
  const d = new Date(Date.now() + 3 * 86400_000);
  d.setUTCMinutes(0, 0, 0);
  return d.toISOString().slice(0, 16);
}

export default function OpenPage() {
  const assets = useMontraAssets();
  const router = useRouter();
  const [showUntrusted, setShowUntrusted] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [manualWeights, setManualWeights] = useState(false);
  const [name, setName] = useState("Holiday Potluck");
  const [symbol, setSymbol] = useState("POTLUCK");
  const [deadline, setDeadline] = useState(defaultDeadline);
  const tx = useTx();

  const list = useMemo(
    () => (assets.data ?? []).filter((a) => a.kind !== "composite" || a.trusted).sort((a, b) => Number(b.trusted) - Number(a.trusted) || a.symbol.localeCompare(b.symbol)),
    [assets.data],
  );
  const selectable = (a: MontraAsset) => !a.blocked && (a.trusted || showUntrusted);
  const picked = (a: MontraAsset) => rows.some((r) => r.asset.address === a.address);

  // rows sorted by address: the factory's order
  const sorted = useMemo(() => [...rows].sort((a, b) => (BigInt(a.asset.address) < BigInt(b.asset.address) ? -1 : 1)), [rows]);
  const targets = sorted.map((r) => tryParseUnits(r.amount, r.asset.decimals));
  const usd = sorted.map((r, i) => (targets[i] != null && r.asset.usd != null ? Number(formatUnits(targets[i]!, r.asset.decimals)) * r.asset.usd : null));

  useEffect(() => {
    if (manualWeights) return;
    const w = suggestWeights(usd);
    if (!w) return;
    setRows((rs) => rs.map((r) => {
      const k = sorted.findIndex((s) => s.asset.address === r.asset.address);
      const nw = (w[k] / 100).toFixed(2);
      return r.weight === nw ? r : { ...r, weight: nw };
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(usd), manualWeights]);

  const weights = sorted.map((r) => Math.round(Number(r.weight) * 100));
  const weightSum = weights.reduce((s, w) => s + (Number.isFinite(w) ? w : 0), 0);
  const fair = fairness(sorted.map((r, i) => ({ target: targets[i] ?? 0n, decimals: r.asset.decimals, weightBps: weights[i] || 0, price: r.asset })));
  const claimMask = sorted.reduce((m, r, i) => (r.claim ? m | (1n << BigInt(i)) : m), 0n);
  const missingRewards = sorted
    .filter((r) => r.claim)
    .map((r) => (r.asset.rewardAsset ?? WHYPE).toLowerCase())
    .filter((rw) => !sorted.some((s) => s.asset.address === rw));
  const dl = Math.floor(new Date(deadline + "Z").getTime() / 1000);
  const now = Math.floor(Date.now() / 1000);

  const errors: string[] = [];
  if (sorted.length === 0) errors.push("Pick at least one token.");
  if (sorted.length > 16) errors.push("At most 16 tokens.");
  sorted.forEach((r, i) => {
    if (targets[i] == null || targets[i] === 0n) errors.push(`Enter an amount of ${r.asset.symbol}.`);
    else if (targets[i]! < MIN_UNITS) errors.push(`${r.asset.symbol}: at least ${formatUnits(MIN_UNITS, r.asset.decimals)} (the factory's MIN_UNITS).`);
    if (!(weights[i] >= 1)) errors.push(`${r.asset.symbol}: weight must be positive.`);
  });
  if (sorted.length && weightSum !== 10_000) errors.push(`Weights add up to ${(weightSum / 100).toFixed(2)}%, not 100%.`);
  if (!name.trim() || new TextEncoder().encode(name).length > 64) errors.push("Name: 1–64 bytes.");
  if (!symbol.trim() || new TextEncoder().encode(symbol).length > 16) errors.push("Symbol: 1–16 bytes.");
  if (!(dl > now + 60) || dl > now + 30 * 86400) errors.push("Deadline: in the future, at most 30 days out.");
  if (missingRewards.length) errors.push("A claim leg's reward token must be in the recipe (add it).");

  function toggle(a: MontraAsset) {
    if (picked(a)) setRows((rs) => rs.filter((r) => r.asset.address !== a.address));
    else setRows((rs) => [...rs, { asset: a, amount: "", weight: "0", claim: false }]);
  }
  function setRow(addr: string, patch: Partial<Row>) {
    setRows((rs) => rs.map((r) => (r.asset.address === addr ? { ...r, ...patch } : r)));
  }
  function addReward(addr: string) {
    const a = list.find((x) => x.address === addr);
    if (a && !picked(a)) setRows((rs) => [...rs, { asset: a, amount: formatUnits(MIN_UNITS, a.decimals), weight: "0.01", claim: false }]);
  }

  async function submit() {
    const r = await tx.send({
      address: POTLUCK,
      abi: potluckAbi,
      functionName: "open",
      args: [name.trim(), symbol.trim(), sorted.map((s) => s.asset.address as Address), targets as bigint[], weights.map(BigInt), claimMask, BigInt(dl)],
    });
    if (!r) return;
    for (const log of r.logs) {
      try {
        const ev = decodeEventLog({ abi: potluckAbi, data: log.data, topics: log.topics });
        if (ev.eventName === "PotOpened") return router.push(`/pot/${ev.args.potId}`);
      } catch {}
    }
    router.push("/");
  }

  return (
    <div className="page">
      <h1>Open a pot</h1>
      <p className="muted">
        Write the recipe of the composite&apos;s first share: which tokens, how much of each, and how its shares are split
        between the legs. Opening costs gas only; you don&apos;t have to bring a dish yourself.
      </p>

      <section className="card">
        <div className="row between">
          <h2>1 · Pick the dishes</h2>
          <label className="small">
            <input type="checkbox" checked={showUntrusted} onChange={(e) => setShowUntrusted(e.target.checked)} /> include
            untrusted (launch) tokens
          </label>
        </div>
        {assets.isLoading && <p className="muted">Loading Montra&apos;s token list…</p>}
        {assets.isError && <p className="warnbox">Montra&apos;s token list is unavailable.</p>}
        <div className="token-grid" data-testid="token-picker">
          {list.map((a) => (
            <button key={a.address} className={`token ${picked(a) ? "on" : ""}`} disabled={!selectable(a) && !picked(a)} onClick={() => toggle(a)}
              title={a.trusted ? `${a.name ?? a.symbol} · ${a.address}` : "Untrusted price (pool-priced or unknown)"}>
              <b>{a.symbol}</b>
              <span className="small muted">{a.usd != null ? fmtUsd(a.usd) : "no price"}</span>
              {!a.trusted && <span className="small bad">untrusted</span>}
              {a.launch && <span className="small">launch</span>}
            </button>
          ))}
        </div>
      </section>

      {sorted.length > 0 && (
        <section className="card">
          <div className="row between">
            <h2>2 · Amounts and split</h2>
            <label className="small">
              <input type="checkbox" checked={!manualWeights} onChange={(e) => setManualWeights(!e.target.checked)} /> weights from live prices
            </label>
          </div>
          <div className="scroll-x"><table className="legs" data-testid="open-legs">
            <thead>
              <tr><th>Token</th><th>In the first share</th><th>Value</th><th>Weight %</th><th>Value share</th><th>Checks</th></tr>
            </thead>
            <tbody>
              {sorted.map((r, i) => (
                <tr key={r.asset.address}>
                  <td>
                    <b>{r.asset.symbol}</b>
                    <div className="small muted">{short(r.asset.address)}</div>
                    {r.asset.launch && (
                      <label className="small">
                        <input type="checkbox" checked={r.claim} onChange={(e) => {
                          setRow(r.asset.address, { claim: e.target.checked });
                          if (e.target.checked) addReward((r.asset.rewardAsset ?? WHYPE).toLowerCase());
                        }} /> claim leg (collect its rewards)
                      </label>
                    )}
                  </td>
                  <td><input value={r.amount} placeholder="0.0" onChange={(e) => setRow(r.asset.address, { amount: e.target.value })} data-testid={`open-amount-${r.asset.symbol}`} /></td>
                  <td>{fmtUsd(usd[i])}</td>
                  <td>
                    <input className="narrow" value={r.weight} onChange={(e) => { setManualWeights(true); setRow(r.asset.address, { weight: e.target.value }); }} data-testid={`open-weight-${r.asset.symbol}`} />
                  </td>
                  <td>{fmtPct(fair.legs[i]?.valueBps)}</td>
                  <td className="small">{fair.legs[i]?.flags.map((f) => <div key={f} className="bad">⚠ {f}</div>)}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p className="small muted">
            Sum of weights: <b className={weightSum === 10_000 ? "good" : "bad"}>{(weightSum / 100).toFixed(2)}%</b> ·
            Recipe value {fmtUsd(fair.totalUsd)} · weights within ±{TOLERANCE_BPS / 100}% of value shares count as fair.
            Tokens go to the factory in address order, as listed.
          </p>
          {sorted.some((r) => r.asset.address === WHYPE.toLowerCase()) && <WrapHype />}
        </section>
      )}

      <section className="card">
        <h2>3 · Name it and set the deadline</h2>
        <div className="form-grid">
          <label>Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={64} data-testid="open-name" /></label>
          <label>Symbol<input value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} maxLength={16} data-testid="open-symbol" /></label>
          <label>Deadline (UTC)<input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} data-testid="open-deadline" /></label>
        </div>
        <p className="small muted">
          ⚠ Names and symbols are not unique on Montra: anyone can make a composite with the same name. People should find
          your pot by its number and the composite by its address.
        </p>
      </section>

      <section className="card">
        {errors.length > 0 && <ul className="errs">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        <NeedsWallet>
          <button className="btn big" disabled={errors.length > 0 || tx.state.status === "signing" || tx.state.status === "pending"} onClick={submit} data-testid="open-submit">
            Open the pot
          </button>
          <TxStatus s={tx.state} />
        </NeedsWallet>
      </section>
    </div>
  );
}
