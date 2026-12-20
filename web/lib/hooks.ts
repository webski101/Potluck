"use client";
import { useQuery } from "@tanstack/react-query";
import { useReadContract, useReadContracts } from "wagmi";
import { erc20Abi, type Address } from "viem";
import { potluckAbi } from "./abis";
import { POTLUCK } from "./chain";
import { fetchAssets } from "./montra";

export function useMontraAssets() {
  return useQuery({ queryKey: ["montra-assets"], queryFn: fetchAssets, refetchInterval: 60_000 });
}

export type TokenMeta = { address: Address; symbol: string; decimals: number };

/// symbol() and decimals() of each token, from the chain.
export function useTokenMeta(tokens: readonly Address[] | undefined) {
  const list = tokens ?? [];
  const q = useReadContracts({
    allowFailure: true,
    contracts: list.flatMap((t) => [
      { address: t, abi: erc20Abi, functionName: "symbol" } as const,
      { address: t, abi: erc20Abi, functionName: "decimals" } as const,
    ]),
    query: { enabled: list.length > 0, staleTime: Infinity },
  });
  const meta: TokenMeta[] = list.map((t, i) => ({
    address: t,
    symbol: (q.data?.[2 * i]?.result as string | undefined) ?? "?",
    decimals: Number((q.data?.[2 * i + 1]?.result as number | undefined) ?? 18),
  }));
  return { meta, ready: q.isSuccess };
}

export function usePotCount() {
  return useReadContract({ address: POTLUCK, abi: potluckAbi, functionName: "potCount", query: { refetchInterval: 8_000 } });
}

export function usePot(id: bigint, enabled = true) {
  return useReadContract({ address: POTLUCK, abi: potluckAbi, functionName: "pot", args: [id], query: { enabled, refetchInterval: 6_000, retry: 1 } });
}

export function usePotsPage(start: bigint, n: bigint, enabled: boolean) {
  return useReadContract({
    address: POTLUCK,
    abi: potluckAbi,
    functionName: "potsPage",
    args: [start, n],
    query: { enabled, refetchInterval: 8_000 },
  });
}
