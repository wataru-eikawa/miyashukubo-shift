/**
 * 説明書に載せる画面を、デモデータ入りのローカルアプリからまとめて撮影する。
 *
 *   前提: 本番相当のサーバーをデモモードで起動しておくこと
 *     npm run build
 *     MANUAL_DEMO=1 SESSION_SECRET=demo-only-secret-for-manual-screenshots-32chars-min npx next start -p 4600
 *
 *   使い方: node tools/capture-manual.mjs
 *
 * 画像は public/manual/img/*.png に出る。
 * あわせて *.marks.json に「番号ふきだしを置く位置（％）」を書き出すので、
 * 画面を作り変えて撮り直しても、ふきだしの位置がずれない。
 */
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const BASE = process.env.MANUAL_BASE || "http://localhost:4600";
const OUT = path.resolve("public/manual/img");
const PASSWORD = "demo1234";

const CHROME = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
].find((p) => fs.existsSync(p));

if (!CHROME) throw new Error("Chromeが見つかりません");
fs.mkdirSync(OUT, { recursive: true });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function login(page, loginId) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
  await page.select("#login_id", loginId);
  await page.type("#password", PASSWORD);
  await Promise.all([
    page.waitForNavigation({ waitUntil: "networkidle0" }).catch(() => {}),
    page.click('button[type="submit"]'),
  ]);
  await wait(600);
}

/** 指定した要素が画面の上に来るまでスクロールする（戻されることがあるので確認して繰り返す） */
async function scrollTo(page, selector, offset = 10) {
  for (let i = 0; i < 6; i++) {
    const done = await page.evaluate(
      (sel, off) => {
        const el = document.querySelector(sel);
        if (!el) return true;
        const y = el.getBoundingClientRect().top + window.scrollY - off;
        document.scrollingElement.scrollTop = y;
        window.scrollTo(0, y);
        return Math.abs(el.getBoundingClientRect().top - off) < 6;
      },
      selector,
      offset,
    );
    await wait(250);
    if (done) return;
  }
}

/**
 * 画面を撮る。height を渡すと上からその高さだけ、clip を渡すとその範囲だけ撮る。
 * marks を渡すと、指定した要素の中心位置を％で marks.json に書き出す。
 */
async function shot(page, name, options = {}) {
  const { height, clip, marks, from, pad = 8, fullPage = false } = options;
  const file = path.join(OUT, `${name}.png`);

  // 撮影範囲はページ全体の座標で指定する（スクロール位置は関係しない）
  let start = 0;
  if (from) {
    start = await page.evaluate(
      (sel, p) => {
        const el = document.querySelector(sel);
        return el ? Math.max(0, el.getBoundingClientRect().top + window.scrollY - p) : 0;
      },
      from,
      pad,
    );
  }
  const area =
    clip || { x: 0, y: start, width: page.viewport().width, height: height || page.viewport().height };

  if (marks) {
    const found = await page.evaluate(
      (list, box) => {
        const out = [];
        for (const m of list) {
          let el = null;
          if (m.text) {
            el = [...document.querySelectorAll(m.sel || "*")].find((x) =>
              (x.textContent || "").trim().includes(m.text),
            );
          } else {
            el = document.querySelector(m.sel);
          }
          if (!el) {
            out.push({ n: m.n, missing: m.sel + (m.text ? " / " + m.text : "") });
            continue;
          }
          // 幅の広い要素は中央に置くと文字を隠すので、左寄りに置く
          const r = el.getBoundingClientRect();
          const cx = r.left + window.scrollX + Math.min(r.width / 2, 24);
          const cy = r.top + window.scrollY + r.height / 2;
          out.push({
            n: m.n,
            left: Math.round(((cx - box.x) / box.width) * 1000) / 10,
            top: Math.round(((cy - box.y) / box.height) * 1000) / 10,
          });
        }
        return out;
      },
      marks,
      area,
    );
    fs.writeFileSync(path.join(OUT, `${name}.marks.json`), JSON.stringify(found, null, 1));
    const miss = found.filter((m) => m.missing);
    if (miss.length) console.log("    ! 位置が取れず:", miss.map((m) => m.missing).join(" / "));
  }

  // 画面下に固定されている帯などが写り込むときは、その撮影のあいだだけ隠す
  if (options.hide) {
    await page.evaluate((sels) => {
      for (const s of sels) {
        for (const el of document.querySelectorAll(s)) el.style.visibility = "hidden";
      }
    }, options.hide);
  }

  if (clip || height) {
    await page.screenshot({ path: file, clip: area });
  } else {
    await page.screenshot({ path: file, fullPage });
  }

  if (options.hide) {
    await page.evaluate((sels) => {
      for (const s of sels) {
        for (const el of document.querySelectorAll(s)) el.style.visibility = "";
      }
    }, options.hide);
  }
  console.log(`  ${name}.png  ${(fs.statSync(file).size / 1024).toFixed(0)}KB`);
}

