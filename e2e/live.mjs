// Read-only smoke test of the deployed app against Elysium mainnet. The injected wallet can read but never sign.
// Usage: APP_URL=https://potluck-puce-psi.vercel.app node e2e/live.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const APP = process.env.APP_URL || "https://potluck-puce-psi.vercel.app";
const SHOTS = new URL("../screenshots/live/", import.meta.url).pathname;
const ADA = "0x54D0DA8E52BeE463b60f272006047aDf508d8b20";

function readOnlyWallet(acct) {
  const RPC = "https://rpc.montramarkets.xyz";
  let id = 1;
  const call = async (method, params) => {
    const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: id++, method, params: params ?? [] }) });
    const j = await r.json();
    if (j.error) { const e = new Error(j.error.message); e.code = j.error.code; throw e; }
    return j.result;
  };
  window.ethereum = {
    isMetaMask: true,
    request: async ({ method, params }) => {
      switch (method) {
        case "eth_requestAccounts": case "eth_accounts": return [acct];
        case "eth_chainId": return "0x1863d";
        case "net_version": return "99901";
        case "wallet_switchEthereumChain": case "wallet_addEthereumChain": return null;
        case "wallet_requestPermissions": case "wallet_getPermissions": return [{ parentCapability: "eth_accounts" }];
        case "eth_sendTransaction": case "eth_signTypedData_v4": case "personal_sign":
          throw Object.assign(new Error("read-only test wallet"), { code: 4001 });
        default: return call(method, params);
      }
    },
    on() {}, removeListener() {},
  };
}

const fails = [];
const check = (ok, msg) => { console.log(ok ? "ok  " : "FAIL", msg); if (!ok) fails.push(msg); };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const shot = (n) => page.screenshot({ path: `${SHOTS}${n}.png`, fullPage: true });

// 1. Pots list, no wallet
await page.goto(APP + "/", { waitUntil: "networkidle" });
await page.getByText("Holiday Potluck").first().waitFor({ timeout: 30_000 });
const home = await page.locator("main").innerText();
check(home.includes("Holiday Potluck") && home.includes("Potluck canary"), "home lists pot #0 and pot #1 from mainnet");
await shot("01-pots");

// 2. Pot #1, no wallet
await page.goto(APP + "/pot/1", { waitUntil: "networkidle" });
await page.getByText(/cooked/i).first().waitFor({ timeout: 30_000 });
await page.waitForTimeout(2500);
const pot = await page.locator("main").innerText();
for (const s of ["wNVDAx", "wSPYx", "wQQQx", "WHYPE"]) check(pot.includes(s), `pot #1 shows ${s}`);
check(/0x5aA3/i.test(pot) || (await page.locator('a[href*="0x5aA39D848e92C631aA00Ee681ABc7834136491cA" i]').count()) > 0, "pot #1 links composite 0x5aA3…91cA");
check(/4 contributors|contributors[^\n]*4/i.test(pot) || pot.split(/0x54D0|0x7686|0x6447|0xFb2e/i).length - 1 >= 4, "pot #1 shows the 4 contributors");
await shot("02-pot1-cooked");

// 3. Pot #1 as Ada (already claimed)
const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
await ctx2.addInitScript(readOnlyWallet, ADA);
const p2 = await ctx2.newPage();
p2.on("pageerror", (e) => errors.push("[ada] " + e.message));
await p2.goto(APP + "/pot/1", { waitUntil: "networkidle" });
const btn = p2.getByRole("button", { name: "Connect wallet" }), acct = p2.getByTestId("account");
await btn.or(acct).first().waitFor({ timeout: 30_000 });
if (await btn.isVisible()) await btn.click();
await acct.waitFor({ timeout: 30_000 });
await p2.waitForTimeout(4000);
const ada = await p2.locator("main").innerText();
check(/claimed/i.test(ada), "Ada sees her slice as claimed");
check(/0\.2275|0\.2276/.test(ada), "Ada sees 0.2276 POTLUCK");
await p2.screenshot({ path: `${SHOTS}03-pot1-as-contributor.png`, fullPage: true });
console.log("---- Ada view ----\n" + ada.slice(0, 1500));

// 4. Open page loads Montra's priced tokens through the proxy
await page.goto(APP + "/open", { waitUntil: "networkidle" });
await page.waitForTimeout(3000);
const open = await page.locator("main").innerText();
check(/wNVDAx/.test(open) && /\$/.test(open), "open page lists Montra tokens with prices");
await shot("04-open");

// 5. How it works, bad pot id
await page.goto(APP + "/how", { waitUntil: "networkidle" });
check((await page.locator("svg").count()) > 0, "how-it-works renders its diagram");
await page.goto(APP + "/pot/999", { waitUntil: "networkidle" });
await page.waitForTimeout(3000);
check(/not found|no pot|doesn.t exist/i.test(await page.locator("main").innerText()), "unknown pot 999 handled");

check(errors.length === 0, "no page errors" + (errors.length ? ": " + errors.slice(0, 5).join(" | ") : ""));
await browser.close();
console.log(fails.length ? `LIVE FAIL (${fails.length})` : "LIVE OK");
process.exit(fails.length ? 1 : 0);
