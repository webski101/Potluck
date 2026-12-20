"use client";
import { useState } from "react";
import { useAccount, useBalance } from "wagmi";
import { WHYPE } from "@/lib/chain";
import { whypeAbi } from "@/lib/abis";
import { fmtUnits, tryParseUnits } from "@/lib/format";
import { useTx } from "@/lib/tx";
import { TxStatus } from "./ui";

/// HYPE → WHYPE, one for one: WHYPE is what a composite holds.
export function WrapHype() {
  const { address } = useAccount();
  const hype = useBalance({ address, query: { enabled: !!address } });
  const whype = useBalance({ address, token: WHYPE, query: { enabled: !!address } } as never);
  const [amt, setAmt] = useState("");
  const { state, send } = useTx();
  const v = tryParseUnits(amt, 18);
  return (
    <div className="wrap-hype">
      <div className="small muted">
        Wrap HYPE → WHYPE · you hold {fmtUnits(hype.data?.value, 18, 4)} HYPE,{" "}
        {fmtUnits((whype.data as { value?: bigint } | undefined)?.value, 18, 4)} WHYPE
      </div>
      <div className="row">
        <input placeholder="HYPE to wrap" value={amt} onChange={(e) => setAmt(e.target.value)} data-testid="wrap-amount" />
        <button
          className="btn small"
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
