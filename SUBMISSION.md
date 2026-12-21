# Submission: Montra Holidays, Composites track

**Project name:** Potluck

**Description** (171 / 200 chars)

> Everyone brings one token; Potluck cooks them into a new Montra composite and splits its shares by weight. No vault, oracle, admin or keeper: tokens in, one composite out.

**How it uses composites** (682 / 800 chars)

> Potluck's cook is a single factory.create: the pooled tokens are passed in exactly as the recipe, so the composite is minted in kind with no swap, price or oracle. Potluck then splits that first share by the stated weights, and each contributor holds a plain ERC-20 slice they can redeem in kind (skipMask past a frozen leg), mint more of, or trade. Once claimed, Potluck holds nothing. open() pre-checks every factory rule (sorted, MIN_UNITS, RewardNotHeld for claim legs), so an opened pot can always cook. It turns composites from solo creations (38 of 41 community composites have no holder but their creator) into ones built by groups. Pot #1: 4 wallets, 4 tokens, 1 composite.

**Does it use precompiles?** No

**Links**

1. App: https://potluck-puce-psi.vercel.app
2. Repo: https://github.com/webski101/potluck
3. Demo video (86 s): https://github.com/webski101/potluck/raw/claude/upbeat-davinci-hmu7gc/demo/potluck-demo.mp4 (shot list in [VIDEO.md](VIDEO.md))
4. On-chain proof: https://github.com/webski101/potluck/blob/claude/upbeat-davinci-hmu7gc/DEMO.md

**Contract:** Potluck at `0x8f8613476eC5B6280c08dc96a3b6032DA3ddd980` on Elysium (99901), verified:
https://elysium.kinetiq.xyz/address/0x8f8613476eC5B6280c08dc96a3b6032DA3ddd980
