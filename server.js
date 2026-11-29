const express = require("express");
const { chromium } = require("playwright");
const path = require("path");
const shades = require("./shades.json");

const app = express();
const PORT = process.env.PORT || 3000;
const PRODUCT_URL = "https://www.chanel.com/tw/makeup/p/175194/le-rouge-duo-ultra-tenue-ultrawear-liquid-lip-colour/";
app.use(express.static(path.join(__dirname, "public")));

let lastRun = 0;
let running = false;

function classifyFromPage(text, button) {
  const t = `${text}\n${button?.text || ""}`.toLowerCase();
  const disabled = button?.disabled === true || button?.ariaDisabled === "true";

  if (/暫時缺貨|目前缺貨|缺貨|售罄|無庫存|通知我到貨|到貨通知/.test(t)) return "out_of_stock";
  if (button && !disabled && /新增到購物車|加入購物車|add to bag|add to cart/.test(t)) return "in_stock";
  if (disabled && /新增到購物車|加入購物車|add to bag|add to cart/.test(t)) return "unknown";
  return "unknown";
}

async function inspectShade(page, shade) {
  const label = `${shade.code} - ${shade.name}`;
  try {
    // Select the exact shade option from the product's variant selector.
    const candidates = page.locator('button, [role="button"], a, [tabindex="0"]')
      .filter({ hasText: new RegExp(`^\\s*${shade.code}\\s*[-–]\\s*${shade.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`) });
    let selected = false;
    const count = await candidates.count().catch(() => 0);
    for (let i = 0; i < Math.min(count, 4); i++) {
      const el = candidates.nth(i);
      if (await el.isVisible().catch(() => false)) {
        await el.click({ timeout: 3500 }).catch(() => {});
        selected = true;
        break;
      }
    }
    if (!selected) {
      const textNode = page.getByText(label, { exact: false }).first();
      if (await textNode.isVisible().catch(() => false)) {
        await textNode.click({ timeout: 3500 }).catch(() => {});
        selected = true;
      }
    }
    await page.waitForTimeout(900);

    const button = await page.evaluate(() => {
      const all = [...document.querySelectorAll("button, [role='button'], input[type='submit']")];
      const b = all.find(x => /新增到購物車|加入購物車|add to bag|add to cart/i.test(
        `${x.innerText || ""} ${x.getAttribute("aria-label") || ""} ${x.value || ""}`
      ));
      if (!b) return null;
      return {
        text: `${b.innerText || ""} ${b.getAttribute("aria-label") || ""} ${b.value || ""}`.trim(),
        disabled: !!b.disabled,
        ariaDisabled: b.getAttribute("aria-disabled")
      };
    });
    const bodyText = await page.locator("body").innerText().catch(() => "");
    return {
      code: shade.code, name: shade.name,
      status: classifyFromPage(bodyText, button),
      checkedAt: new Date().toISOString(),
      note: selected ? "" : "未能在官網頁面定位此色號選項"
    };
  } catch (e) {
    return {
      code: shade.code, name: shade.name, status: "unknown",
      checkedAt: new Date().toISOString(), note: "官網頁面未能完成查詢"
    };
  }
}

app.get("/api/stock", async (req, res) => {
  if (running) return res.status(429).json({ error: "查詢正在進行，請稍後再試。" });
  // Protect the official site from rapid repeated refreshes.
  if (Date.now() - lastRun < 15000) {
    return res.status(429).json({ error: "請至少間隔 15 秒再重新查詢，避免對官網造成過度請求。" });
  }
  running = true;
  lastRun = Date.now();
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
    const context = await browser.newContext({
      locale: "zh-TW",
      timezoneId: "Asia/Taipei",
      userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    });
    const page = await context.newPage();
    await page.goto(PRODUCT_URL, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForTimeout(2500);

    const results = [];
    for (const shade of shades) {
      results.push(await inspectShade(page, shade));
    }
    res.json({
      product: "香奈兒超炫耀持色唇萃 超持久液態唇彩",
      productCode: "175194",
      price: "NT$1,700",
      checkedAt: new Date().toISOString(),
      source: PRODUCT_URL,
      results
    });
  } catch (e) {
    res.status(502).json({
      error: "目前無法從 CHANEL 官網取得可驗證的庫存資料。",
      detail: process.env.NODE_ENV === "development" ? String(e) : undefined
    });
  } finally {
    if (browser) await browser.close().catch(() => {});
    running = false;
  }
});

app.get("/health", (_, res) => res.json({ ok: true }));
app.listen(PORT, () => console.log(`CHANEL stock monitor listening on ${PORT}`));