const main = async () => {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: "new",
    args: ["--hide-scrollbars", "--lang=ja-JP"],
  });

  try {
    // ============ スタッフ用（スマホ幅） ============
    const phone = await browser.newPage();
    await phone.setViewport({ width: 430, height: 950, deviceScaleFactor: 2 });

    console.log("スタッフ画面:");
    await phone.goto(`${BASE}/login`, { waitUntil: "networkidle0" });
    await shot(phone, "s-login", {
      height: 800,
      marks: [
        { n: 1, sel: "#login_id" },
        { n: 2, sel: "#password" },
        { n: 3, sel: 'button[type="submit"]' },
        { n: 4, sel: "a", text: "はじめての方" },
      ],
    });

    await phone.goto(`${BASE}/setup`, { waitUntil: "networkidle0" });
    await shot(phone, "s-setup", {
      height: 720,
      marks: [
        { n: 1, sel: "#login_id" },
        { n: 2, sel: "#code" },
        { n: 3, sel: "#password" },
        { n: 4, sel: 'button[type="submit"]' },
      ],
    });

    await login(phone, "yamada");
    await phone.goto(`${BASE}/shift`, { waitUntil: "networkidle0" });
    await wait(500);
    await shot(phone, "s-shift-top", {
      height: 560,
      marks: [
        { n: 1, sel: "span", text: "提出済" },
        { n: 2, sel: "a", text: "みんなのシフト状況" },
        { n: 3, sel: "p", text: "入力のしかた" },
        { n: 4, sel: "button", text: "平日" },
      ],
    });

    await shot(phone, "s-shift-days", {
      from: "ul.space-y-2 > li",
      height: 430,
      hide: [".fixed"],
      marks: [
        { n: 1, sel: "ul.space-y-2 > li button" },
        { n: 2, sel: "ul.space-y-2 > li span", text: "ランチ" },
      ],
    });

    await shot(phone, "s-submit", {
      clip: { x: 0, y: 800, width: 430, height: 150 },
      marks: [
        { n: 1, sel: "button", text: "保存" },
        { n: 2, sel: "button", text: "提出" },
      ],
    });

    await phone.goto(`${BASE}/shift`, { waitUntil: "networkidle0" });
    await Promise.all([
      phone.waitForNavigation({ waitUntil: "networkidle0" }).catch(() => {}),
      phone.evaluate(() => {
        const a = [...document.querySelectorAll("a")].find((x) => /みんなのシフト状況/.test(x.textContent));
        if (a) a.click();
      }),
    ]);
    await wait(700);
    await shot(phone, "s-board", {
      height: 700,
      marks: [
        { n: 1, sel: "button", text: "ランチのみ" },
        { n: 2, sel: "button", text: "写真として保存" },
        { n: 3, sel: "th", text: "（あなた）" },
        { n: 4, sel: "tfoot th" },
      ],
    });

    // ============ 管理者用（パソコン幅） ============
    const adminCtx = await browser.createBrowserContext();
    const pc = await adminCtx.newPage();
    await pc.setViewport({ width: 1180, height: 900, deviceScaleFactor: 2 });

    console.log("管理者画面:");
    await login(pc, "tencho");
    await pc.goto(`${BASE}/admin`, { waitUntil: "networkidle0" });
    await wait(400);
    await shot(pc, "a-home", {
      height: 620,
      marks: [
        { n: 1, sel: "p", text: "提出済" },
        { n: 2, sel: "a", text: "全スタッフの希望を見る" },
        { n: 3, sel: "nav a" },
      ],
    });

    await pc.goto(`${BASE}/admin/staff`, { waitUntil: "networkidle0" });
    await wait(400);
    await shot(pc, "a-staff-add", {
      height: 400,
      marks: [
        { n: 1, sel: 'input[name="name"]' },
        { n: 2, sel: 'input[name="in_lunch"]' },
        { n: 3, sel: "button", text: "追加" },
      ],
    });

    await shot(pc, "a-staff-row", {
      from: "li.card:nth-of-type(2)",
      height: 250,
      marks: [
        { n: 1, sel: "li.card:nth-of-type(2) button", text: "保存" },
        { n: 2, sel: "li.card:nth-of-type(2) button", text: "登録コードを再発行" },
        { n: 3, sel: "li.card:nth-of-type(2) button", text: "停止する" },
        { n: 4, sel: "li.card:nth-of-type(2) button", text: "削除する" },
      ],
    });

    await pc.goto(`${BASE}/admin/periods`, { waitUntil: "networkidle0" });
    await wait(400);
    await shot(pc, "a-periods", {
      height: 560,
      marks: [
        { n: 1, sel: 'input[name="year"]' },
        { n: 2, sel: 'input[name="deadline_date"]' },
        { n: 3, sel: "button", text: "作成" },
        { n: 4, sel: 'select[name="status"]' },
      ],
    });

    const periodId = await pc.evaluate(() => {
      const a = [...document.querySelectorAll("a")].find((x) =>
        /\/admin\/periods\/[0-9a-f-]{10,}/.test(x.getAttribute("href") || ""),
      );
      return a ? a.getAttribute("href").split("/").pop() : null;
    });
    if (!periodId) throw new Error("シフト募集が見つかりません");

    await pc.goto(`${BASE}/admin/periods/${periodId}`, { waitUntil: "networkidle0" });
    await wait(600);
    await shot(pc, "a-board", {
      height: 640,
      marks: [
        { n: 1, sel: "span", text: "未提出" },
        { n: 2, sel: "a", text: "A4で印刷する" },
        { n: 3, sel: "a", text: "CSVダウンロード" },
        { n: 4, sel: "tfoot th" },
      ],
    });

    const staffId = await pc.evaluate(() => {
      const a = document.querySelector("tbody th a");
      return a ? a.getAttribute("href").split("/")[2] : "";
    });
    await pc.goto(`${BASE}/shift/${staffId}/${periodId}`, { waitUntil: "networkidle0" });
    await wait(500);
    await shot(pc, "a-proxy", {
      height: 860,
      hide: [".fixed"],
      marks: [
        { n: 1, sel: "p", text: "代理で編集" },
        { n: 2, sel: "ul.space-y-2 > li:first-child button:nth-of-type(3)" },
      ],
    });

    await pc.goto(`${BASE}/print/${periodId}`, { waitUntil: "networkidle0" });
    await wait(800);
    await shot(pc, "a-print", {
      height: 700,
      marks: [
        { n: 1, sel: "button", text: "印刷する" },
        { n: 2, sel: "label", text: "文字を小さくする" },
      ],
    });

    console.log(`\n完了: ${OUT}`);
  } finally {
    await browser.close();
  }
};

main().catch((e) => {
  console.error("撮影に失敗:", e.message);
  process.exit(1);
});
