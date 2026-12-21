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
import { AllocBar, Icon, NeedsWallet, TokenIcon, TokenStack, TxStatus } from "@/components/ui";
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

  const preview = sorted.map((r, i) => ({ symbol: r.asset.symbol, address: r.asset.address, bps: weights[i] || 0 }));

  return (
    <div className="page">
      <div>
        <div className="crumbs"><span>Create</span></div>
        <h1 style={{ marginTop: 8 }}>Open a pot</h1>
        <p className="muted" style={{ marginTop: 8, maxWidth: 640 }}>
          Write the recipe of the composite&apos;s first share: which tokens, how much of each, and how its shares are split
          between the legs. Opening costs gas only; you don&apos;t have to bring a dish yourself.
        </p>
      </div>

      <div className="opengrid">
        <div className="col" style={{ gap: 20 }}>
          <section className="card flush">
            <div className="card-h">
              <span className="step"><span className="n">1</span><h2>Pick the dishes</h2></span>
              <label className="check">
                <input type="checkbox" checked={showUntrusted} onChange={(e) => setShowUntrusted(e.target.checked)} /> include
                untrusted (launch) tokens
              </label>
            </div>
            <div className="card-b">
              {assets.isLoading && <div className="token-grid">{Array.from({ length: 8 }, (_, k) => <div key={k} className="skel" style={{ height: 52 }} />)}</div>}
              {assets.isError && <p className="warnbox">Montra&apos;s token list is unavailable.</p>}
              <div className="token-grid" data-testid="token-picker">
                {list.map((a) => (
                  <button key={a.address} className={`token ${picked(a) ? "on" : ""}`} disabled={!selectable(a) && !picked(a)} onClick={() => toggle(a)}
                    title={a.trusted ? `${a.name ?? a.symbol} · ${a.address}` : "Untrusted price (pool-priced or unknown)"}>
                    <TokenIcon symbol={a.symbol} address={a.address} size={28} />
                    <span className="t">
                      <b>{a.symbol}</b>
                      <span className="p">{a.usd != null ? fmtUsd(a.usd) : "no price"}</span>
                      {!a.trusted && <span className="tag bad">untrusted</span>}
                      {a.launch && <span className="tag warn">launch</span>}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {sorted.length > 0 && (
            <section className="card flush">
              <div className="card-h">
                <span className="step"><span className="n">2</span><h2>Amounts and split</h2></span>
                <label className="check">
                  <input type="checkbox" checked={!manualWeights} onChange={(e) => setManualWeights(!e.target.checked)} /> weights from live prices
                </label>
              </div>
              <div className="scroll-x">
                <table className="tbl" data-testid="open-legs">
                  <thead>
                    <tr><th>Token</th><th>In the first share</th><th className="r">Value</th><th>Weight %</th><th className="r">Value share</th><th>Check</th></tr>
                  </thead>
                  <tbody>
                    {sorted.map((r, i) => (
                      <tr key={r.asset.address}>
                        <td>
                          <span className="tokname">
                            <TokenIcon symbol={r.asset.symbol} address={r.asset.address} size={26} />
                            <span className="col" style={{ gap: 0 }}>
                              <b>{r.asset.symbol}</b>
                              <span className="xs dim mono">{short(r.asset.address)}</span>
                            </span>
                          </span>
                          {r.asset.launch && (
                            <label className="check" style={{ marginTop: 6 }}>
                              <input type="checkbox" checked={r.claim} onChange={(e) => {
                                setRow(r.asset.address, { claim: e.target.checked });
                                if (e.target.checked) addReward((r.asset.rewardAsset ?? WHYPE).toLowerCase());
                              }} /> claim leg (collect its rewards)
                            </label>
                          )}
                        </td>
                        <td><input className="num" style={{ width: 150 }} value={r.amount} placeholder="0.0" onChange={(e) => setRow(r.asset.address, { amount: e.target.value })} data-testid={`open-amount-${r.asset.symbol}`} /></td>
                        <td className="r num">{fmtUsd(usd[i])}</td>
                        <td>
                          <input className="narrow num" value={r.weight} onChange={(e) => { setManualWeights(true); setRow(r.asset.address, { weight: e.target.value }); }} data-testid={`open-weight-${r.asset.symbol}`} />
                        </td>
                        <td className="r num">{fmtPct(fair.legs[i]?.valueBps)}</td>
                        <td>{fair.legs[i]?.flags.map((f) => <div key={f} className="flag">{Icon.warn} {f}</div>)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="sumline">
                <span>Sum of weights <b className={weightSum === 10_000 ? "good" : "bad"}>{(weightSum / 100).toFixed(2)}%</b></span>
                <span>Recipe value <b>{fmtUsd(fair.totalUsd)}</b></span>
                <span>Fair within <b>±{TOLERANCE_BPS / 100}%</b> of value share</span>
                <span>Tokens go to the factory in address order, as listed.</span>
              </div>
              {sorted.some((r) => r.asset.address === WHYPE.toLowerCase()) && <div className="card-b" style={{ paddingTop: 0 }}><WrapHype /></div>}
            </section>
          )}

          <section className="card flush">
            <div className="card-h">
              <span className="step"><span className="n">3</span><h2>Name it and set the deadline</h2></span>
            </div>
            <div className="card-b col" style={{ gap: 14 }}>
              <div className="form-grid">
                <label>Name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={64} data-testid="open-name" /></label>
                <label>Symbol<input className="num" value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} maxLength={16} data-testid="open-symbol" /></label>
                <label>Deadline (UTC)<input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} data-testid="open-deadline" /></label>
              </div>
              <p className="note">
                Names and symbols are not unique on Montra: anyone can make a composite with the same name. People should
                find your pot by its number and the composite by its address.
              </p>
            </div>
          </section>
        </div>

        <aside className="side">
          <section className="card flush hl">
            <div className="card-h">
              <h2>Preview</h2>
              <span className="pill mono">{sorted.length} / 16 legs</span>
            </div>
            <div className="act-body">
              <div className="row" style={{ flexWrap: "nowrap" }}>
                {sorted.length ? <TokenStack tokens={preview} size={30} max={4} /> : <span className="tok" style={{ width: 30, height: 30, background: "var(--panel-3)" }} />}
                <div className="col grow" style={{ gap: 0 }}>
                  <b style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name || "Untitled pot"}</b>
                  <span className="xs mono muted">${symbol || "—"}</span>
                </div>
              </div>
              {sorted.length > 0 ? <AllocBar legs={preview} /> : <div className="inset small muted" style={{ textAlign: "center" }}>Pick tokens to build the recipe.</div>}
              <div className="inset position">
                <div className="kv"><span className="k">Recipe value</span><span className="v">{fmtUsd(fair.totalUsd)}</span></div>
                <div className="kv"><span className="k">Weights</span><span className={`v ${weightSum === 10_000 ? "good" : sorted.length ? "bad" : ""}`}>{(weightSum / 100).toFixed(2)}%</span></div>
                <div className="kv"><span className="k">Fairness</span><span className={`v ${fair.ok ? "good" : sorted.length ? "warn" : ""}`}>{!sorted.length ? "–" : fair.ok ? "fair" : fair.complete ? "check weights" : "unpriced"}</span></div>
                <div className="kv"><span className="k">Deadline</span><span className="v">{deadline.replace("T", " ")} UTC</span></div>
              </div>
              {errors.length > 0 && <ul className="errs">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
              <NeedsWallet>
                <button className="btn big block glow" disabled={errors.length > 0 || tx.state.status === "signing" || tx.state.status === "pending"} onClick={submit} data-testid="open-submit">
                  Open the pot
                </button>
                <TxStatus s={tx.state} />
              </NeedsWallet>
              <p className="xs dim">Opening costs gas only. No fee, and you can&apos;t change the recipe afterwards.</p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
