import { defineChain, type Address } from "viem";

export const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "https://rpc.montramarkets.xyz";
export const EXPLORER = "https://elysium.kinetiq.xyz";
export const MONTRA_APP = "https://composites.montramarkets.xyz";

export const elysium = defineChain({
  id: 99901,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
  blockExplorers: { default: { name: "Kinetiq Explorer", url: EXPLORER } },
  contracts: {
    multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" },
  },
});

export const POTLUCK = (process.env.NEXT_PUBLIC_POTLUCK_ADDRESS ||
  "0x0000000000000000000000000000000000000000") as Address;
export const FACTORY: Address = "0x8263E6DA770ee872c48A57E934Fc633f519205ab";
export const WHYPE: Address = "0xbA876237B0F021A6c6D852d6c26E107997cC5E81";
export const MIN_UNITS = 1_000_000n;
export const FIRST_SHARES = 10n ** 18n - 10n ** 15n;

export const txUrl = (h: string) => `${EXPLORER}/tx/${h}`;
export const addrUrl = (a: string) => `${EXPLORER}/address/${a}`;
export const compositeUrl = (a: string) => `${MONTRA_APP}/c/${a}`;
