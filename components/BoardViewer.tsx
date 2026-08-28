"use client";

import { useEffect, useState } from "react";
import { canvasToBlob, drawBoard, type CanvasDay, type CanvasSection } from "@/lib/boardCanvas";

type Filter = "all" | "lunch" | "dinner";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "すべて" },
  { value: "lunch", label: "ランチのみ" },
  { value: "dinner", label: "ディナーのみ" },
];

export default function BoardViewer({
  monthLabel,
  lunch,
  dinner,
  days,
  sectionData,
}: {
  monthLabel: string;
  lunch: React.ReactNode;
  dinner: React.ReactNode;
  days: CanvasDay[];
  sectionData: { lunch: CanvasSection; dinner: CanvasSection };
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState<null | string>(null);
  const [note, setNote] = useState<string | null>(null);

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

  const showLunch = filter === "all" || filter === "lunch";
  const showDinner = filter === "all" || filter === "dinner";

  function buildCanvas() {
    const sections: CanvasSection[] = [];
    if (showLunch && sectionData.lunch.rows.length > 0) sections.push(sectionData.lunch);
    if (showDinner && sectionData.dinner.rows.length > 0) sections.push(sectionData.dinner);
    if (sections.length === 0) throw new Error("表示できる表がありません");
    return drawBoard(`宮宿房　${monthLabel}　シフト希望`, days, sections);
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

  const baseName = `宮宿房シフト_${monthLabel}`;

  async function shareOrSave(blob: Blob, filename: string, type: string, okMessage: string) {
    const file = new File([blob], filename, { type });
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    const isTouchDevice = navigator.maxTouchPoints > 0;

    // スマホでは共有メニューを出す（iPhoneは「画像を保存」で写真アプリに入る）
    if (isTouchDevice && nav.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: `宮宿房 ${monthLabel} シフト希望` });
        setNote("共有メニューから「画像を保存」などを選んでください。");
        return;
      } catch (e) {
        // 本人が閉じた場合は何もしない。それ以外は通常の保存に切り替える
        if ((e as Error)?.name === "AbortError") return;
      }
    }

    saveBlob(blob, filename);
    setNote(okMessage);
  }

  async function handlePhoto() {
    setNote(null);
    setBusy("photo");
    try {
      const blob = await canvasToBlob(buildCanvas());
      await shareOrSave(blob, `${baseName}.png`, "image/png", "画像を保存しました。");
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setNote("画像の作成に失敗しました。");
    } finally {
      setBusy(null);
    }
  }

  async function handlePdf() {
    setNote(null);
    setBusy("pdf");
    try {
      const canvas = buildCanvas();
      const dataUrl = canvas.toDataURL("image/png");

      const { jsPDF } = await import("jspdf");
      const landscape = canvas.width >= canvas.height;
      const pdf = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "mm", format: "a4" });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 6;
      const scale = Math.min((pageW - margin * 2) / canvas.width, (pageH - margin * 2) / canvas.height);
      const w = canvas.width * scale;
      const h = canvas.height * scale;
      // 圧縮しないとPDFが十数MBになるため、必ず圧縮して埋め込む
      pdf.addImage(dataUrl, "PNG", (pageW - w) / 2, (pageH - h) / 2, w, h, undefined, "FAST");

      await shareOrSave(pdf.output("blob"), `${baseName}.pdf`, "application/pdf", "PDFを保存しました。");
    } catch (e) {
      if ((e as Error)?.name !== "AbortError") setNote("PDFの作成に失敗しました。");
    } finally {
      setBusy(null);
    }
  }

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

        {note && <p className="rounded-lg bg-ai-light px-3 py-2 text-xs font-bold text-ai">{note}</p>}
      </div>

      <div className="space-y-4">
        <p className="print-title hidden text-base font-bold">宮宿房　{monthLabel}　シフト希望</p>
        {showLunch && lunch}
        {showDinner && dinner}
      </div>
    </div>
  );
}
