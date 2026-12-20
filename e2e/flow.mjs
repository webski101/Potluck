// End-to-end: drives the real UI against an anvil fork of Elysium, clicking real transactions.
// Usage: node e2e/flow.mjs  (with anvil on :8545 from setup-fork.sh and the app on :3000)
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const APP = process.env.APP_URL || "http://localhost:3000";
const RPC = "http://127.0.0.1:8545";
const SHOTS = new URL("../screenshots/", import.meta.url).pathname;
const ACCT = {
  organizer: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
  alice: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  bob: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
  carol: "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
};

const rpc = async (method, params = []) => {
  const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = await r.json();
  if (j.error) throw new Error(j.error.message);
  return j.result;
};

function injectWallet(acct) {
  const RPC = "http://127.0.0.1:8545";
  let id = 1;
  const call = async (method, params) => {
    const r = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: id++, method, params: params ?? [] }) });
    const j = await r.json();
    if (j.error) { const e = new Error(j.error.message); e.code = j.error.code; e.data = j.error.data; throw e; }
    return j.result;
  };
  window.ethereum = {
    isMetaMask: true,
    request: async ({ method, params }) => {
      switch (method) {
        case "eth_requestAccounts":
        case "eth_accounts": return [acct];
        case "eth_chainId": return "0x1863d";
        case "net_version": return "99901";
        case "wallet_switchEthereumChain":
        case "wallet_addEthereumChain": return null;
        case "wallet_requestPermissions":
        case "wallet_getPermissions": return [{ parentCapability: "eth_accounts" }];
        case "eth_sendTransaction": return call("eth_sendTransaction", [{ ...params[0], from: acct }]);
        default: return call(method, params);
      }
    },
    on() {}, removeListener() {},
  };
}

const browser = await chromium.launch();
async function as(who) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await ctx.addInitScript(injectWallet, ACCT[who]);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log(`[${who}] pageerror`, e.message));
  return page;
}
async function connect(page) {
  const btn = page.getByRole("button", { name: "Connect wallet" });
  const acct = page.getByTestId("account");
  await btn.or(acct).first().waitFor({ timeout: 30_000 });
  if (await btn.isVisible()) await btn.click();
  await acct.waitFor({ timeout: 30_000 });
}
const shot = async (page, name) => {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}${name}.png`, fullPage: true });
};
const step = (s) => console.log("✓", s);

// 1. Organizer opens a pot through the UI
const org = await as("organizer");
await org.goto(`${APP}/open`);
await connect(org);
const pick = (sym) => org.locator(".token").filter({ has: org.locator("b", { hasText: new RegExp(`^${sym}$`) }) });
for (const s of ["WHYPE", "wNVDAx", "wSPYx"]) await pick(s).click();
await org.getByTestId("open-amount-WHYPE").fill("0.005");
await org.getByTestId("open-amount-wNVDAx").fill("0.0021");
await org.getByTestId("open-amount-wSPYx").fill("0.0005");
await org.getByTestId("open-name").fill("Holiday Potluck");
await org.getByTestId("open-symbol").fill("POTLUCK");
await org.waitForTimeout(500);
await shot(org, "02-open-a-pot");
await org.getByTestId("open-submit").click();
await org.waitForURL(/\/pot\/\d+$/, { timeout: 30_000 });
const potUrl = org.url();
step(`opened ${potUrl}`);

// 2. Each participant brings one dish (approve + contribute); Bob also takes his back once and returns
async function bring(page, leg, amount) {
  const box = page.getByTestId(`leg-${leg}`);
  await box.getByTestId(`amount-${leg}`).fill(amount);
  await box.getByTestId(`approve-${leg}`).click();
  await box.getByTestId(`contribute-${leg}`).waitFor({ timeout: 30_000 });
  await box.getByTestId(`amount-${leg}`).fill(amount);
  await box.getByTestId(`contribute-${leg}`).click();
  await box.getByTestId(`withdraw-${leg}`).waitFor({ timeout: 30_000 });
}
const alice = await as("alice");
await alice.goto(potUrl); await connect(alice);
await bring(alice, 2, "0.005");
step("alice brought WHYPE");

const bob = await as("bob");
await bob.goto(potUrl); await connect(bob);
await bring(bob, 0, "0.001");
await bob.getByTestId("withdraw-0").click();
await bob.getByTestId("leg-0").getByText("you brought 0 ·").waitFor({ timeout: 30_000 });
step("bob brought and took back 0.001 wNVDAx");
await bring(bob, 0, "0.0021");
step("bob brought wNVDAx");

const carol = await as("carol");
await carol.goto(potUrl); await connect(carol);
await bring(carol, 1, "0.0005");
step("carol brought wSPYx");
await carol.getByTestId("cook").waitFor({ timeout: 30_000 });
await carol.waitForTimeout(800);
await shot(carol, "03-pot-ready-to-cook");

// 3. Carol cooks
await carol.getByTestId("cook").click();
await carol.getByTestId("composite-link").waitFor({ timeout: 60_000 });
step("cooked");

// 4. Everyone claims
for (const [name, page] of [["carol", carol], ["alice", alice], ["bob", bob]]) {
  await page.reload(); await connect(page);
  await page.getByTestId("claim").click();
  await page.getByText("You have claimed your shares.").waitFor({ timeout: 30_000 });
  step(`${name} claimed`);
}
await alice.waitForTimeout(800);
await shot(alice, "04-pot-cooked-claimed");

// 5. Pots list and how-it-works
await org.goto(APP); await org.getByTestId("pot-card").first().waitFor();
await shot(org, "01-pots");
await org.goto(`${APP}/how`); await shot(org, "05-how-it-works");

// 6. Refund path: a pot that misses its deadline
const deadline = Number((await rpc("eth_getBlockByNumber", ["latest", false])).timestamp) + 300;
await org.goto(`${APP}/open`); await connect(org);
await pick("WHYPE").click(); await pick("wQQQx").click();
await org.getByTestId("open-amount-WHYPE").fill("0.002");
await org.getByTestId("open-amount-wQQQx").fill("0.0005");
await org.getByTestId("open-weight-WHYPE").fill("50");
await org.getByTestId("open-weight-wQQQx").fill("50");
await org.getByTestId("open-name").fill("Too slow");
await org.getByTestId("open-symbol").fill("SLOW");
await org.getByTestId("open-deadline").fill(new Date((deadline + 60) * 1000).toISOString().slice(0, 16));
await org.getByTestId("open-submit").click();
await org.waitForURL(/\/pot\/\d+$/, { timeout: 30_000 });
const slowUrl = org.url();
await alice.goto(slowUrl); await connect(alice);
const whypeLeg = (await alice.locator('[data-testid^="leg-"]').filter({ hasText: "WHYPE" }).getAttribute("data-testid")).split("-")[1];
await bring(alice, whypeLeg, "0.002");
await rpc("evm_increaseTime", [3600]); await rpc("evm_mine");
await alice.reload(); await connect(alice);
await alice.getByTestId("refund").click();
await alice.getByText("Done.").first().waitFor({ timeout: 30_000 });
await alice.waitForTimeout(800);
await shot(alice, "06-pot-expired-refunded-unfair-weights");
const fairText = await alice.getByTestId("fairness").innerText();
if (!fairText.includes("Check the weights")) throw new Error("fairness check did not flag 50/50 weights: " + fairText);
step("fairness check flagged the 50/50 pot");
step("alice refunded from the expired pot");

await browser.close();
console.log("E2E OK");
