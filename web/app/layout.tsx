import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { Providers } from "./providers";
import { Header } from "@/components/Header";
import { POTLUCK, addrUrl } from "@/lib/chain";

export const metadata: Metadata = {
  title: "Potluck · crowd-built Montra composites",
  description: "Everyone brings one token. Potluck cooks them into a new Montra composite and splits its shares. No vault, no oracle, no admin.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>
        <Providers>
          <Header />
          <main>{children}</main>
          <footer className="foot">
            <div className="in">
              <span>
                No price is read on chain: the split is the organiser&apos;s stated weights, and joining is consent. Prices
                shown come from Montra&apos;s API.
              </span>
              <span className="row" style={{ gap: 16 }}>
                <a href="/potluck-demo.mp4" target="_blank" rel="noreferrer">Demo video ↗</a>
                <a href={addrUrl(POTLUCK)} target="_blank" rel="noreferrer">Contract ↗</a>
                <a href="https://composites.montramarkets.xyz" target="_blank" rel="noreferrer">Montra ↗</a>
                <a href="https://github.com/webski101/potluck" target="_blank" rel="noreferrer">GitHub ↗</a>
              </span>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
