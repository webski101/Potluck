# Potluck on Elysium mainnet: every transaction

Chain: Elysium (99901). Explorer: https://elysium.kinetiq.xyz. App: https://potluck-puce-psi.vercel.app (pot #1: https://potluck-puce-psi.vercel.app/pot/1, pot #2: https://potluck-puce-psi.vercel.app/pot/2)

## 1. Deploy and verify

| Step | Transaction / link |
|---|---|
| Deploy `Potluck` at [`0x8f8613476eC5B6280c08dc96a3b6032DA3ddd980`](https://elysium.kinetiq.xyz/address/0x8f8613476eC5B6280c08dc96a3b6032DA3ddd980) (block 28,716,123, 3,071,631 gas) | [`0xe58dda20…6ed475`](https://elysium.kinetiq.xyz/tx/0xe58dda20d158dfe917a4162e49969e5bffc6a277a8c478ce6531ef0d0c6ed475) |
| Source verified on the explorer (solc 0.8.26, 800 runs, cancun) | [contract page](https://elysium.kinetiq.xyz/address/0x8f8613476eC5B6280c08dc96a3b6032DA3ddd980) |

Constructor: `factory = 0x8263E6DA770ee872c48A57E934Fc633f519205ab` (Montra's CompositeFactory, read from the registry
`0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7` at deploy time).

## 2. Canary pot (a near-free live check before the demo)

One wallet, one leg of 1e6 wei of WHYPE (the factory's floor), by the deployer alone: proves open → contribute →
cook → claim end to end on mainnet with nothing at stake. Composite on Montra:
https://composites.montramarkets.xyz/c/0xEC206B70F5fB33B74d2565AD1433CF94d6fb2dE2

| Step | Transaction | Gas |
|---|---|---|
| Wrap 1e6 wei HYPE → WHYPE | [`0x50073b02…6bc5f6`](https://elysium.kinetiq.xyz/tx/0x50073b0241c289ae2351d5f0137d22a2f3a0cfba37f360b03321507aae6bc5f6) | 57,647 |
| Open pot #0 “Potluck canary” (CANARY): 1 leg, 1e6 wei WHYPE, weight 100% | [`0xff757b5d…8ed688`](https://elysium.kinetiq.xyz/tx/0xff757b5d5eb0926752fadeed20bf912760f80304edfbf5b999fd4630808ed688) | 313,209 |
| Approve Potluck for 1e6 wei WHYPE | [`0x361a5c99…853ca6`](https://elysium.kinetiq.xyz/tx/0x361a5c99ae0d2cca4df3aa67f6e02111bdfe1a0023f96228398537125a853ca6) | 53,389 |
| Contribute 1e6 wei WHYPE to pot #0 | [`0xc6d8aaf7…17edb1`](https://elysium.kinetiq.xyz/tx/0xc6d8aaf72af45d905ab82abb3105861a8d68a7c4efa270e9b98c03d98d17edb1) | 240,203 |
| Cook pot #0 → composite [`0xEC206B70…fb2dE2`](https://elysium.kinetiq.xyz/address/0xEC206B70F5fB33B74d2565AD1433CF94d6fb2dE2) (factory index 46) | [`0xd2accc38…1e1475`](https://elysium.kinetiq.xyz/tx/0xd2accc38cff84fa38402d36feb18d0bb8d1f7d331d229b265613c5e2de1e1475) | 510,954 |
| Claim 0.999 shares | [`0x320128ea…4bca22`](https://elysium.kinetiq.xyz/tx/0x320128ea964739646f9ad494c5c21421db32214faa797b28f58af74a3e4bca22) | 119,468 |

Total: 1,294,870 gas, 0.00065 HYPE.


## 3. Demo pot #1: four wallets, four tokens, one composite

Four separate wallets (Ada, Ben, Cleo, Dev) each bring **one** token. None of them could make this composite alone.
Potluck pools the four legs, creates a Montra composite in a single `factory.create`, and splits its shares by
the value each wallet brought. Weights come from Montra's trusted prices at open time.

- Pot #1 on Potluck [`0x8f861347…ddd980`](https://elysium.kinetiq.xyz/address/0x8f8613476eC5B6280c08dc96a3b6032DA3ddd980), status **Cooked**
- Composite **Holiday Potluck (POTLUCK)** [`0x5aA39D848e92C631aA00Ee681ABc7834136491cA`](https://elysium.kinetiq.xyz/address/0x5aA39D848e92C631aA00Ee681ABc7834136491cA), factory index 47. On Montra: https://composites.montramarkets.xyz/c/0x5aA39D848e92C631aA00Ee681ABc7834136491cA
- Montra values it at **$1.30** (0.01924 HYPE). Montra's live weights are 2278 / 2829 / 2294 / 2599 bps, within 1 bp of the weights the pot was opened with.
- Montra's holder list shows the four wallets plus the 0.001 locked shares at `0x…dEaD`. For comparison, at block
  28,720,681, 38 of the 41 community composites (all except Montra's 4 and Potluck's 2) had no holder other than
  their creator. The best of the rest had 3 outside holders. See the README.

| Wallet | Brought | Weight | Shares claimed |
|---|---|---|---|
| Ada [`0x54D0DA8E52BeE463b60f272006047aDf508d8b20`](https://elysium.kinetiq.xyz/address/0x54D0DA8E52BeE463b60f272006047aDf508d8b20) | 0.0021 wNVDAx | 22.78% | 0.2275722 |
| Ben [`0x7686fb985C6BF02D3EcaE73Be7E21Dad7F1fEB48`](https://elysium.kinetiq.xyz/address/0x7686fb985C6BF02D3EcaE73Be7E21Dad7F1fEB48) | 0.0005 wSPYx | 28.29% | 0.2826171 |
| Cleo [`0x644716e8D80Cd819f3A993D8eaCCA91b45A0D18c`](https://elysium.kinetiq.xyz/address/0x644716e8D80Cd819f3A993D8eaCCA91b45A0D18c) | 0.00044 wQQQx | 22.95% | 0.2292705 |
| Dev [`0xFb2e39AD646e163125AeBB799E4f80567fFb233f`](https://elysium.kinetiq.xyz/address/0xFb2e39AD646e163125AeBB799E4f80567fFb233f) | 0.005 WHYPE | 25.98% | 0.2595402 |
| `0x…dEaD` (factory's locked first shares) | | | 0.001 |

Each claim is exactly `0.999 × weight`. Potluck's own balance of the composite afterwards is 0.

| # | From | Step | Transaction | Gas |
|---|---|---|---|---|
| 1 | Organizer | Zap 0.0156 HYPE into MEGACAP (Montra's house composite) for 0.1 shares; unspent HYPE refunded | [`0x0a2f177a…e7a119`](https://elysium.kinetiq.xyz/tx/0x0a2f177a1b3a13248632f37ab12f8dacda0a4ae0444d1befa389496842e7a119) | 429,536 |
| 2 | Organizer | Redeem the 0.1 MEGACAP in kind → wNVDAx, wSPYx, wQQQx (how the organizer gets stock tokens to hand out) | [`0x954271e8…e23df7`](https://elysium.kinetiq.xyz/tx/0x954271e8090c8a3ffa5b1827f07c192f9647ee14e18bf354e50f1c6b83e23df7) | 183,225 |
| 3 | Organizer | Wrap 0.005 HYPE → WHYPE | [`0x2448711b…06fc9a`](https://elysium.kinetiq.xyz/tx/0x2448711b159ef4d33871df14c26a39502d153ed27b4a3ac081fa0f164b06fc9a) | 57,647 |
| 4 | Organizer | Open pot #1 “Holiday Potluck” (POTLUCK): wNVDAx 0.0021 · wSPYx 0.0005 · wQQQx 0.00044 · WHYPE 0.005, weights 2278/2829/2295/2598 bps, deadline +3 days | [`0x5b010924…5f41fe`](https://elysium.kinetiq.xyz/tx/0x5b0109247e291c8ab177f282a8234630a9068266ea695287b4e5b504275f41fe) | 518,764 |
| 5 | Organizer | Send Ada 0.001 HYPE for gas | [`0xa8e260d4…cdf098`](https://elysium.kinetiq.xyz/tx/0xa8e260d4b93ce9ac77bb57ad5b81b9e4913d50abe28724396f372b4c48cdf098) | 21,000 |
| 6 | Organizer | Send Ada 0.0021 wNVDAx | [`0x72c7c4ce…79c0d1`](https://elysium.kinetiq.xyz/tx/0x72c7c4cec0dd13475cffcea40d226e656f97839fae37b4e53e51b77c1279c0d1) | 61,592 |
| 7 | Organizer | Send Ben 0.001 HYPE for gas | [`0x8286da62…1ced14`](https://elysium.kinetiq.xyz/tx/0x8286da62f90405a8b2773d759a4e7f88ee432f4ae565b1a16635fc17ed1ced14) | 21,000 |
| 8 | Organizer | Send Ben 0.0005 wSPYx | [`0xd81bd229…d1cc1e`](https://elysium.kinetiq.xyz/tx/0xd81bd229c580787f6aa7053d0b340c5c34e6e70ddc82bd5fcfe25180cfd1cc1e) | 61,592 |
| 9 | Organizer | Send Cleo 0.001 HYPE for gas | [`0xd514ccc1…0776a1`](https://elysium.kinetiq.xyz/tx/0xd514ccc1a6e19f5a96e7de61e86147642d0d6c53aa15704bb33a64e8b60776a1) | 21,000 |
| 10 | Organizer | Send Cleo 0.00044 wQQQx | [`0x8a01fb9b…9bf061`](https://elysium.kinetiq.xyz/tx/0x8a01fb9bfbd25a02d10b9ce29df6d31e99466141f7d4d3207d992c7dbf9bf061) | 61,592 |
| 11 | Organizer | Send Dev 0.001 HYPE for gas | [`0x91f021d5…6d0bfd`](https://elysium.kinetiq.xyz/tx/0x91f021d55d4429f5a2341483d52ba9e879a2060b2456b43f6e308516de6d0bfd) | 21,000 |
| 12 | Organizer | Send Dev 0.005 WHYPE | [`0xd54a61c3…cc0ffa`](https://elysium.kinetiq.xyz/tx/0xd54a61c350bd48bc2309a3d269380cf029e13389ac8f950b5a41d0581ccc0ffa) | 53,899 |
| 13 | Ada | Ada approves Potluck (wNVDAx) | [`0xb3b42060…1e2f61`](https://elysium.kinetiq.xyz/tx/0xb3b42060b2faf3000db261e242b5845770cf5631506252bd60d50e96621e2f61) | 56,386 |
| 14 | Ada | Ada brings 0.0021 wNVDAx (leg 0) | [`0x8d43617b…dda789`](https://elysium.kinetiq.xyz/tx/0x8d43617b020bfb248456eccf5dd576fe7dcc4a532faa012571c4b3ca6fdda789) | 243,957 |
| 15 | Ben | Ben approves Potluck (wSPYx) | [`0x83341752…7c07bd`](https://elysium.kinetiq.xyz/tx/0x83341752b9685c1856210f38957d19e781278252ebcc5aebb0d254e4697c07bd) | 56,386 |
| 16 | Ben | Ben brings 0.0005 wSPYx (leg 1) | [`0x3cfc071d…4c8cda`](https://elysium.kinetiq.xyz/tx/0x3cfc071da24702a445a56211e7b0eb077c6c956c725d0b372dc562250a4c8cda) | 209,769 |
| 17 | Cleo | Cleo approves Potluck (wQQQx) | [`0xfe1562ca…a44f79`](https://elysium.kinetiq.xyz/tx/0xfe1562ca6bfd12d9484b9c04be38f9ef9e3677512c72d3728c3d15e4e0a44f79) | 56,386 |
| 18 | Cleo | Cleo brings 0.00044 wQQQx (leg 2) | [`0xc0d3a0c0…80b895`](https://elysium.kinetiq.xyz/tx/0xc0d3a0c0d47d52a21bce9275e8e1859bb77ca315087a2f7d5bd3f1a62280b895) | 209,769 |
| 19 | Dev | Dev approves Potluck (WHYPE) | [`0x69856b1e…c989b3`](https://elysium.kinetiq.xyz/tx/0x69856b1e05f7cc33427a4905f05230ed2a25ec4b919b1848c18a076353c989b3) | 53,425 |
| 20 | Dev | Dev brings 0.005 WHYPE (leg 3) — pot is full | [`0x15e6be49…d1909b`](https://elysium.kinetiq.xyz/tx/0x15e6be49c754202b4180ef3b770e60a89e0012845084ab8dce19302554d1909b) | 206,063 |
| 21 | Organizer | Cook pot #1 → composite [`0x5aA39D84…6491cA`](https://elysium.kinetiq.xyz/address/0x5aA39D848e92C631aA00Ee681ABc7834136491cA) (factory index 47); Potluck receives 0.999 shares | [`0x0ac833de…1a286d`](https://elysium.kinetiq.xyz/tx/0x0ac833def1fcef742220483181723f49b0c0f9e4040dde83cee00b420e1a286d) | 861,294 |
| 22 | Ada | Ada claims 0.2275722 POTLUCK | [`0x7e1eaf61…75936c`](https://elysium.kinetiq.xyz/tx/0x7e1eaf6132d96fbb3838ebe40167da694cec4ef5f6796df83a4a860bbd75936c) | 131,438 |
| 23 | Ben | Ben claims 0.2826171 POTLUCK | [`0xa9481f67…245177`](https://elysium.kinetiq.xyz/tx/0xa9481f67f965ff463230406f41b9b731d6b1d590cd3b20df46a67dd479245177) | 114,338 |
| 24 | Cleo | Cleo claims 0.2292705 POTLUCK | [`0xf9d51daa…7c1495`](https://elysium.kinetiq.xyz/tx/0xf9d51daaca1faf93ba82aa4bfb594f57a4946bb059e75765c00ce56e387c1495) | 114,338 |
| 25 | Dev | Dev claims 0.2595402 POTLUCK | [`0x828bfaf9…456184`](https://elysium.kinetiq.xyz/tx/0x828bfaf954b60572d7d87efa2a53157223503be3d8bea6e1dc276dc2a3456184) | 109,538 |

Total: 25 transactions, 3,934,934 gas, 0.00197 HYPE (≈ $0.13). The cook itself (four legs, create + checks) used
861,294 gas.

Steps 1–2 and 5–12 are demo scaffolding: one funded wallet plays the organizer and hands each friend a token. In a real
pot, people bring tokens they already hold, and each one's cost is just an approve, a contribute and a claim
(≈ 0.0004 HYPE of gas).

Where the money went (deployer 0.03427 → 0.00924 HYPE, so 0.02504 HYPE left it):

- ≈ 0.01924 HYPE ($1.30) is now the composite, held by Ada, Ben, Cleo and Dev. Each wallet can redeem its share in kind at any time.
- ≈ 0.00322 HYPE is still in the four wallets as gas change.
- ≈ 0.00197 HYPE was gas for all 25 transactions.
- ≈ 0.0006 HYPE went to pool fees and slippage on the MEGACAP zap.

Reproduce with `script/Demo.s.sol` (forge broadcast record committed under `broadcast/Demo.s.sol/99901/`).

## 4. Public pot #2: open for anyone

“Holiday Potluck #2” (POTLUCK2) is the pot the community post ([POST.md](POST.md)) invites people to:
https://potluck-puce-psi.vercel.app/pot/2. It has the same recipe as pot #1, with weights from Montra's live prices at
opening, and it is open until **1 Jan 2027 00:00 UTC**. Once every leg is full, anyone can cook it. If it isn't full
by the deadline, everyone takes back what they brought.

The organizer half-filled the WHYPE leg, so the pot doesn't start empty and the easiest leg still has room for
newcomers. All four transactions are in block 28,741,170, sent by `script/Pot2.s.sol` after a dry run.

| # | From | Step | Transaction | Gas |
|---|---|---|---|---|
| 1 | Organizer | Open pot #2 “Holiday Potluck #2” (POTLUCK2): wNVDAx 0.0021 · wSPYx 0.0005 · wQQQx 0.00044 · WHYPE 0.005, weights 2307/2814/2297/2582 bps, deadline 1 Jan 2027 00:00 UTC | [`0x4db07daf…266db2`](https://elysium.kinetiq.xyz/tx/0x4db07daf8c93571c1b0c18ee9c37342544ffdba0ab4c245d107f88fe91266db2) | 518,812 |
| 2 | Organizer | Wrap 0.0025 HYPE → WHYPE | [`0x0721efad…126717`](https://elysium.kinetiq.xyz/tx/0x0721efadf0f2552a2b0c81873524f4a211d2b2d3a30fdb0589b6d45611126717) | 57,647 |
| 3 | Organizer | Approve Potluck for 0.0025 WHYPE | [`0xc1f8368f…9f2382`](https://elysium.kinetiq.xyz/tx/0xc1f8368f73df87d7c60e4e1cc75b85fed3f0b159ca02983e48bb111cdf9f2382) | 53,425 |
| 4 | Organizer | Bring 0.0025 WHYPE to leg 3 (WHYPE is now 50% full) | [`0x4fbb637f…97585d`](https://elysium.kinetiq.xyz/tx/0x4fbb637f3aef769164548e76a51bc18e35854c6c2952666bac9c63f27a97585d) | 240,263 |

Total: 4 transactions, 870,147 gas at 0.5 gwei, 0.00044 HYPE (≈ $0.03). The deployer went from 0.00924 to 0.00630
HYPE. The 0.0025 HYPE seed is not spent: it becomes shares if the pot cooks, or comes back as a refund after the
deadline.

Reproduce with `script/Pot2.s.sol` (forge broadcast record committed under `broadcast/Pot2.s.sol/99901/`).
