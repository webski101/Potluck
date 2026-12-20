import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { Header } from "@/components/Header";

export const metadata: Metadata = {
  title: "Potluck · crowd-built Montra composites",
  description: "Bring a dish, leave with a share of the whole meal. Many people each bring one token; Potluck cooks them into a Montra composite and splits its shares.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <Header />
          <main>{children}</main>
          <footer>
            Potluck runs on Elysium and makes real Montra composites. No price is read on chain: the split is the
            organiser&apos;s stated weights, and joining is consent. Prices shown come from Montra&apos;s API.
          </footer>
        </Providers>
      </body>
    </html>
  );
}
