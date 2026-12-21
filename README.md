# Potluck

**Everyone brings one token. Together you cook a Montra composite, and everyone leaves with a slice.**

Potluck is a contract and web app on Elysium (chain 99901). Anyone can open a *pot*: a recipe of up to 16 tokens, each
with a target amount and a weight. People bring whichever leg they hold. When every leg is full, anyone presses
**Cook**. In one transaction, Potluck creates a brand-new Montra composite from exactly the pooled tokens and splits its
shares among the people who brought them.

- **Contract:** `Potluck` at [`0x8f8613476eC5B6280c08dc96a3b6032DA3ddd980`](https://elysium.kinetiq.xyz/address/0x8f8613476eC5B6280c08dc96a3b6032DA3ddd980) (verified source)
- **App:** https://potluck-puce-psi.vercel.app
- **Live pots, with every transaction:** [DEMO.md](DEMO.md). Pot #1 is *Holiday Potluck*: 4 wallets each brought one of
  wNVDAx, wSPYx, wQQQx and WHYPE, and it was cooked into composite
  [`0x5aA39D84…6491cA`](https://composites.montramarkets.xyz/c/0x5aA39D848e92C631aA00Ee681ABc7834136491cA).

---

## 1. The problem: composites are made alone and held alone

A Montra composite is a token that *is* a basket. One share is a fixed bundle of underlying tokens, minted and redeemed
in kind. Today every composite is born from a single wallet. That wallet either already holds every leg, or uses
Montra's zap to *buy* the missing legs with HYPE, paying pool fees and slippage on each one. Either way, one person
funds the whole first share and ends up holding all of it.

Here is what the chain shows (Montra API, every composite, holder lists at Elysium block 28,720,681):

| | Composites | Holders besides the creator |
|---|---|---|
| Montra's own (BEDROCK, MEGACAP, ELON, COMPUTE) | 4 | 3 – 15 each |
| Community composites | 41 | **38 have none**; 3 have 1 – 3 |
| … of which the creator also no longer holds a share | 24 | – |

Here, a holder is any wallet in Montra's holder list other than the creator, a pool or the locked `0x…dEaD` shares.

So 93% of community composites never reached a second wallet, and most no longer reach even the first. A composite
is a natively shared object: anyone can mint more and anyone can redeem. Yet in practice each one is a solo creation
with no audience.

Potluck changes who a composite is made *by*. Two groups are left out today:

- **People who already hold a token and don't want to sell it.** Someone holding wNVDAx and someone holding WHYPE can
  only share a basket today if one of them sells to the other or both swap into the legs they lack. In a pot, each
  brings what they hold, nothing is swapped, and both leave owning the basket.
- **Communities that want to build one together.** A pot gives a group a shared recipe, a deadline and a moment (the
  cook). It starts life with as many holders as contributors: pot #1 was born with 4. Compare 38 of the 41 community
  composites, which never reached one outside holder.

To be clear about the limits: Potluck doesn't unlock a composite nobody could make. A single wallet with enough HYPE
can always zap into one. What it unlocks is making one *together*, in kind, with no trade and no custodian.

> **Note on the brief's numbers.** The track brief mentions 41 composites. When I started, the factory had 43. At the
> time of writing it has 47, of which 2 are Potluck's own pots. 47 − 4 Montra − 2 Potluck = the 41 community composites
> in the table. I report the on-chain figures. Also, Montra's summary field `holders` (e.g. `/api/composites/{addr}`)
> currently reads 0 even for pot #1, which has 4 holders, so all figures above come from the per-composite
> `/holders` lists.

## 2. The design

```
 open(recipe)        contribute(leg, amount) ×N        cook()                       claim()
 ┌──────────┐        ┌───────────────────────┐        ┌──────────────────────┐     ┌─────────────────────┐
 │organizer │──────▶ │ Ada: wNVDAx  ████████ │──────▶ │ factory.create(...)  │──▶  │ Ada  22.78% of 0.999│
 │ assets   │        │ Ben: wSPYx   ████████ │ (all   │ with exactly the     │     │ Ben  28.29%         │
 │ targets  │        │ Cleo: wQQQx  ████████ │ legs   │ pooled tokens → new  │     │ Cleo 22.95%         │
 │ weights  │        │ Dev: WHYPE   ████████ │ full)  │ composite, 1 share   │     │ Dev  25.98%         │
 └──────────┘        └───────────────────────┘        └──────────────────────┘     └─────────────────────┘
                     withdraw any time before cook;   anyone may call               once per wallet
                     refund() after the deadline
```

**A pot** holds a name, a symbol and a deadline (at most 30 days). It also holds a recipe: assets (strictly ascending,
1–16, as the factory requires), a target for each leg (at least the factory's `MIN_UNITS` of 1e6), weights in basis
points summing to 10,000, and an optional claim mask for reward-bearing legs.

| Function | Who | What it does |
|---|---|---|
| `open` | anyone | Checks the recipe against every rule `factory.create` will enforce (sorted, sizes, code, `RewardNotHeld`), so a pot that opens can always cook. |
| `contribute(pot, leg, amount)` | anyone | Pulls tokens, checking the balance actually rose by `amount` (fee-on-transfer tokens are refused). It can't overfill a leg. |
| `withdraw(pot, leg, amount)` | contributor | Takes tokens back at any time before the cook. |
| `cook(pot)` | anyone | Requires every leg exactly full. It approves the factory for exactly the targets, calls `factory.create`, checks that the result `isComposite`, resets approvals to 0, and checks each leg's balance fell by exactly its target. |
| `claim(pot)` | contributor | Pays `Σ_i legShares_i × contribution_i / target_i`, where `legShares_i = shares × weight_i / 10,000`. Once per wallet. |
| `refund(pot)` | contributor | After the deadline, if never cooked, returns every leg's tokens. |

There is **no owner, no admin, no fee, no upgrade path, no oracle and no keeper**. Potluck holds tokens only between
`contribute` and `cook`, and shares only between `cook` and `claim`.

**Weights are a social contract, checked by the app.** The contract never reads a price: composites mint in kind, so
nothing on-chain needs one. The organizer states the weights and joining a pot is consent to them. The app prices
every leg with Montra's trusted prices and shows each leg's *value share* beside its weight. It flags any leg more than
3 percentage points off, or priced by a stale, untrusted or blocked source, and suggests fair weights on the Open page.
Pot #1's weights matched Montra's live valuation to within 1 bp.

**The frontend** (`web/`, Next.js + wagmi + viem) has pages for the pot list, opening a pot, and a pot's page (recipe,
fill bars, fairness check, approve / bring / withdraw / cook / claim / refund, contributors, a link to the cooked
composite on Montra). It also has a "How it works" page. It reads the chain directly over the public RPC. A small
server route proxies an allowlist of Montra API paths for token lists and prices. If that API is down, the app still
works and just shows the weights unpriced.

## 3. Why only composites make this possible

Splitting a pooled basket fairly normally needs three things: a vault, an oracle to value the deposits, and a manager
or keeper to hold, rebalance and unwind it. Every one of those is a trust and cost centre. Montra composites remove all
three:

1. **Minted in kind, at a fixed recipe.** `factory.create` takes *exactly* the bundle and returns exactly one share. No
   swap, so no slippage, no price and no oracle. The pooled tokens *are* the composite.
2. **A standard ERC-20 that anyone can redeem in kind, forever.** After `claim`, Potluck is out of the picture. Each
   contributor owns their slice as a normal token. They can redeem it for the underlying bundle (with `skipMask` to
   leave out a stuck leg), mint more, or trade it. There is no vault to exit and no manager to trust.
3. **Native reward plumbing.** Claim legs (`claimMask`) let launch tokens' rewards flow to share holders, and Potluck
   checks `RewardNotHeld` at `open` so a pot with a claim leg always cooks.

Without composites, Potluck would be a multisig with a spreadsheet. With them, it is one ~500-line contract that holds nothing
once the dinner is served.

## 4. Risks and mitigations

| Risk | Mitigation |
|---|---|
| **Unfair weights.** The organizer over-weights their own leg. | Weights are on-chain and immutable once open. The app shows the value share at Montra's prices beside every weight and flags gaps over 3 pp or bad price sources before anyone contributes. Contributors can `withdraw` if they disagree. |
| **Untrusted or malicious tokens** in the recipe. | The token picker shows only Montra's trusted list by default. Untrusted tokens need an explicit toggle and are badged. Every contract address is shown, and a pot's page is keyed by address, not name. |
| **Fee-on-transfer or rebasing tokens** break exact accounting. | `contribute` and `cook` check balance deltas and revert with `Inexact`, as Montra's factory does. |
| **A leg's token freezes or blacklists** before the cook. | `withdraw` is per leg, so other legs' contributors are never trapped by one bad token. After the cook, composites redeem in kind with `skipMask`, so holders can leave a frozen leg behind. |
| **Griefing: someone fills a leg and then withdraws** to stop the cook. | Anyone else can fill the gap. If no one does, `refund` after the deadline (at most 30 days) returns everyone's tokens. Nothing is ever locked. |
| **Name squatting.** A copycat pot or composite uses the same name. | Names are not unique on Montra either, so the UI is address-first: pot ids, contract addresses and explorer links everywhere. |
| **Reentrancy and approvals.** | `nonReentrant` on every state-changing function. The cook state is set before external calls. The factory is approved for exactly the targets and reset to 0 afterwards. |
| **Rounding.** | All splits round down with `mulDiv`. At most a few wei of dust per contributor stay in Potluck. The invariant tests check `claimed ≤ received` and token balance = Σ outstanding contributions. |

**Accepted static-analysis findings** (Slither, 14, none high):
- `calls-loop`: per-leg transfers in `cook` and `refund` are bounded by 16 legs.
- `incorrect-equality` on `shares == 0`: intended.
- `timestamp`: deadlines are measured in days, not seconds.
- `uninitialized-local`: zero-init accumulators.
- Naming of immutables.

`forge lint` flags `1 << i` as `incorrect-shift`. This is a false positive: it is a bit mask with `i < 16`.

## 5. Tests and running it yourself

```bash
# contracts (Foundry; solc 0.8.26)
forge test                                    # 22 unit + 4 fuzz + 2 invariants + 6 fork tests on Elysium
forge test --match-path test/fork/*  -vv     # fork tests against real Montra contracts (pinned block 28,108,380)
FORK_BLOCK=0 forge test --match-path test/fork/*   # …or at the latest block

# web app
cd web && cp .env.example .env.local && npm install && npm run dev
# end-to-end in a real browser against an anvil fork of Elysium
bash e2e/setup-fork.sh && node e2e/flow.mjs && node e2e/edge.mjs
```

The test suite covers:
- **Unit:** every revert path.
- **Fuzz:** claims are proportional and bounded, refunds are exact, a leg never exceeds its target, and the cook
  reverts unless every leg is full.
- **Invariants:** 512 runs × depth 128 with `fail_on_revert`. Token balances always equal outstanding contributions,
  and claimed shares never exceed shares received.
- **Fork tests** against the real factory, a real MONTRA claim leg with KNTQ rewards, `RewardNotHeld`, and a real zap.
- **Browser runs** with Playwright: the happy path, an expired pot with a refund, a claim-leg pot, no wallet, the wrong
  chain, the API being down, and mobile.

Deploy scripts: `script/Deploy.s.sol` (checks the chain id and the Montra registry), `script/Canary.s.sol`, and
`script/Demo.s.sol`. The mainnet broadcast records are committed under `broadcast/`.

## Addresses (Elysium 99901)

| | |
|---|---|
| Potluck | `0x8f8613476eC5B6280c08dc96a3b6032DA3ddd980` |
| Montra CompositeFactory | `0x8263E6DA770ee872c48A57E934Fc633f519205ab` |
| Montra Registry | `0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7` |
| WHYPE | `0xbA876237B0F021A6c6D852d6c26E107997cC5E81` |

MIT licensed.
