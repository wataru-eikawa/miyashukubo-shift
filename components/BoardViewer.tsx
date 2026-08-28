"use client";

import { useEffect, useRef, useState } from "react";

type Filter = "all" | "lunch" | "dinner";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "すべて" },
  { value: "lunch", label: "ランチのみ" },
  { value: "dinner", label: "ディナーのみ" },
];

/**
 * 画像・PDF化のあいだだけ、横スクロールの枠をはずして表全体を見える状態にする。
 * 固定列（sticky）もずれるので一時的に解除する。
 */
function withFullTable<T>(run: () => Promise<T>): Promise<T> {
  document.body.classList.add("capturing");
  return run().finally(() => document.body.classList.remove("capturing"));
}

export default function BoardViewer({
  monthLabel,
  lunch,
  dinner,
}: {
  monthLabel: string;
  lunch: React.ReactNode;
  dinner: React.ReactNode;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState<null | string>(null);
  const [note, setNote] = useState<string | null>(null);
  const captureRef = useRef<HTMLDivElement>(null);

  // 全画面のときは Esc で戻れるようにする
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);

  function toggleFull() {
    const next = !full;
    setFull(next);
    // 対応しているブラウザでは本物の全画面にする（iPhoneのSafariは非対応なのでCSSだけで広げる）
    try {
      if (next) document.documentElement.requestFullscreen?.().catch(() => {});
      else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    } catch {
      /* 全画面に対応していない場合は無視する */
    }
  }

  async function toPng(): Promise<{ blob: Blob; dataUrl: string } | null> {
    const node = captureRef.current;
    if (!node) return null;
    const { toBlob } = await import("html-to-image");
    return withFullTable(async () => {
      const blob = await toBlob(node, {
        backgroundColor: "#ffffff",
        pixelRatio: 2,
        cacheBust: true,
      });
      if (!blob) return null;
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(blob);
      });
      return { blob, dataUrl };
    });
  }

  function saveBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  const baseName = `宮宿房シフト_${monthLabel.replace(/[年月]/g, (m) => (m === "年" ? "-" : ""))}`;

  async function handlePhoto() {
    setNote(null);
    setBusy("photo");
    try {
      const result = await toPng();
      if (!result) throw new Error("画像を作れませんでした");
      const file = new File([result.blob], `${baseName}.png`, { type: "image/png" });

      // iPhone・Androidでは共有メニューから「画像を保存」で写真アプリに入る
      const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `宮宿房 ${monthLabel} シフト希望` });
        setNote("共有メニューから「画像を保存」を選ぶと、写真に入ります。");
      } else {
        saveBlob(result.blob, `${baseName}.png`);
        setNote("画像を保存しました。");
      }
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") {
        setNote("画像の作成に失敗しました。時間をおいて試してください。");
      }
    } finally {
      setBusy(null);
    }
  }

  async function handlePdf() {
    setNote(null);
    setBusy("pdf");
    try {
      const result = await toPng();
      if (!result) throw new Error("画像を作れませんでした");

      const img = new Image();
      img.src = result.dataUrl;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const { jsPDF } = await import("jspdf");
      const landscape = img.width >= img.height;
      const pdf = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "mm", format: "a4" });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 6;
      const scale = Math.min((pageW - margin * 2) / img.width, (pageH - margin * 2) / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      pdf.addImage(result.dataUrl, "PNG", (pageW - w) / 2, (pageH - h) / 2, w, h);

      const blob = pdf.output("blob");
      const file = new File([blob], `${baseName}.pdf`, { type: "application/pdf" });
      const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
      if (nav.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `宮宿房 ${monthLabel} シフト希望` });
      } else {
        saveBlob(blob, `${baseName}.pdf`);
        setNote("PDFを保存しました。");
      }
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") {
        setNote("PDFの作成に失敗しました。時間をおいて試してください。");
      }
    } finally {
      setBusy(null);
    }
  }

  const showLunch = filter === "all" || filter === "lunch";
  const showDinner = filter === "all" || filter === "dinner";

  return (
    <div className={full ? "fixed inset-0 z-50 overflow-auto bg-washi p-3" : undefined}>
      <div className="no-print mb-3 space-y-2">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFilter(f.value)}
              className={
                "rounded-lg border px-3 py-2 text-sm font-bold " +
                (filter === f.value ? "border-ai bg-ai text-white" : "border-line bg-white text-ai")
              }
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="btn btn-ghost px-3 py-2 text-sm" onClick={toggleFull}>
            {full ? "全画面をやめる" : "全画面で見る"}
          </button>
          <button type="button" className="btn btn-ghost px-3 py-2 text-sm" onClick={() => window.print()}>
            印刷
          </button>
          <button
            type="button"
            className="btn btn-ghost px-3 py-2 text-sm"
            disabled={busy !== null}
            onClick={handlePdf}
          >
            {busy === "pdf" ? "作成中..." : "PDFで保存"}
          </button>
          <button
            type="button"
            className="btn btn-ghost px-3 py-2 text-sm"
            disabled={busy !== null}
            onClick={handlePhoto}
          >
            {busy === "photo" ? "作成中..." : "写真として保存"}
          </button>
        </div>

        {note && (
          <p className="rounded-lg bg-ai-light px-3 py-2 text-xs font-bold text-ai">{note}</p>
        )}
      </div>

      <div ref={captureRef} className="board-capture space-y-4 bg-washi">
        <p className="print-title hidden text-base font-bold">宮宿房　{monthLabel}　シフト希望</p>
        {showLunch && lunch}
        {showDinner && dinner}
      </div>
    </div>
  );
}
