// Records the demo video's scenes as full-resolution frames from Chromium's screencast.
//   live scenes:  the production app on Elysium mainnet, with a read-only wallet (it can never sign)
//   fork scenes:  the same app on an anvil fork of mainnet (demo/prep-fork.sh), clicking real transactions
// Usage: node demo/record.mjs <voDir> <outDir>
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");

const [VO = "demo/vo", OUT = "demo/out"] = process.argv.slice(2);
const PROD = "https://potluck-puce-psi.vercel.app";
const LOCAL = "http://localhost:3000";
const CARDS = "file://" + path.resolve("demo/cards");
const ADA = "0x54D0DA8E52BeE463b60f272006047aDf508d8b20"; // a pot #1 contributor (read-only here)
const CAROL = "0x90F79bf6EB2c4f870365E785982E1f101E93b906"; // anvil test account 3
const LEAD = 0.35, TAIL = 0.6, Z = 4 / 3; // Z: page zoom, see cursor()
const vo = (n) => Number(execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 ${VO}/${n}.wav`).toString());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

function wallet([acct, rpc, readOnly]) {
  let id = 1;
  const call = async (m, p) => {
    const r = await fetch(rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: id++, method: m, params: p ?? [] }) });
    const j = await r.json();
    if (j.error) throw Object.assign(new Error(j.error.message), { code: j.error.code, data: j.error.data });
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
        case "eth_sendTransaction":
          if (readOnly) throw Object.assign(new Error("read-only"), { code: 4001 });
          return call("eth_sendTransaction", [{ ...params[0], from: acct }]);
        default: return call(method, params);
      }
    },
    on() {}, removeListener() {},
  };
}

function cursor() {
  const mk = () => {
    if (document.getElementById("__cur")) return;
    const c = document.createElement("div");
    c.id = "__cur";
    c.innerHTML = '<svg width="36" height="36" viewBox="0 0 24 24"><path d="M4 2.5 19.5 11l-6.8 1.7L9 19.8z" fill="#fff" stroke="#0b0d10" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, { position: "fixed", left: "0", top: "0", zIndex: 2147483647, pointerEvents: "none", transform: `translate(${window.__cx ?? -80}px,${window.__cy ?? -80}px)`, filter: "drop-shadow(0 3px 6px rgba(0,0,0,.55))" });
    document.documentElement.appendChild(c);
  };
  window.addEventListener("mousemove", (e) => { window.__cx = e.clientX - 5; window.__cy = e.clientY - 3; mk(); document.getElementById("__cur").style.transform = `translate(${window.__cx}px,${window.__cy}px)`; }, true);
  window.addEventListener("mousedown", (e) => {
    const r = document.createElement("div");
    Object.assign(r.style, { position: "fixed", left: e.clientX - 26 + "px", top: e.clientY - 26 + "px", width: "52px", height: "52px", borderRadius: "50%", border: "2.5px solid #ff9b3d", background: "rgba(255,155,61,.15)", zIndex: 2147483646, pointerEvents: "none", transition: "transform .55s cubic-bezier(.2,.8,.2,1), opacity .55s ease" });
    document.documentElement.appendChild(r);
    requestAnimationFrame(() => requestAnimationFrame(() => { r.style.transform = "scale(1.9)"; r.style.opacity = "0"; }));
    setTimeout(() => r.remove(), 700);
  }, true);
  // no scrollbars in the film; the page is laid out at 1440x810 and zoomed 4/3 to fill a 1080p frame
  // (Chromium's screencast ignores deviceScaleFactor, so the zoom is what gives full-resolution frames)
  const st = document.createElement("style");
  st.textContent = "::-webkit-scrollbar{display:none} html{scrollbar-width:none} " +
    (location.protocol === "file:" ? "html{zoom:1.333333} html,body{width:1440px!important;height:810px!important} #__cur{display:none!important}" : "body{zoom:1.333333}");
  document.addEventListener("DOMContentLoaded", () => document.head.appendChild(st));
}

const browser = await chromium.launch();
async function newPage(walletArgs) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  if (walletArgs) await ctx.addInitScript(wallet, walletArgs);
  await ctx.addInitScript(cursor);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  page.__m = { x: 1467, y: 213 };
  return page;
}

// ---------- capture ----------
const segments = [];
async function capture(page, name, scene, kind, fn, minDur) {
  const dir = path.join(OUT, name);
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  let n = 0;
  cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
    const f = `${String(n++).padStart(5, "0")}.jpg`;
    fs.writeFileSync(path.join(dir, f), Buffer.from(data, "base64"));
    frames.push({ t: metadata.timestamp, f });
    try { await cdp.send("Page.screencastFrameAck", { sessionId }); } catch {}
  });
  await page.mouse.move(page.__m.x, page.__m.y);
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  await sleep(120);
  // nudge a repaint so the first frame exists
  await page.mouse.move(page.__m.x + 1, page.__m.y);
  const t0 = Date.now() / 1000;
  await fn();
  const left = t0 + minDur - Date.now() / 1000;
  if (left > 0) {
    // keep frames flowing while holding still
    const end = Date.now() + left * 1000;
    while (Date.now() < end) { await page.mouse.move(page.__m.x + (Math.random() > 0.5 ? 0.5 : -0.5), page.__m.y); await sleep(200); }
  }
  const t1 = Date.now() / 1000;
  await cdp.send("Page.stopScreencast");
  await sleep(150);
  await cdp.detach();
  const first = frames.find((f) => f.t >= t0 - 0.15) ?? frames[0];
  const used = frames.filter((f) => f.t >= first.t);
  fs.writeFileSync(path.join(dir, "frames.json"), JSON.stringify({ t0: first.t, t1, frames: used }));
  segments.push({ name, scene, kind, dur: t1 - first.t });
  console.log(`${name.padEnd(10)} ${(t1 - first.t).toFixed(2)}s  ${used.length} frames`);
}

// ---------- gestures ----------
async function moveTo(page, x, y, ms = 650) {
  const { x: sx, y: sy } = page.__m;
  const steps = Math.max(10, Math.round(ms / 16));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    await page.mouse.move(sx + (x - sx) * e, sy + (y - sy) * e);
    await sleep(ms / steps);
  }
  page.__m = { x, y };
}
async function hover(page, loc, ms = 650, dx = 0.5, dy = 0.5) {
  const b = await loc.boundingBox();
  await moveTo(page, b.x + b.width * dx, b.y + b.height * dy, ms);
}
async function click(page, loc, ms = 600) {
  await hover(page, loc, ms);
  await sleep(140);
  await page.mouse.down(); await sleep(70); await page.mouse.up();
}
async function typeIn(page, loc, text) {
  await click(page, loc, 500);
  await loc.pressSequentially(text, { delay: 75 });
}
async function scrollTo(page, y, ms = 900) {
  y = Math.round(y * Z);
  await page.evaluate(([y, ms]) => new Promise((res) => {
    const s = window.scrollY, d = y - s, t0 = performance.now();
    const f = (now) => { const t = Math.min(1, (now - t0) / ms), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; window.scrollTo(0, s + d * e); t < 1 ? requestAnimationFrame(f) : res(); };
    requestAnimationFrame(f);
  }), [y, ms]);
}
async function connect(page) {
  const btn = page.getByRole("button", { name: "Connect wallet" }), acct = page.getByTestId("account");
  await btn.or(acct).first().waitFor({ timeout: 30_000 });
  if (await btn.isVisible()) await btn.click();
  await acct.waitFor({ timeout: 30_000 });
}
const D = (scene) => vo(scene) + LEAD + TAIL;

// ---------- scenes ----------
// 1. intro card
{
  const p = await newPage();
  await p.goto(`${CARDS}/intro.html`, { waitUntil: "load" });
  await p.evaluate(() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 0; }));
  p.__m = { x: -50, y: -50 };
  await capture(p, "intro", "intro", "card", async () => {
    await p.evaluate(() => document.getAnimations().forEach((a) => a.play()));
  }, D("intro"));
  await p.context().close();
}

// 2. home, live
const live = await newPage([ADA, "https://rpc.montramarkets.xyz", true]);
{
  const p = live;
  await p.goto(PROD + "/", { waitUntil: "networkidle" });
  await connect(p);
  await p.getByTestId("pot-card").first().waitFor();
  await p.waitForTimeout(3500);
  await p.mouse.move(1573, 160); p.__m = { x: 1573, y: 160 };
  await capture(p, "home", "home", "live", async () => {
    await sleep(900);
    await hover(p, p.locator(".feat .feat-leg").nth(0), 900, 0.3);
    await hover(p, p.locator(".feat .feat-leg").nth(3), 900, 0.3);
    await sleep(500);
    await hover(p, p.locator(".hero .btn.glow"), 900);
    await sleep(900);
    await scrollTo(p, 560, 1500);
    await hover(p, p.locator(".stats .stat").nth(2), 800);
    await sleep(600);
    await hover(p, p.getByTestId("pot-card").first(), 900);
    await sleep(400);
  }, D("home"));
}

// 3. open, live (never submitted)
{
  const p = live;
  await p.goto(PROD + "/open", { waitUntil: "networkidle" });
  await p.locator(".token").first().waitFor();
  await p.waitForTimeout(1500);
  await scrollTo(p, 0, 10);
  const tok = (s) => p.locator(".token").filter({ has: p.locator("b", { hasText: new RegExp(`^${s}$`) }) });
  p.__m = { x: 933, y: 400 };
  await capture(p, "open", "open", "live", async () => {
    await sleep(400);
    for (const s of ["wNVDAx", "wSPYx", "wQQQx", "WHYPE"]) { await click(p, tok(s), 420); await sleep(120); }
    await sleep(200);
    await scrollTo(p, 470, 900);
    for (const [s, v] of [["wNVDAx", "0.0021"], ["wSPYx", "0.0005"], ["wQQQx", "0.00044"], ["WHYPE", "0.005"]]) {
      await typeIn(p, p.getByTestId(`open-amount-${s}`), v);
    }
    await sleep(300);
    await hover(p, p.locator(".side .alloc"), 700);
    await sleep(500);
    await hover(p, p.getByTestId("open-submit"), 700);
  }, D("open"));
}

// 4–6. bring, cook, claim on the fork
{
  const p = await newPage([CAROL, "http://127.0.0.1:8545", false]);
  await p.goto(LOCAL + "/pot/0", { waitUntil: "networkidle" });
  await connect(p);
  await p.getByTestId("leg-1").waitFor();
  await p.waitForTimeout(2500);
  await scrollTo(p, 300, 10);
  await p.waitForTimeout(300);
  p.__m = { x: 1200, y: 560 };
  await capture(p, "bring", "bring", "fork", async () => {
    await sleep(500);
    await hover(p, p.getByTestId("leg-0"), 600, 0.8, 0.3);
    await typeIn(p, p.getByTestId("amount-1"), "0.0005");
    await sleep(250);
    await click(p, p.getByTestId("approve-1"), 500);
    await p.getByTestId("contribute-1").waitFor({ timeout: 20_000 });
    await sleep(350);
    await click(p, p.getByTestId("contribute-1"), 450);
    await p.getByTestId("cook").waitFor({ timeout: 20_000 });
    await sleep(300);
  }, D("bring"));

  await capture(p, "cook", "cook", "fork", async () => {
    await scrollTo(p, 260, 500);
    await sleep(500);
    await hover(p, p.getByTestId("recipe"), 900, 0.4, 0.4);
    await sleep(500);
    await click(p, p.getByTestId("cook"), 900);
    await p.getByTestId("claim").waitFor({ timeout: 20_000 });
    await sleep(900);
    await hover(p, p.locator(".pothead .pill.ember"), 900);
    await sleep(400);
  }, D("cook"));

  await capture(p, "claim", "claim", "fork", async () => {
    await sleep(300);
    await click(p, p.getByTestId("claim"), 800);
    await p.getByText("You have claimed your shares.").waitFor({ timeout: 20_000 });
    await sleep(600);
    await hover(p, p.getByTestId("holds").locator("li").nth(0), 700, 0.7);
    await hover(p, p.getByTestId("holds").locator("li").nth(2), 700, 0.7);
    await sleep(300);
    await hover(p, p.getByRole("link", { name: /Open on Montra/ }), 700);
  }, D("claim"));
  await p.context().close();
}

// 7. proof, live: pot #1 then the composite on Montra
{
  const p = live;
  await p.goto(PROD + "/pot/1", { waitUntil: "networkidle" });
  await p.getByText("You have claimed your shares.").waitFor();
  await p.waitForTimeout(2500);
  await scrollTo(p, 0, 10);
  p.__m = { x: 933, y: 267 };
  const total = D("proof");
  await capture(p, "proof_a", "proof", "live", async () => {
    await sleep(300);
    await hover(p, p.locator(".pothead h1"), 700, 0.3);
    await sleep(300);
    await hover(p, p.locator(".stats .stat").nth(2), 700);
    await hover(p, p.getByTestId("fairness"), 800, 0.3);
    await sleep(200);
  }, total * 0.5);
  const m = await newPage();
  await m.goto("https://composites.montramarkets.xyz/c/0x5aA39D848e92C631aA00Ee681ABc7834136491cA", { waitUntil: "networkidle" }).catch(() => {});
  await m.waitForTimeout(3500);
  m.__m = { x: 667, y: 267 };
  const used = segments.find((s) => s.name === "proof_a").dur;
  await capture(m, "proof_b", "proof", "live", async () => {
    await sleep(300);
    await hover(m, m.getByText("Holiday Potluck").first(), 800, 0.3);
    await sleep(300);
    await hover(m, m.getByText(/Created by/).first(), 900, 0.7); // the creator is the Potluck contract
    await sleep(500);
    await hover(m, m.getByText("Value per share").first(), 800);
  }, Math.max(3, total - used));
  await m.context().close();
}

// 8. outro card
{
  const p = await newPage();
  await p.goto(`${CARDS}/outro.html`, { waitUntil: "load" });
  await p.evaluate(() => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = 0; }));
  p.__m = { x: -50, y: -50 };
  await capture(p, "outro", "outro", "card", async () => {
    await p.evaluate(() => document.getAnimations().forEach((a) => a.play()));
  }, D("outro") + 1.6);
  await p.context().close();
}

fs.writeFileSync(path.join(OUT, "segments.json"), JSON.stringify(segments, null, 1));
await browser.close();
console.log("RECORDED", segments.length, "segments");
