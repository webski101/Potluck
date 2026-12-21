# Demo video (86 s)

**[Watch it](https://potluck-puce-psi.vercel.app/potluck-demo.mp4)** ([`web/public/potluck-demo.mp4`](web/public/potluck-demo.mp4)): 1920×1080, 30 fps, H.264 + AAC, voice-over and burned-in subtitles.

Every shot is the real app, driven by a script, not a mock-up:

- **LIVE · ELYSIUM MAINNET** shots are https://potluck-puce-psi.vercel.app reading mainnet, with a read-only wallet
  set to Ada, one of pot #1's contributors. It cannot sign, and nothing is submitted.
- **LOCAL FORK OF ELYSIUM MAINNET** shots are the same app on an anvil fork of mainnet, with the real Potluck code and
  the real Montra factory and tokens. There, a third wallet brings the last dish, cooks and claims, with real transactions
  on the fork. This shows the whole flow without spending mainnet funds; the mainnet version of the same flow is pot #1
  in [DEMO.md](DEMO.md).

| Time | Scene | On screen | Narration |
|---|---|---|---|
| 0:00 | Intro | Title card, then **38 / 41** and a grid of the 41 community composites, with 3 lit. | "Montra composites are baskets of tokens, minted and redeemed in kind. But thirty-eight of the forty-one community composites have never reached a single holder beyond the wallet that made them." |
| 0:12 | Home | Live home page: the featured cooked pot, the stats and the pots table. | "Potluck lets a crowd build one together. Everyone brings one token. When the pot is full, anyone cooks it into a real Montra composite, and everyone walks away owning the whole basket." |
| 0:25 | Open | Live **Open a pot**: pick wNVDAx, wSPYx, wQQQx, WHYPE; type amounts; weights fill from live prices and the preview turns *fair*. Not submitted. | "An organiser writes the recipe: which tokens, and how much of each. Potluck prices every leg with Montra's live prices, suggests fair weights, and flags anything that's off." |
| 0:36 | Bring | Fork, pot #0 "Winter Potluck", 2 of 3 legs full. Carol types 0.0005 wSPYx, approves, contributes. | "Then people bring what they already hold. Nothing is swapped, nothing is sold, and anyone can take their tokens back, right up until the cook." |
| 0:45 | Cook | The pot reads *Ready to cook*. Click **Cook the pot**; the composite is created. | "When the last leg fills, anyone can press cook. In one transaction, Potluck hands the exact tokens to Montra's factory, and a brand new composite is born." |
| 0:56 | Claim | Click **Claim my shares**; "What your shares hold" lists the tokens inside. | "Each contributor claims their slice, split by the value they brought. From here it's a normal composite: hold it, trade it, or redeem it in kind on Montra." |
| 1:06 | Proof | Live pot #1 "Holiday Potluck" (4 contributors, cooked), then composite 0x5aA3…91cA on Montra, created by the Potluck contract. | "And it's live on Elysium mainnet. Holiday Potluck: four wallets, four tokens, one composite. At the cook, its weights matched Montra's prices to within one basis point." |
| 1:17 | Outro | No admin · No fee · No oracle · No keeper, the logo, and links to the app, the contract and the repo. | "No admin. No fee. No oracle. No keeper. Potluck. Bring a dish, and leave with a share of the whole meal." |

## Rebuilding it

Everything is in [`demo/`](demo):

1. `bash demo/prep-fork.sh` starts an anvil fork of Elysium, deploys Potluck to it and opens pot #0 with two of its
   three legs filled. It needs the Elysium RPC reachable (`FORK_URL`, default rpc.montramarkets.xyz) and the web app running on :3000 against the fork
   (`web/.env.local`: `NEXT_PUBLIC_POTLUCK_ADDRESS` = the printed address, `NEXT_PUBLIC_RPC_URL=http://127.0.0.1:8545`).
2. `python3 demo/tts.py demo/narration.json <modelDir> <voDir>` writes the voice-over with
   [Kokoro](https://github.com/thewh1teagle/kokoro-onnx) (voice `af_heart`, 1.05×). The model files are
   `kokoro-v1.0.int8.onnx` and `voices-v1.0.bin` from that repo's `model-files-v1.0` release.
3. `node demo/record.mjs <voDir> <recDir>` drives Chromium through each scene and records frames from its screencast.
   Each scene is held for its voice-over, plus a 0.35 s lead and a 0.6 s tail.
4. `python3 demo/render.py <voDir> <recDir> demo/narration.json web/public/potluck-demo.mp4` cuts the film. It speeds up any
   segment that ran long (at most 1.3×, on the typing in *Open*), adds the fades, subtitles and chips, and mixes the
   voice over a quiet pad that ducks under it. The mix is loudness-normalised to −16 LUFS.
