import { createConfig, http } from "wagmi";
import { injected } from "@wagmi/core";
import { elysium, RPC_URL } from "./chain";

export const config = createConfig({
  chains: [elysium],
  connectors: [injected()],
  transports: { [elysium.id]: http(RPC_URL, { batch: { batchSize: 50 } }) },
  batch: { multicall: { batchSize: 1024 * 8 } },
  ssr: true,
});

declare module "wagmi" {
  interface Register {
    config: typeof config;
  }
}
