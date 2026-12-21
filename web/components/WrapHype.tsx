"use client";
import { useState } from "react";
import { useAccount, useBalance, useReadContract } from "wagmi";
import { erc20Abi } from "viem";
import { WHYPE } from "@/lib/chain";
import { whypeAbi } from "@/lib/abis";
import { fmtUnits, tryParseUnits } from "@/lib/format";
import { useTx } from "@/lib/tx";
import { TxStatus } from "./ui";

/// HYPE → WHYPE, one for one: WHYPE is what a composite holds.
export function WrapHype() {
  const { address } = useAccount();
  const hype = useBalance({ address, query: { enabled: !!address } });
  const whype = useReadContract({ address: WHYPE, abi: erc20Abi, functionName: "balanceOf", args: [address!], query: { enabled: !!address } });
  const [amt, setAmt] = useState("");
  const { state, send } = useTx();
  const v = tryParseUnits(amt, 18);
  return (
    <div className="wrap-hype">
      <div className="row between">
        <b className="small">Wrap HYPE → WHYPE</b>
        <span className="xs dim">1 : 1</span>
      </div>
      <div className="xs muted mono">
        you hold {fmtUnits(hype.data?.value, 18, 4)} HYPE, {fmtUnits(whype.data, 18, 4)} WHYPE
      </div>
      <div className="row tight" style={{ flexWrap: "nowrap" }}>
        <input className="num" placeholder="HYPE to wrap" value={amt} onChange={(e) => setAmt(e.target.value)} data-testid="wrap-amount" />
        <button
          className="btn small ghost"
          disabled={!v || state.status === "signing" || state.status === "pending"}
          onClick={() => send({ address: WHYPE, abi: whypeAbi, functionName: "deposit", value: v! })}
        >
          Wrap
        </button>
      </div>
      <TxStatus s={state} />
    </div>
  );
}
