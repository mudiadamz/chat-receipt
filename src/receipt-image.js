// Draw the receipt on a canvas. The preview and the picture that is sent come from
// this one function and differ only in sharpness, so they show the same receipt.
import { wrapText } from "./wrap-text.js";

const WIDTH = 400;
const SHARPNESS = 3; // the picture that is sent is 1200 px wide
const MAX_PIXELS = 16_000_000; // iPhones refuse larger canvases
const PAPER = { left: 20, right: 372, top: 24 };
const LEFT = PAPER.left + 22;
const RIGHT = PAPER.right - 22;

const COLOR = {
  desk: "#ffd84d", copy: "#f6b3bd", paper: "#fffefa", ink: "#1d2951", soft: "#5a6284", rule: "#c4d0f0",
  alert: "#b3261e", accent: "#ffd84d",
};
const FAMILY = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const font = (weight, size) => `${weight} ${size}px ${FAMILY}`;

export function drawReceipt(canvas, receipt, sharpness = SHARPNESS) {
  const context = canvas.getContext("2d");
  const { steps, height } = layOut(context, receipt);
  const scale = Math.min(sharpness, SHARPNESS, Math.sqrt(MAX_PIXELS / (WIDTH * height)));
  canvas.width = Math.round(WIDTH * scale);
  canvas.height = Math.round(height * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);
  context.textBaseline = "alphabetic";
  drawPaper(context, height);
  for (const step of steps) step();
}

// First decide where everything goes, then draw: the height is only known at the end.
function layOut(context, receipt) {
  const steps = [];
  let y = PAPER.top + 46;

  const measureWith = (style) => (text) => {
    context.font = style;
    return context.measureText(text).width;
  };
  const write = (text, x, baseline, style, color, align = "left") => steps.push(() => {
    context.font = style;
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(text, x, baseline);
  });
  const paragraph = (text, style, color, lineHeight, maxWidth) => {
    for (const line of wrapText(measureWith(style), text, maxWidth)) {
      write(line, LEFT, y, style, color);
      y += lineHeight;
    }
  };
  const rule = (color = COLOR.rule) => {
    const at = y;
    steps.push(() => {
      context.fillStyle = color;
      context.fillRect(PAPER.left, at, PAPER.right - PAPER.left, 1);
    });
  };
  const pair = (label, value, { style = font(400, 15), color = COLOR.ink, step = 25 } = {}) => {
    write(label, LEFT, y, style, color);
    write(value, RIGHT, y, style, color, "right");
    y += step;
  };

  // Heading, with the stamp in the corner.
  const stamp = receipt.isComplete ? (receipt.shop ? "NOTA" : "") : "BELUM LENGKAP";
  const stampStyle = font(800, 13);
  const stampWidth = stamp ? measureWith(stampStyle)(stamp) + 20 : 0;
  if (stamp) steps.push(() => drawStamp(context, stamp, stampWidth, stampStyle));
  paragraph(receipt.shop || "Nota pesanan", font(800, 25), COLOR.ink, 30, RIGHT - LEFT - stampWidth - 12);
  y -= 4;
  if (receipt.buyer) paragraph(`Untuk ${receipt.buyer}`, font(600, 15), COLOR.ink, 21, RIGHT - LEFT);
  paragraph(receipt.dateText, font(400, 14), COLOR.soft, 21, RIGHT - LEFT);
  y += 1;
  rule(COLOR.ink);

  // Items on ruled lines, like a page from a receipt book.
  for (const { name, detail, amount } of receipt.lines) {
    const isMissing = !/\d/.test(amount);
    const amountStyle = isMissing ? font(600, 14) : font(600, 16);
    y += 25;
    write(amount, RIGHT, y, amountStyle, isMissing ? COLOR.alert : COLOR.ink, "right");
    paragraph(name, font(600, 16), COLOR.ink, 20, RIGHT - LEFT - measureWith(amountStyle)(amount) - 16);
    write(detail, LEFT, y - 1, font(400, 14), COLOR.soft);
    y += 10;
    rule();
  }

  if (receipt.goods) {
    y += 26;
    pair("Belanja", receipt.goods);
    for (const { label, amount } of receipt.fees) pair(label, amount, { color: /\d/.test(amount) ? COLOR.ink : COLOR.alert });
    y -= 12;
  }

  // The total, impossible to miss.
  const bandTop = y;
  const bandHeight = 58;
  steps.push(() => {
    context.fillStyle = receipt.isComplete ? COLOR.ink : COLOR.alert;
    context.fillRect(PAPER.left, bandTop, PAPER.right - PAPER.left, bandHeight);
  });
  write(receipt.totalLabel, LEFT, bandTop + 36, font(600, 17), "#ffffff");
  write(receipt.total, RIGHT, bandTop + 38, font(800, 27), receipt.isComplete ? COLOR.accent : "#ffffff", "right");
  y += bandHeight;

  if (receipt.deposit) {
    y += 28;
    pair("DP", receipt.deposit, { step: 26 });
    if (receipt.remainder) pair("Sisa", receipt.remainder, { style: font(800, 19), step: 14 });
    else y -= 12;
  }
  y += 32;
  write(receipt.isComplete ? "Terima kasih sudah pesan!" : "Belum semua barang ada harganya.", (LEFT + RIGHT) / 2, y,
    font(600, 14), receipt.isComplete ? COLOR.ink : COLOR.alert, "center");
  y += 22;
  write("dibuat di mudiadamz.github.io/chat-receipt", (LEFT + RIGHT) / 2, y, font(400, 11), COLOR.soft, "center");
  y += 20;
  return { steps, height: y + 28 };
}

function drawPaper(context, height) {
  const bottom = height - 28;
  context.fillStyle = COLOR.desk;
  context.fillRect(0, 0, WIDTH, height);
  drawSheet(context, 9, 9, bottom, COLOR.copy);
  drawSheet(context, 0, 0, bottom, COLOR.paper);
}

// A sheet torn from a receipt book: small bites along the top.
function drawSheet(context, dx, dy, bottom, color) {
  const { left, right, top } = PAPER;
  const bite = 4;
  const count = 22;
  const gap = (right - left) / count;
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(left + dx, bottom + dy);
  context.lineTo(left + dx, top + dy);
  for (let i = 0; i < count; i++) {
    const center = left + dx + gap * (i + 0.5);
    context.lineTo(center - bite, top + dy);
    context.arc(center, top + dy, bite, Math.PI, 0, true);
  }
  context.lineTo(right + dx, top + dy);
  context.lineTo(right + dx, bottom + dy);
  context.closePath();
  context.fill();
}

function drawStamp(context, text, width, style) {
  context.save();
  context.translate(RIGHT - width / 2, PAPER.top + 38);
  context.rotate(-0.07);
  context.strokeStyle = COLOR.alert;
  context.lineWidth = 2;
  context.strokeRect(-width / 2, -13, width, 26);
  context.font = style;
  context.fillStyle = COLOR.alert;
  context.textAlign = "center";
  context.fillText(text, 0, 5);
  context.restore();
}

/** The receipt as a PNG file, ready to share or save. */
export function receiptFile(receipt, name) {
  const canvas = document.createElement("canvas");
  drawReceipt(canvas, receipt);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(new File([blob], name, { type: "image/png" }));
      else reject(new Error("The picture could not be made"));
    }, "image/png");
  });
}
