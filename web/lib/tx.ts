"use client";
import { useState } from "react";
import { useConfig } from "wagmi";
import { waitForTransactionReceipt, writeContract } from "wagmi/actions";
import { BaseError, ContractFunctionRevertedError, type Abi, type Address } from "viem";
import { useQueryClient } from "@tanstack/react-query";

export type TxState = { status: "idle" | "signing" | "pending" | "done" | "error"; hash?: `0x${string}`; error?: string };

export function explainError(e: unknown): string {
  if (e instanceof BaseError) {
    const revert = e.walk((x) => x instanceof ContractFunctionRevertedError) as ContractFunctionRevertedError | null;
    if (revert?.data?.errorName) return `${revert.data.errorName}${revert.data.args?.length ? `(${revert.data.args.join(", ")})` : ""}`;
    return e.shortMessage;
  }
  return e instanceof Error ? e.message : String(e);
}

/// Sends one contract write, waits for its receipt, then refreshes every on-chain read.
export function useTx() {
  const config = useConfig();
  const qc = useQueryClient();
  const [state, setState] = useState<TxState>({ status: "idle" });
  async function send(req: { address: Address; abi: Abi | readonly unknown[]; functionName: string; args?: readonly unknown[]; value?: bigint }) {
    try {
      setState({ status: "signing" });
      const hash = await writeContract(config, req as never);
      setState({ status: "pending", hash });
      const r = await waitForTransactionReceipt(config, { hash });
      if (r.status !== "success") throw new Error("transaction reverted");
      setState({ status: "done", hash });
      await qc.invalidateQueries();
      return r;
    } catch (e) {
      setState((s) => ({ status: "error", hash: s.hash, error: explainError(e) }));
      return null;
    }
  }
  return { state, send, reset: () => setState({ status: "idle" }) };
}
