import Link from "next/link";
import { Icon } from "@/components/icons";

const STEPS = [
  [Icon.pot, "Open", "An organiser writes a recipe: up to 16 tokens, how much of each goes in one share, and how the shares are split between the legs."],
  [Icon.hand, "Bring a dish", "Anyone brings one token, or part of a leg. You can take it back any time before the cook."],
  [Icon.flame, "Cook", "When every leg is full, anyone presses cook. Potluck hands the exact amounts to Montra's factory, which makes a new composite in kind."],
  [Icon.pie, "Claim", "Each contributor claims their slice of the first share (1 − 0.001 locked): contribution ÷ target × leg weight."],
  [Icon.exit, "Leave with the meal", "Your shares hold every token in the pot. Hold, trade, or redeem in kind on Montra. Past the deadline, everyone gets an exact refund."],
] as const;

export default function HowPage() {
  return (
    <div className="page" style={{ gap: 28 }}>
      <div>
        <span className="eyebrow"><span className="dot ember" /> Protocol</span>
        <h1 style={{ marginTop: 14, fontSize: 38, letterSpacing: "-0.035em" }}>How Potluck works</h1>
        <p className="muted" style={{ marginTop: 10, maxWidth: 640, fontSize: 15.5, lineHeight: 1.6 }}>
          A pot is a recipe that many wallets fill together. One transaction turns it into a Montra composite, and Potluck
          steps out of the way.
        </p>
      </div>

      <section className="card flush">
        <Diagram />
      </section>

      <section className="steps">
        {STEPS.map(([ic, t, d], k) => (
          <div className="card" key={t}>
            <span className="ic">{ic}</span>
            <b><span className="mono dim xs">0{k + 1}</span> {t}</b>
            <p>{d}</p>
          </div>
        ))}
      </section>

      <section className="two">
        <div className="card prose">
          <h2>Why only composites can do this</h2>
          <p>
            A basket token usually needs someone to buy each asset at a price: a trade per asset, slippage, and an oracle
            to be fair. A Montra composite mints <b>in kind</b>: the tokens themselves go in, and the share is exactly
            those tokens. So a crowd can each bring a different token and leave with a share of all of them, and nobody
            sells anything.
          </p>
          <p style={{ marginTop: 10 }}>
            A launch token&apos;s holders can pool without dumping into their own thin pool, and a flagged claim leg keeps
            collecting the launch&apos;s rewards inside the composite for every holder.
          </p>
        </div>
        <div className="card prose">
          <h2>What protects you</h2>
          <ul>
            <li><b>Unfair weights:</b> every pot shows each leg&apos;s value share at Montra&apos;s trusted prices beside its weight, flagged past ±3%.</li>
            <li><b>Untrusted tokens:</b> the picker offers Montra&apos;s trusted tokens first; launch and pool-priced tokens are hidden and warned about.</li>
            <li><b>A frozen token later:</b> composites redeem in kind with a skip mask, so one broken token never traps the rest.</li>
            <li><b>Look-alike names:</b> the UI leads with addresses and pot numbers; names on Montra are not unique.</li>
            <li><b>Someone pulling out:</b> a full pot can be cooked by anyone at once; past the deadline, everyone gets an exact refund.</li>
          </ul>
        </div>
      </section>

      <div className="row">
        <Link className="btn big glow" href="/open">{Icon.plus} Open a pot</Link>
        <Link className="btn big ghost" href="/">Browse pots</Link>
      </div>
    </div>
  );
}

