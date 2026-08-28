/**
 * シフト表をcanvasに直接描画する。
 * 画面のDOMを写真に撮る方式はブラウザによって失敗することがあるため、
 * 表を自分で描いて、画像・PDFのどちらにも使えるようにしている。
 */

export type CanvasDay = {
  day: number;
  weekdayLabel: string;
  isRed: boolean;
  isBlue: boolean;
};

export type CanvasRow = {
  name: string;
  isMe: boolean;
  status: string;
  /** 日付ごとの記号。null は未入力（＝入れない） */
  marks: (string | null)[];
};

export type CanvasSection = {
  label: string;
  target: number;
  rows: CanvasRow[];
  okCounts: number[];
};

const PAD = 24;
const NAME_W = 130;
const DAY_W = 36;
const STATUS_W = 64;
const ROW_H = 30;
const HEAD_H = 40;
const TITLE_H = 44;
const SECTION_H = 32;
const FOOT_H = 30;
const GAP = 20;

const INK = "#1d1a18";
const GRID = "#8a837d";
const HEAD_BG = "#eeeae4";
const SAT_BG = "#dde8f2";
const SUN_BG = "#f6dcda";
const ME_BG = "#e8eef3";
const OK = { fg: "#2f7d5c", bg: "#e8f3ed" };
const MAYBE = { fg: "#a9740c", bg: "#fbf1dc" };
const NG = { fg: "#c0453b", bg: "#f9e7e5" };
const SHORT = "#c0453b";
const OVER = "#24455f";

const FONT = '"Yu Gothic", "Hiragino Kaku Gothic ProN", Meiryo, sans-serif';

function sectionHeight(section: CanvasSection): number {
  return SECTION_H + HEAD_H + section.rows.length * ROW_H + FOOT_H;
}

export function drawBoard(
  title: string,
  days: CanvasDay[],
  sections: CanvasSection[],
  scale = 2,
): HTMLCanvasElement {
  const tableW = NAME_W + days.length * DAY_W + STATUS_W;
  const width = tableW + PAD * 2;
  const height =
    PAD * 2 + TITLE_H + sections.reduce((sum, s) => sum + sectionHeight(s) + GAP, 0) - GAP + 26;

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas を使えません");
  ctx.scale(scale, scale);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = "middle";

  // 見出し
  ctx.fillStyle = INK;
  ctx.font = `bold 20px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText(title, PAD, PAD + 14);

  let y = PAD + TITLE_H;

  const line = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.strokeStyle = GRID;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  for (const section of sections) {
    // 区分名
    ctx.fillStyle = INK;
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = "left";
    ctx.fillText(`${section.label}　${section.rows.length}名（適正${section.target}名）`, PAD, y + 14);
    y += SECTION_H;

    const top = y;

    // 日付の見出し
    ctx.fillStyle = HEAD_BG;
    ctx.fillRect(PAD, y, tableW, HEAD_H);
    days.forEach((d, i) => {
      const x = PAD + NAME_W + i * DAY_W;
      if (d.isRed) {
        ctx.fillStyle = SUN_BG;
        ctx.fillRect(x, y, DAY_W, HEAD_H);
      } else if (d.isBlue) {
        ctx.fillStyle = SAT_BG;
        ctx.fillRect(x, y, DAY_W, HEAD_H);
      }
      ctx.fillStyle = d.isRed ? NG.fg : d.isBlue ? OVER : INK;
      ctx.textAlign = "center";
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillText(String(d.day), x + DAY_W / 2, y + 13);
      ctx.font = `11px ${FONT}`;
      ctx.fillText(d.weekdayLabel, x + DAY_W / 2, y + 29);
    });

    ctx.fillStyle = INK;
    ctx.textAlign = "left";
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText("スタッフ", PAD + 8, y + HEAD_H / 2);
    ctx.textAlign = "center";
    ctx.fillText("状態", PAD + NAME_W + days.length * DAY_W + STATUS_W / 2, y + HEAD_H / 2);

    y += HEAD_H;

    // 各スタッフの行
    for (const row of section.rows) {
      if (row.isMe) {
        ctx.fillStyle = ME_BG;
        ctx.fillRect(PAD, y, tableW, ROW_H);
      }

      ctx.fillStyle = INK;
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = "left";
      ctx.fillText(row.name, PAD + 8, y + ROW_H / 2);

      row.marks.forEach((mark, i) => {
        const x = PAD + NAME_W + i * DAY_W;
        const tone = mark === "○" ? OK : mark === "△" ? MAYBE : mark === "×" ? NG : null;
        if (tone) {
          ctx.fillStyle = tone.bg;
          ctx.fillRect(x + 0.5, y + 0.5, DAY_W - 1, ROW_H - 1);
        }
        ctx.fillStyle = tone ? tone.fg : "#a19a94";
        ctx.font = `bold 15px ${FONT}`;
        ctx.textAlign = "center";
        ctx.fillText(mark ?? "－", x + DAY_W / 2, y + ROW_H / 2);
      });

      ctx.fillStyle = row.status === "提出済" ? OK.fg : row.status === "入力途中" ? MAYBE.fg : NG.fg;
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = "center";
      ctx.fillText(row.status, PAD + NAME_W + days.length * DAY_W + STATUS_W / 2, y + ROW_H / 2);

      line(PAD, y, PAD + tableW, y);
      y += ROW_H;
    }

    // 人数の集計行
    ctx.fillStyle = HEAD_BG;
    ctx.fillRect(PAD, y, tableW, FOOT_H);
    ctx.fillStyle = INK;
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = "left";
    ctx.fillText("○ 入れる人数", PAD + 8, y + FOOT_H / 2);

    section.okCounts.forEach((n, i) => {
      const x = PAD + NAME_W + i * DAY_W;
      ctx.fillStyle = n < section.target ? SHORT : n > section.target ? OVER : INK;
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = "center";
      ctx.fillText(String(n), x + DAY_W / 2, y + FOOT_H / 2);
    });

    line(PAD, y, PAD + tableW, y);
    y += FOOT_H;

    // 枠線
    line(PAD, top, PAD + tableW, top);
    line(PAD, y, PAD + tableW, y);
    for (let i = 0; i <= days.length; i++) {
      const x = PAD + NAME_W + i * DAY_W;
      line(x, top, x, y);
    }
    line(PAD, top, PAD, y);
    line(PAD + tableW, top, PAD + tableW, y);

    y += GAP;
  }

  ctx.fillStyle = "#6f665f";
  ctx.font = `11px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText(
    "○ 入れる ／ △ 入れるけど未確定 ／ × 入れない ／ － 入れない　　人数の色：赤＝不足・黒＝適正・青＝多い",
    PAD,
    height - PAD + 2,
  );

  return canvas;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("画像を作れませんでした"));
    }, "image/png");
  });
}
