"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { elysium } from "@/lib/chain";
import { short } from "@/lib/format";
import { useEffect, useState } from "react";

export function Header() {
  const path = usePathname();
  const nav = [
    ["/", "Pots"],
    ["/open", "Open a pot"],
    ["/how", "How it works"],
  ] as const;
  return (
    <header className="top">
      <Link href="/" className="brand">
        <span className="logo" aria-hidden>🍲</span> Potluck
        <span className="tag">crowd-built Montra composites</span>
      </Link>
      <nav>
        {nav.map(([href, label]) => (
          <Link key={href} href={href} className={path === href ? "active" : ""}>
            {label}
          </Link>
        ))}
      </nav>
      <Connect />
    </header>
  );
}

function Connect() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const { address, chainId, isConnected } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();
  if (!mounted) return <div className="connect" />;
  if (!isConnected)
    return (
      <div className="connect">
        <button className="btn" disabled={isPending || !connectors[0]} onClick={() => connect({ connector: connectors[0], chainId: elysium.id })}>
          {connectors[0] ? "Connect wallet" : "No wallet found"}
        </button>
      </div>
    );
  return (
    <div className="connect">
      {chainId !== elysium.id ? (
        <button className="btn warn" onClick={() => switchChain({ chainId: elysium.id })}>
          Switch to Elysium
        </button>
      ) : (
        <span className="chip ok">Elysium</span>
      )}
      <button className="btn ghost" title="Disconnect" onClick={() => disconnect()} data-testid="account">
        {short(address!)}
      </button>
    </div>
  );
}
