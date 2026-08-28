/**
 * 説明書を「画像もCSSも全部入りの1ファイルHTML」にして、デスクトップに書き出す。
 * メール添付やUSBでそのまま渡せる。
 *
 *   使い方: node tools/build-manual-single.mjs
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("public/manual");
const DESKTOP = path.join(process.env.USERPROFILE || "", "OneDrive", "デスクトップ");
const OUT = path.join(DESKTOP, "宮宿房シフト_使い方ガイド");

const DOCS = [
  { file: "staff.html", name: "宮宿房シフト_使い方ガイド_スタッフ用.html" },
  { file: "admin.html", name: "宮宿房シフト_使い方ガイド_管理者用.html" },
];

fs.mkdirSync(OUT, { recursive: true });

const css = fs.readFileSync(path.join(ROOT, "manual.css"), "utf8");
const js = fs.readFileSync(path.join(ROOT, "fit.js"), "utf8");

for (const doc of DOCS) {
  let html = fs.readFileSync(path.join(ROOT, doc.file), "utf8");

  html = html.replace('<link rel="stylesheet" href="/manual/manual.css">', `<style>\n${css}\n</style>`);
  html = html.replace('<script src="/manual/fit.js"></script>', `<script>\n${js}\n</script>`);

  // 画像をすべて埋め込む
  html = html.replace(/src="\/manual\/img\/([^"]+)"/g, (_m, name) => {
    const buf = fs.readFileSync(path.join(ROOT, "img", name));
    return `src="data:image/png;base64,${buf.toString("base64")}"`;
  });

  const target = path.join(OUT, doc.name);
  fs.writeFileSync(target, html);
  console.log(`${doc.name}  ${(fs.statSync(target).size / 1048576).toFixed(2)}MB`);
}

console.log(`\n出力先: ${OUT}`);
