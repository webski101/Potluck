# Demo video script (≈ 80 s)

Record at 1080p. The screen recordings use https://potluck-puce-psi.vercel.app with a wallet on Elysium. Narration is
in quotes, and the time codes are targets.

| Time | On screen | Narration |
|---|---|---|
| 0:00–0:08 | Title card: 🍲 **Potluck**, with "crowd-built Montra composites" underneath. | "Montra composites are baskets you can mint and redeem in kind. But today, you have to build one alone." |
| 0:08–0:18 | README table: *38 of 41 community composites have no holder besides their creator.* | "To create one you need every ingredient at once. So 38 of the 41 community composites never reached a second wallet." |
| 0:18–0:30 | App → **Open a pot**. Pick wNVDAx, wSPYx, wQQQx, WHYPE. Amounts are typed in, then **Auto weights** fills 23/28/23/26 and the fairness column turns green. | "Potluck fixes the first step. Open a pot: a recipe, amounts and weights. The app prices each leg with Montra's trusted prices and flags any weight that isn't fair." |
| 0:30–0:45 | **Pot #1** page: four fill bars, contributors list. Cut to the explorer showing Ada's, Ben's, Cleo's and Dev's `contribute` transactions. | "Then everyone brings one dish. Ada brings NVIDIA, Ben the S&P, Cleo the Nasdaq, Dev HYPE. Four wallets, none of which could make this alone. Changed your mind? Withdraw any time before the cook." |
| 0:45–0:58 | Click **Cook** (or show the cook transaction on the explorer: one tx, `factory.create`). The pot flips to **Cooked** with a link to the composite. | "When every leg is full, anyone presses Cook. One transaction: the exact pooled tokens go straight into Montra's factory. No swap, no oracle, no vault." |
| 0:58–1:10 | Click **Claim**. Show "Your slice: 0.2276 POTLUCK ≈ …", then the composite on composites.montramarkets.xyz with 4 holders and $1.30 of value. | "Each person claims a slice weighted by what they brought: a plain composite token they can redeem in kind, mint more of, or trade. Potluck keeps nothing." |
| 1:10–1:20 | End card: app URL · repo · contract `0x8f86…d980` (verified) · "Bring a dish to pot #2". | "No admin, no fee, no keeper. Composites are what make that possible. Potluck: bring a dish, leave with a share of the meal." |

**Shots to capture first:** Open page with fairness, pot #1 page (cooked), the claim view as one of the demo wallets
(or the "Cooked" view logged out), the cook tx on elysium.kinetiq.xyz, and composite 0x5aA3…91cA on Montra.

**Tip:** a fresh pot can be opened live in the video without spending much: one leg of 1e6 wei WHYPE costs about 0.0001 HYPE of gas.
