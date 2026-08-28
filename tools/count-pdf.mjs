import fs from "node:fs";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
for (const f of process.argv.slice(2)) {
  const doc = await PDFDocument.load(fs.readFileSync(f));
  const sizes = [...new Set(doc.getPages().map((p) => Math.round(p.getWidth()) + "x" + Math.round(p.getHeight())))];
  console.log(path.basename(f), "=> ページ数:", doc.getPageCount(), "| サイズ:", sizes.join(","));
}
