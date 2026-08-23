"use client";

import Link from "next/link";
import { useState } from "react";

export default function PrintControls({ backHref }: { backHref: string }) {
  const [dense, setDense] = useState(false);

  function toggleDense(next: boolean) {
    setDense(next);
    document.documentElement.classList.toggle("sheet-dense", next);
  }

  return (
    <div className="no-print mb-4 flex flex-wrap items-center gap-2 print:hidden">
      <Link href={backHref} className="btn btn-ghost px-3 py-2 text-sm">
        ← 戻る
      </Link>

      <button type="button" className="btn btn-primary px-5 py-2 text-sm" onClick={() => window.print()}>
        印刷する（A4横）
      </button>

      <label className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-sm font-bold">
        <input type="checkbox" className="size-4" checked={dense} onChange={(e) => toggleDense(e.target.checked)} />
        文字を小さくする
      </label>

      <p className="w-full text-xs text-sumi-soft">
        印刷画面では用紙を「A4・横」、倍率は「既定（100%）」、背景の色を印刷する設定を有効にしてください。
      </p>
    </div>
  );
}
