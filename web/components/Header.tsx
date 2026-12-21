"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { elysium } from "@/lib/chain";
import { short } from "@/lib/format";
import { useEffect, useState } from "react";
import { Avatar, Logo } from "./ui";

export function Header() {
  const path = usePathname();
  const nav = [
    ["/", "Pots"],
    ["/open", "Open a pot"],
    ["/how", "How it works"],
  ] as const;
  return (
    <header className="top">
      <Link href="/" className="brand" aria-label="Potluck home">
        <Logo />
        Potluck
        <span className="ver">beta</span>
      </Link>
      <nav className="main">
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
  const [hasWallet, setHasWallet] = useState(false);
  useEffect(() => {
    setMounted(true);
    setHasWallet(typeof window !== "undefined" && !!(window as unknown as { ethereum?: unknown }).ethereum);
  }, []);
  const { address, chainId, isConnected } = useAccount();
  const { connect, connectors, isPending, error: connectError } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, error: switchError, isPending: switching } = useSwitchChain();
  if (!mounted) return <div className="connect" />;
  const net = (
    <span className="net">
      <span className={`dot ${isConnected && chainId !== elysium.id ? "red" : ""}`} />
      Elysium
    </span>
  );
  if (!isConnected) {
    if (!hasWallet)
      return (
        <div className="connect">
          {net}
          <a className="btn ghost" href="https://metamask.io/download/" target="_blank" rel="noreferrer" data-testid="no-wallet">
            No wallet found · get one ↗
          </a>
        </div>
      );
    return (
      <div className="connect">
        {net}
        {/* connect first, on whatever chain the wallet is on; the switch is offered after */}
        <button className="btn" disabled={isPending || !connectors[0]} onClick={() => connect({ connector: connectors[0] })}>
          {isPending ? "Connecting…" : "Connect wallet"}
        </button>
        {connectError && <span className="xs bad" data-testid="connect-error">{connectError.message.split("\n")[0]}</span>}
      </div>
    );
  }
  return (
    <div className="connect">
      {chainId !== elysium.id ? (
        <>
          <button className="btn warn" disabled={switching} onClick={() => switchChain({ chainId: elysium.id })}>
            Switch to Elysium
          </button>
          {switchError && <span className="xs bad" data-testid="switch-error">{switchError.message.split("\n")[0]}</span>}
        </>
      ) : (
        net
      )}
      <button className="btn ghost" title="Disconnect" onClick={() => disconnect()} data-testid="account">
        <Avatar address={address!} size={18} />
        <span className="mono">{short(address!)}</span>
      </button>
    </div>
  );
}
