export default function HowPage() {
  return (
    <div className="page narrow-page">
      <h1>How it works</h1>
      <ol className="five">
        <li><b>Open.</b> An organiser writes a recipe: up to 16 tokens, how much of each goes in one share, and how the shares are split between the legs.</li>
        <li><b>Bring a dish.</b> Anyone brings one token, or part of a leg. You can take it back any time before cooking.</li>
        <li><b>Cook.</b> When every leg is full, anyone presses cook: Potluck hands the exact amounts to Montra&apos;s factory, which makes a new composite in kind. No swap, no slippage, no oracle.</li>
        <li><b>Claim.</b> Each contributor claims their slice of the first share (1 − 0.001 locked): contribution ÷ target × leg weight.</li>
        <li><b>Leave with the whole meal.</b> Your shares hold every token in the pot. Hold them, trade them, or redeem in kind on Montra any time. If the deadline passes first, everyone takes back exactly what they brought.</li>
      </ol>
      <Diagram />
      <h2>Why only composites can do this</h2>
      <p>
        A basket token usually needs someone to buy each asset at a price, which needs a DEX trade per asset, slippage
        and an oracle to be fair. A Montra composite mints <i>in kind</i>: the tokens themselves go in, and the share is
        exactly those tokens. So a crowd can each bring a different token and leave with a share of all of them, and
        nobody sells anything. A launch token&apos;s holders can pool without dumping into their own thin pool, and a
        flagged claim leg keeps collecting the launch&apos;s rewards inside the composite for every holder.
      </p>
      <h2>What protects you</h2>
      <ul>
        <li><b>Unfair weights:</b> every pot page shows each leg&apos;s value share at Montra&apos;s trusted prices beside its weight, flagged past ±3%.</li>
        <li><b>Untrusted tokens:</b> the token picker offers Montra&apos;s trusted tokens first; launch and pool-priced tokens are greyed out and warned about.</li>
        <li><b>A frozen token later:</b> every composite redeems in kind with a skip mask, so one broken token never traps the rest.</li>
        <li><b>Look-alike names:</b> the UI leads with addresses and pot numbers; names on Montra are not unique.</li>
        <li><b>Someone pulling out:</b> a full pot can be cooked by anyone at once; past the deadline, everyone gets an exact refund.</li>
      </ul>
    </div>
  );
}

function Diagram() {
  const people = [
    ["🎅", "WHYPE", "#c0392b"],
    ["🧝", "wNVDAx", "#2e7d32"],
    ["⛄", "wSPYx", "#1f5f8b"],
    ["🦌", "wQQQx", "#8e5b1a"],
  ] as const;
  return (
    <svg viewBox="0 0 760 300" className="diagram" role="img" aria-label="Four people each bring one token into a pot; the pot becomes a composite; each leaves with shares of all four tokens">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill="#7a5c3e" />
        </marker>
      </defs>
      {people.map(([e, t, c], i) => (
        <g key={t} transform={`translate(20, ${20 + i * 68})`}>
          <text x="0" y="30" fontSize="30">{e}</text>
          <rect x="44" y="8" width="96" height="30" rx="15" fill={c} />
          <text x="92" y="28" fontSize="14" fill="#fff" textAnchor="middle" fontWeight="700">{t}</text>
          <line x1="146" y1="23" x2="268" y2={130 - i * 4 + i * 8} stroke="#7a5c3e" strokeWidth="2" markerEnd="url(#arr)" />
        </g>
      ))}
      <g transform="translate(280, 70)">
        <ellipse cx="80" cy="120" rx="82" ry="18" fill="#5b3a1e" />
        <path d="M0,60 Q0,140 80,140 Q160,140 160,60 Z" fill="#7a4a24" />
        <ellipse cx="80" cy="60" rx="80" ry="18" fill="#a8652e" />
        <text x="80" y="100" textAnchor="middle" fill="#fff6e5" fontSize="16" fontWeight="700">POT</text>
        <text x="80" y="40" textAnchor="middle" fontSize="13" fill="#7a5c3e">cook() → factory.create</text>
      </g>
      <line x1="448" y1="150" x2="520" y2="150" stroke="#7a5c3e" strokeWidth="2" markerEnd="url(#arr)" />
      <g transform="translate(528, 80)">
        <rect width="210" height="140" rx="14" fill="#fff6e5" stroke="#7a5c3e" strokeWidth="2" />
        <text x="105" y="28" textAnchor="middle" fontWeight="700" fontSize="15" fill="#3b2a1a">Montra composite</text>
        {people.map(([, t, c], i) => (
          <rect key={t} x={20 + i * 44} y="44" width="36" height="36" rx="8" fill={c} />
        ))}
        <text x="105" y="104" textAnchor="middle" fontSize="12.5" fill="#3b2a1a">every share holds all four</text>
        <text x="105" y="124" textAnchor="middle" fontSize="12.5" fill="#3b2a1a">→ claim · hold · redeem in kind</text>
      </g>
    </svg>
  );
}
