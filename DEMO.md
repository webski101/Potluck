# Potluck on Elysium mainnet: every transaction

Chain: Elysium (99901). Explorer: https://elysium.kinetiq.xyz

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
| Cook pot #0 → composite [`0xEC206B70…fb2dE2`](https://elysium.kinetiq.xyz/address/0xEC206B70F5fB33B74d2565AD1433CF94d6fb2dE2) (factory index 44) | [`0xd2accc38…1e1475`](https://elysium.kinetiq.xyz/tx/0xd2accc38cff84fa38402d36feb18d0bb8d1f7d331d229b265613c5e2de1e1475) | 510,954 |
| Claim 0.999 shares | [`0x320128ea…4bca22`](https://elysium.kinetiq.xyz/tx/0x320128ea964739646f9ad494c5c21421db32214faa797b28f58af74a3e4bca22) | 119,468 |

Total: 1,294,870 gas, 0.00065 HYPE.
