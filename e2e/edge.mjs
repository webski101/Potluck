// Edge cases, run after flow.mjs on the same anvil fork (pots 0 and 1 exist).
import { createRequire } from "node:module";
const { chromium, devices } = createRequire(import.meta.url)("playwright");

const APP = process.env.APP_URL || "http://localhost:3000";
const RPC = "http://127.0.0.1:8545";
const SHOTS = new URL("../screenshots/", import.meta.url).pathname;
const A = {
  organizer: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
  alice: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  bob: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
};
const PM = "0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1";
const MONTRA = "0x063F7Cc5339f92a5FD7BaF3D22233044FdA1F327";
const KNTQ = "0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0";

let rid = 1;
const rpc = async (method, params = []) => {
  const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: rid++, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(`${method}: ${j.error.message}`);
  return j.result;
};
const pad = (x) => x.toLowerCase().replace(/^0x/, "").padStart(64, "0");
async function pmTransfer(token, to, amount) {
  await rpc("anvil_impersonateAccount", [PM]);
  const hash = await rpc("eth_sendTransaction", [{ from: PM, to: token, data: "0xa9059cbb" + pad(to) + amount.toString(16).padStart(64, "0") }]);
  await rpc("anvil_stopImpersonatingAccount", [PM]);
  return hash;
}

function injectWallet([acct, chainHex]) {
  let id = 1;
  const call = async (method, params) => {
    const r = await fetch("http://127.0.0.1:8545", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: id++, method, params: params ?? [] }) });
    const j = await r.json();
    if (j.error) { const e = new Error(j.error.message); e.code = j.error.code; e.data = j.error.data; throw e; }
    return j.result;
  };
  window.ethereum = {
    isMetaMask: true,
    request: async ({ method, params }) => {
      switch (method) {
        case "eth_requestAccounts": case "eth_accounts": return [acct];
        case "eth_chainId": return chainHex;
        case "wallet_switchEthereumChain": case "wallet_addEthereumChain": return null;
        case "wallet_requestPermissions": case "wallet_getPermissions": return [{ parentCapability: "eth_accounts" }];
        case "eth_sendTransaction": return call("eth_sendTransaction", [{ ...params[0], from: acct }]);
        default: return call(method, params);
      }
    },
    on() {}, removeListener() {},
  };
}

const browser = await chromium.launch();
let failures = 0;
async function check(name, fn) {
  try { await fn(); console.log("✓", name); } catch (e) { failures++; console.log("✗", name, "—", e.message.split("\n")[0]); }
}
async function page(who, { chain = "0x1863d", ctxOpts = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...ctxOpts });
  if (who) await ctx.addInitScript(injectWallet, [A[who], chain]);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => { console.log(`  [${who}] pageerror`, e.message); });
  return p;
}
async function connect(p) {
  const btn = p.getByRole("button", { name: "Connect wallet" });
  const acct = p.getByTestId("account");
  await btn.or(acct).first().waitFor({ timeout: 30_000 });
  if (await btn.isVisible()) await btn.click();
  await acct.waitFor({ timeout: 30_000 });
}
const T = { timeout: 30_000 };

await check("non-numeric pot id shows a message, not a crash", async () => {
  const p = await page("alice");
  await p.goto(`${APP}/pot/abc`);
  await p.getByText("is not a pot number").waitFor(T);
});

await check("unknown pot id says there is no such pot", async () => {
  const p = await page("alice");
  await p.goto(`${APP}/pot/999`);
  await p.getByText("There is no pot #999 yet.").waitFor(T);
});

await check("no wallet: pots still load, connect says no wallet found", async () => {
  const p = await page(null);
  await p.goto(APP);
  await p.getByTestId("pot-card").first().waitFor(T);
  await p.getByTestId("no-wallet").waitFor(T);
  await p.goto(`${APP}/pot/0`);
  await p.getByTestId("recipe").waitFor(T);
  await p.getByText("Connect a wallet to take part.").first().waitFor(T);
});

await check("wrong chain: header offers the switch, actions are held back", async () => {
  const p = await page("alice", { chain: "0x1" });
  await p.goto(`${APP}/pot/1`);
  await connect(p);
  await p.getByRole("button", { name: "Switch to Elysium" }).waitFor(T);
  await p.getByText("Switch your wallet to Elysium").first().waitFor(T);
});

await check("Montra API down: fairness says prices unavailable, page still works", async () => {
  const p = await page("alice");
  await p.route("**/api/montra/**", (r) => r.fulfill({ status: 503, body: "{}" }));
  await p.goto(`${APP}/pot/0`);
  await p.getByTestId("fairness").getByText("Not every leg has a price").waitFor(T);
  await p.getByTestId("composite-link").waitFor(T);
});

await check("API proxy refuses unlisted paths", async () => {
  const r1 = await fetch(`${APP}/api/montra/wallets/0x0000000000000000000000000000000000000000/composites`);
  const r2 = await fetch(`${APP}/api/montra/composites/assets`);
  if (r1.status !== 404) throw new Error(`unlisted path gave ${r1.status}`);
  if (r2.status !== 200) throw new Error(`assets gave ${r2.status}`);
});