function Diagram() {
  const people = [
    ["WHYPE", "#2dd4bf", "#0f766e"],
    ["wNVDAx", "#84cc16", "#3f6212"],
    ["wSPYx", "#60a5fa", "#1e3a8a"],
    ["wQQQx", "#a78bfa", "#4c1d95"],
  ] as const;
  return (
    <svg viewBox="0 0 960 330" className="diagram" role="img" aria-label="Four wallets each bring one token into a pot; cook calls factory.create; each wallet leaves with shares of all four tokens">
      <defs>
        <linearGradient id="d-pot" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb86b" />
          <stop offset="1" stopColor="#ff7a1a" />
        </linearGradient>
        <radialGradient id="d-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ff9b3d" stopOpacity=".28" />
          <stop offset="1" stopColor="#ff9b3d" stopOpacity="0" />
        </radialGradient>
        {people.map(([t, a, b]) => (
          <linearGradient key={t} id={`d-${t}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={a} />
            <stop offset="1" stopColor={b} />
          </linearGradient>
        ))}
        <marker id="d-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill="#5c636d" />
        </marker>
      </defs>
      <text x="40" y="34" fill="#5c636d" fontSize="11" fontFamily="var(--font-geist-mono)" letterSpacing="1">CONTRIBUTE</text>
      {people.map(([t], i) => {
        const y = 62 + i * 64;
        return (
          <g key={t}>
            <rect x="40" y={y} width="190" height="44" rx="12" fill="#0f1114" stroke="#2a2f37" />
            <circle cx="64" cy={y + 22} r="12" fill={`url(#d-${t})`} />
            <text x="86" y={y + 19} fill="#eceef1" fontSize="13" fontWeight="600">{t}</text>
            <text x="86" y={y + 34} fill="#5c636d" fontSize="10.5" fontFamily="var(--font-geist-mono)">wallet {String.fromCharCode(65 + i)}</text>
            <path d={`M232 ${y + 22} C 300 ${y + 22}, 320 175, 372 175`} stroke="#2a2f37" strokeWidth="1.6" fill="none" markerEnd="url(#d-arr)" />
          </g>
        );
      })}

      <text x="384" y="34" fill="#5c636d" fontSize="11" fontFamily="var(--font-geist-mono)" letterSpacing="1">COOK</text>
      <circle cx="470" cy="175" r="120" fill="url(#d-glow)" />
      <g transform="translate(400 120)">
        <rect x="-6" y="0" width="152" height="12" rx="6" fill="#ffd8a8" />
        <path d="M4 14h132v18c0 40-30 66-66 66S4 72 4 32V14z" fill="url(#d-pot)" />
        <text x="70" y="62" textAnchor="middle" fill="#1a0d00" fontSize="14" fontWeight="700">POT</text>
        <text x="70" y="80" textAnchor="middle" fill="#1a0d00" fontSize="10" fontFamily="var(--font-geist-mono)" opacity=".7">every leg full</text>
      </g>
      <text x="470" y="262" textAnchor="middle" fill="#ffb86b" fontSize="12" fontFamily="var(--font-geist-mono)">cook() → factory.create()</text>
      <text x="470" y="280" textAnchor="middle" fill="#5c636d" fontSize="11">one tx · no swap · no oracle</text>

      <path d="M560 175 L 640 175" stroke="#5c636d" strokeWidth="1.6" fill="none" markerEnd="url(#d-arr)" />

      <text x="652" y="34" fill="#5c636d" fontSize="11" fontFamily="var(--font-geist-mono)" letterSpacing="1">CLAIM</text>
      <rect x="652" y="62" width="270" height="226" rx="16" fill="#0f1114" stroke="rgba(255,155,61,.4)" />
      <text x="676" y="94" fill="#eceef1" fontSize="15" fontWeight="600">Montra composite</text>
      <text x="676" y="112" fill="#5c636d" fontSize="11" fontFamily="var(--font-geist-mono)">1 share = all four tokens</text>
      {people.map(([t], i) => (
        <circle key={t} cx={690 + i * 22} cy="142" r="13" fill={`url(#d-${t})`} stroke="#0f1114" strokeWidth="3" />
      ))}
      <rect x="676" y="172" width="222" height="8" rx="4" fill="#1a1e23" />
      {[["WHYPE", 0, 58], ["wNVDAx", 60, 50], ["wSPYx", 112, 62], ["wQQQx", 176, 46]].map(([t, x, w]) => (
        <rect key={t as string} x={676 + (x as number)} y="172" width={w as number} height="8" rx="2" fill={`url(#d-${t})`} />
      ))}
      {["A", "B", "C", "D"].map((w, i) => (
        <g key={w}>
          <text x="676" y={210 + i * 20} fill="#8b929c" fontSize="12">wallet {w}</text>
          <text x="898" y={210 + i * 20} textAnchor="end" fill="#eceef1" fontSize="12" fontFamily="var(--font-geist-mono)">{["26.0", "22.8", "28.3", "22.9"][i]}%</text>
        </g>
      ))}
    </svg>
  );
}