await check("wrap HYPE helper wraps through the UI", async () => {
  const p = await page("organizer");
  await p.goto(`${APP}/open`); await connect(p);
  await p.locator(".token").filter({ has: p.locator("b", { hasText: /^WHYPE$/ }) }).click();
  await p.getByTestId("wrap-amount").fill("0.001");
  await p.getByRole("button", { name: "Wrap" }).click();
  await p.locator(".wrap-hype").getByText("Done.").waitFor(T);
  await p.locator(".wrap-hype").getByText(/0\.001 WHYPE/).waitFor(T);
});

let claimPot;
await check("claim-leg pot: MONTRA flagged, KNTQ auto-added, opened via UI", async () => {
  const p = await page("organizer");
  await p.goto(`${APP}/open`); await connect(p);
  const tok = (s) => p.locator(".token").filter({ has: p.locator("b", { hasText: new RegExp(`^${s}$`) }) });
  // Whatever Montra currently marks untrusted must start greyed out (MONTRA itself was untrusted until Montra began
  // trusting its launch price, so read the flag from the API rather than assuming it).
  const list = (await (await p.request.get(`${APP}/api/montra/composites/assets`)).json()).assets;
  await tok("MONTRA").waitFor(T);
  const untrusted = list.find((a) => !a.trusted && !a.blocked && a.kind !== "composite");
  if (untrusted && !(await tok(untrusted.symbol).first().isDisabled())) throw new Error(`untrusted ${untrusted.symbol} should start greyed out`);
  if (list.find((a) => a.symbol === "MONTRA")?.trusted === false && !(await tok("MONTRA").isDisabled())) throw new Error("untrusted MONTRA should start greyed out");
  await p.getByText("include untrusted (launch) tokens").click();
  await tok("MONTRA").click();
  await p.getByTestId("open-amount-MONTRA").fill("50");
  await p.getByText("claim leg (collect its rewards)").click();
  await p.getByTestId("open-amount-KNTQ").waitFor(T); // reward token added at MIN_UNITS
  await p.getByTestId("open-name").fill("Launch Pot");
  await p.getByTestId("open-symbol").fill("LPOT");
  await p.waitForTimeout(400);
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.screenshot({ path: `${SHOTS}07-open-claim-leg.png`, fullPage: true });
  await p.getByTestId("open-submit").click();
  await p.waitForURL(/\/pot\/\d+$/, T);
  claimPot = p.url();
  await p.getByText("claim leg").first().waitFor(T);
  if (list.find((a) => a.symbol === "MONTRA")?.trusted === false)
    await p.getByText("launch token: priced from its pool (untrusted)").waitFor(T);
});

await check("claim-leg pot: over-target input is refused, then fill, cook, claim via UI", async () => {
  await pmTransfer(MONTRA, A.alice, 60n * 10n ** 18n);
  await pmTransfer(KNTQ, A.bob, 1_000_000n);
  const al = await page("alice");
  await al.goto(claimPot); await connect(al);
  const legM = al.getByTestId("leg-0");
  await legM.getByTestId("amount-0").fill("55");
  await legM.getByText("More than the leg still needs").waitFor(T);
  if (!(await legM.getByTestId("approve-0").isDisabled())) throw new Error("approve should be disabled over target");
  await legM.getByTestId("amount-0").fill("50");
  await legM.getByTestId("approve-0").click();
  await legM.getByTestId("contribute-0").waitFor(T);
  await legM.getByTestId("contribute-0").click();
  await legM.getByTestId("withdraw-0").waitFor(T);
  const bo = await page("bob");
  await bo.goto(claimPot); await connect(bo);
  const legK = bo.getByTestId("leg-1");
  await legK.getByRole("button", { name: "max" }).click();
  await legK.getByTestId("approve-1").click();
  await legK.getByTestId("contribute-1").waitFor(T);
  await legK.getByTestId("contribute-1").click();
  await bo.getByTestId("cook").waitFor(T);
  await bo.getByTestId("cook").click();
  await bo.getByTestId("composite-link").waitFor({ timeout: 60_000 });
  await bo.reload(); await connect(bo);
  await bo.getByTestId("claim").click();
  await bo.getByText("You have claimed your shares.").waitFor(T);
  await al.reload(); await connect(al);
  await al.getByTestId("claim").click();
  await al.getByText("You have claimed your shares.").waitFor(T);
});

await check("mobile layout renders the pot page", async () => {
  const ctx = await browser.newContext({ ...devices["iPhone 13"] });
  await ctx.addInitScript(injectWallet, [A.alice, "0x1863d"]);
  const p = await ctx.newPage();
  await p.goto(`${APP}/pot/0`);
  await p.getByTestId("recipe").waitFor(T);
  // the layout viewport widens to fit overflowing content, so compare with the device's own width
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - screen.width);
  await p.screenshot({ path: `${SHOTS}08-mobile-pot.png`, fullPage: true });
  if (overflow > 2) throw new Error(`page scrolls sideways by ${overflow}px`);
});

await browser.close();
console.log(failures ? `${failures} FAILED` : "EDGE OK");
process.exit(failures ? 1 : 0);
