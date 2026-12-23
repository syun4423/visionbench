// 公式圖解（對應 Python mvtk/figures/formula_figs.py）：輸入數值改變時圖跟著變。
// Python 版遇到除以 0 等錯誤會不畫圖（回傳 None），這裡用 dv()/log() 丟錯來保持一致。
import { fixed, pyFormat, pyRound } from "../core/py.js";
import { circleFit, EDGE } from "../selection/circle.js";
import { ACC, ACC_L, FILL, INK, LIGHT, LIGHT_L, MUTED, NG, OBJ, OK, SOFT, WARN, camera, circle, hdim, lightRays,
  line, path, poly, rect, svg, text, vdim, fl } from "./svg.js";

export class FigError extends Error {}
/** Python 的除法：除以 0 丟錯 */
export const dv = (a, b) => { if (b === 0) throw new FigError("ZeroDivisionError"); return a / b; };
export const log10 = (x) => { if (!(x > 0)) throw new FigError("math domain error"); return Math.log10(x); };
export const log2 = (x) => { if (!(x > 0)) throw new FigError("math domain error"); return Math.log2(x); };
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const intc = (x) => pyFormat(Math.trunc(x), ",.0f");
const int = Math.trunc;

/** Python _f：≥100 千分位整數、≥10 一位小數，其餘 d 位並去掉尾零 */
export function _f(v, d = 2) {
  if (typeof v !== "number") return String(v);
  if (Math.abs(v) >= 100) return pyFormat(v, ",.0f");
  if (Math.abs(v) >= 10) return fixed(v, 1);
  const s = fixed(v, d);
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

// ===================================================================== 1. 解析度與視野
function figPixelRes({ fov = 50, npx = 2448 }) {
  const W = 540, H = 230, x0 = 50, x1 = 490, y0 = 95, n = 16, cw = (x1 - x0) / n;
  let b = rect(x0, y0, x1 - x0, 60, OBJ, INK, 1.5);
  for (let i = 0; i < n; i++) b += rect(x0 + i * cw, y0, cw, 60, "none", "#64748b", 0.8);
  b += rect(x0 + 6 * cw, y0, cw, 60, ACC, ACC, 1.5, 0, null, 0.85);
  b += hdim(x0, x1, y0 - 22, `FOV = ${_f(fov)} mm`, ACC, 13);
  b += hdim(x0, x1, y0 + 82, `N = ${intc(npx)} px（示意只畫 ${n} 格）`, INK, 12, false);
  const r = npx ? (fov / npx) * 1000 : 0;
  b += line(x0 + 6.5 * cw, y0 + 60, x0 + 6.5 * cw + 40, y0 + 120, ACC, 1.2);
  b += text(x0 + 6.5 * cw + 44, y0 + 124, `1 px = ${_f(r)} µm`, 13, "start", ACC, 700);
  return svg(W, H, b);
}

function figReqPixels({ defect = 0.1, ppd = 3 }) {
  const W = 540, H = 280, cs = 30, cols = 14, rows = 6, x0 = (W - cs * cols) / 2, y0 = 40;
  let b = "";
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) b += rect(x0 + i * cs, y0 + j * cs, cs, cs, "#f8fafc", SOFT, 1);
  const p = clamp(ppd, 0.5, 12), cx = x0 + (cols * cs) / 2, cy = y0 + (rows * cs) / 2;
  b += circle(cx, cy, (p * cs) / 2, "#475569", INK, 1.5, 0.85);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const px = x0 + (i + 0.5) * cs, py = y0 + (j + 0.5) * cs;
    if (Math.hypot(px - cx, py - cy) < (p * cs) / 2) b += rect(x0 + i * cs, y0 + j * cs, cs, cs, ACC, ACC, 0.5, 0, null, 0.35);
  }
  b += hdim(cx - (p * cs) / 2, cx + (p * cs) / 2, y0 + rows * cs + 22, `瑕疵 ${_f(defect, 3)} mm ≈ ${_f(ppd, 1)} px`, ACC, 13, false);
  b += text(x0, y0 - 14, `每格 = 1 px = ${_f(ppd ? (defect / ppd) * 1000 : 0)} µm`, 12, "start", INK);
  return svg(W, H, b);
}

function figFovFromObject({ obj_l = 80, obj_w = 40, margin = 15, px_h = 2448, px_v = 2048 }) {
  const W = 540, H = 280, k = 1 + margin / 100, nx = obj_l * k, ny = obj_w * k, asp = px_v ? px_h / px_v : 1;
  const [fx, fy] = dv(nx, ny) >= asp ? [nx, dv(nx, asp)] : [ny * asp, ny];
  const s = Math.min(dv(400, fx), dv(200, fy)), cx = W / 2, cy = 135;
  let b = rect(cx - (fx * s) / 2, cy - (fy * s) / 2, fx * s, fy * s, ACC_L, ACC, 2, 4);
  b += rect(cx - (nx * s) / 2, cy - (ny * s) / 2, nx * s, ny * s, "none", MUTED, 1.2, 0, "5 4");
  b += rect(cx - (obj_l * s) / 2, cy - (obj_w * s) / 2, obj_l * s, obj_w * s, OBJ, INK, 1.5, 3);
  b += text(cx, cy, "工件", 13, "middle", INK, 700);
  b += text(cx - (fx * s) / 2 + 6, cy - (fy * s) / 2 + 12, "相機 FOV（感測器比例）", 11, "start", ACC, 600);
  b += text(cx + (nx * s) / 2 - 4, cy + (ny * s) / 2 - 9, `含餘量 ${_f(margin)}%`, 10, "end", MUTED);
  b += hdim(cx - (fx * s) / 2, cx + (fx * s) / 2, cy - (fy * s) / 2 - 14, `FOV ${_f(fx)} mm`, ACC);
  b += vdim(cx + (fx * s) / 2 + 14, cy - (fy * s) / 2, cy + (fy * s) / 2, `${_f(fy)} mm`, ACC);
  return svg(W, H, b);
}

function figCameraCount({ length = 300, fov = 80, overlap = 5 }) {
  const W = 560, H = 230;
  if (fov <= overlap || fov <= 0) return svg(W, H, text(W / 2, H / 2, "重疊量需小於 FOV", 14, "middle", NG));
  const n = length <= fov ? 1 : Math.ceil((length - overlap) / (fov - overlap)), total = n * fov - (n - 1) * overlap;
  const s = dv(480, Math.max(total, length)), x0 = 40, y = 160;
  let b = rect(x0, y, length * s, 36, OBJ, INK, 1.5, 3) + text(x0 + (length * s) / 2, y + 18, `檢測長度 ${_f(length)} mm`, 12, "middle", INK, 600, true);
  for (let i = 0; i < Math.min(n, 10); i++) {
    const xs = x0 + i * (fov - overlap) * s, yy = 60 + (i % 2) * 34;
    b += rect(xs, yy, fov * s, 30, ACC_L, ACC, 1.5, 3, null, 0.9);
    b += text(xs + (fov * s) / 2, yy + 15, `#${i + 1}`, 11, "middle", ACC, 700);
    b += line(xs, yy + 30, xs, y, ACC, 0.8, "3 3", null, 0.6);
    b += line(xs + fov * s, yy + 30, xs + fov * s, y, ACC, 0.8, "3 3", null, 0.6);
    if (i > 0 && overlap > 0) b += rect(xs, y, overlap * s, 36, LIGHT, LIGHT, 0, 0, null, 0.55);
  }
  b += text(W / 2, 28, `需要 ${n} 台／次` + (n > 10 ? "（只畫前 10 個）" : ""), 14, "middle", ACC, 700);
  b += text(x0, y + 54, "橘色＝重疊區（需 ≥ 最大瑕疵）", 11, "start", WARN);
  return svg(W, H, b);
}

function figSensorSize({ px_h = 2448, px_v = 2048, pixel = 3.45 }) {
  const W = 540, H = 290, w = (px_h * pixel) / 1000, h = (px_v * pixel) / 1000, d = Math.hypot(w, h);
  const s = Math.min(dv(300, w), dv(170, h)), x0 = (W - w * s) / 2 - 30, y0 = 45;
  let b = rect(x0 - 12, y0 - 12, w * s + 24, h * s + 24, "#1e293b", INK, 1.5, 6);
  b += rect(x0, y0, w * s, h * s, "#4c5f7a", "#94a3b8", 1);
  for (let i = 1; i < 12; i++) b += line(x0 + (i * w * s) / 12, y0, x0 + (i * w * s) / 12, y0 + h * s, "#64748b", 0.5);
  for (let j = 1; j < 8; j++) b += line(x0, y0 + (j * h * s) / 8, x0 + w * s, y0 + (j * h * s) / 8, "#64748b", 0.5);
  b += line(x0, y0 + h * s, x0 + w * s, y0, LIGHT, 2, "6 4");
  b += text(x0 + (w * s) / 2, y0 + (h * s) / 2 - 12, `對角 ${_f(d)} mm`, 13, "middle", "#fff", 700);
  b += hdim(x0, x0 + w * s, y0 + h * s + 30, `${_f(w)} mm（${int(px_h)} px）`, INK, 12, false);
  b += vdim(x0 + w * s + 26, y0, y0 + h * s, `${_f(h)} mm（${int(px_v)} px）`);
  return svg(W, H, b);
}

// ===================================================================== 2. 鏡頭選型
function optics(hSensor, Hfov, f, wd, title = "") {
  const W = 540, H = 350, cx = 230, ys = 72, yl = 145, yo = 300, sw = 70, ow = 330;
  let b = rect(cx - sw / 2, ys - 8, sw, 8, ACC, ACC, 1);
  b += text(cx - sw / 2 - 8, ys - 4, "感測器", 11, "end", ACC, 600);
  b += path(`M${cx - 60},${yl} Q${cx},${yl - 22} ${cx + 60},${yl} Q${cx},${yl + 22} ${cx - 60},${yl} Z`, "#bfdbfe", INK, 1.5);
  b += text(cx + 66, yl, "鏡頭", 11, "start", INK, 600);
  b += rect(cx - ow / 2, yo, ow, 10, OBJ, INK, 1.5);
  b += text(cx, yo + 26, "物體面", 11, "middle", MUTED);
  for (const ox of [-1, 1]) {
    b += line(cx + (ox * ow) / 2, yo, cx, yl, LIGHT, 1.6);
    b += line(cx, yl, cx - (ox * sw) / 2, ys, LIGHT, 1.6);
  }
  b += hdim(cx - sw / 2, cx + sw / 2, ys - 22, `h = ${_f(hSensor)} mm`, ACC, 12);
  b += hdim(cx - ow / 2, cx + ow / 2, yo + 48, `FOV H = ${_f(Hfov)} mm`, INK, 12, false);
  b += vdim(cx + ow / 2 + 30, yl, yo, `WD ≈ ${_f(wd)} mm`);
  b += vdim(cx + ow / 2 + 30, ys, yl, "像距 v");
  if (f) b += text(cx + 70, yl + 22, `f = ${_f(f)} mm`, 13, "start", ACC, 700);
  if (title) b += text(20, 18, title, 13, "start", INK, 700);
  return svg(W, H + 30, b);
}

const figPmag = ({ sensor = 8.45, fov = 50 }) => optics(sensor, fov, null, "—", `倍率 m = h / H = ${_f(fov ? sensor / fov : 0, 4)}×`);

function figFovFromMag({ sw = 8.45, sh = 7.07, px_h = 2448, m = 0.5 }) {
  const W = 540, H = 280, [fw, fh] = m ? [sw / m, sh / m] : [0, 0], s = dv(190, Math.max(sw, fw, 1e-9));
  const box = (w, h) => [clamp(w * s, 14, 190), clamp(h * s, 10, 150)];
  const [sx, sy] = box(sw, sh), [ox, oy] = box(fw, fh), cy = 120, xs = 40, xo = 320;
  let b = rect(xs, cy - sy / 2, sx, sy, "#4c5f7a", "#1e293b", 1.5, 3);
  b += text(xs + sx / 2, cy - sy / 2 - 12, `感測器 ${_f(sw)} × ${_f(sh)} mm`, 12, "middle", ACC, 700);
  b += rect(xo, cy - oy / 2, ox, oy, OBJ, INK, 1.5, 3);
  b += text(xo + ox / 2, cy - oy / 2 - 12, `視野 ${_f(fw)} × ${_f(fh)} mm`, 12, "middle", INK, 700);
  b += line(xs + sx + 16, cy, xo - 16, cy, ACC, 2, null, "end");
  b += text((xs + sx + xo) / 2, cy - 12, `÷ 倍率 ${_f(m)}×`, 13, "middle", ACC, 700);
  const pUm = px_h ? (sw / px_h) * 1000 : 0, rUm = m ? pUm / m : 0;
  b += text(20, 236, `像素尺寸 p = ${_f(sw)} mm ÷ ${intc(px_h)} px = ${_f(pUm)} µm`, 12, "start", INK);
  b += text(20, 260, `每像素對應 = p ÷ m = ${_f(rUm)} µm/px`, 13, "start", ACC, 700);
  b += text(W - 20, 260, sw * s >= 14 && fw * s >= 14 ? "（圖中兩框同比例）" : "（示意，尺寸已夾住）", 10, "end", MUTED);
  return svg(W, H, b);
}

function figFocalLength({ sensor = 8.45, fov = 100, wd = 300 }) {
  const m = fov ? sensor / fov : 0, f = m ? (wd * m) / (1 + m) : 0;
  return optics(sensor, fov, f, wd, `m = ${_f(m, 4)}×　→　f = WD·m/(1+m)`);
}

function figFovFromF({ f = 25, wd = 300, sensor = 8.45 }) {
  const fov = f && wd > f ? (sensor * (wd - f)) / f : 0, simple = f ? (sensor * wd) / f : 0;
  const tail = fov ? `　速算 h·WD/f = ${_f(simple)} mm（+${_f((simple / fov - 1) * 100, 1)}%）` : "";
  return optics(sensor, fov, f, wd, "已知 f 與 WD → 求 FOV" + tail);
}

function figExtension({ f = 25, wd = 80, mod = 100 }) {
  const W = 540, H = 270, m = wd > f ? f / (wd - f) : 0, mMod = mod > f ? f / (mod - f) : 0, ext = Math.max(0, f * (m - mMod));
  const extPx = clamp(ext * 3, ext === 0 ? 0 : 10, 90), cx = 200;
  let b = rect(cx - 45, 20, 90, 55, "#475569", INK, 1.5, 6) + text(cx, 47, "相機", 12, "middle", "#fff", 600);
  let y = 75;
  if (ext > 0) {
    b += rect(cx - 26, y, 52, extPx, LIGHT_L, LIGHT, 2, 2);
    b += text(cx + 40, y + extPx / 2, `接圈 ≈ ${_f(ext)} mm`, 13, "start", WARN, 700);
    y += extPx;
  }
  b += rect(cx - 30, y, 60, 45, "#64748b", INK, 1.5, 4) + text(cx, y + 22, "鏡頭", 11, "middle", "#fff");
  y += 45;
  b += vdim(ext === 0 ? cx + 70 : cx - 70, y, 240, `WD ${_f(wd)} mm`, INK, 12, ext === 0 ? "right" : "left");
  b += rect(cx - 90, 240, 180, 10, OBJ, INK, 1.5);
  b += text(400, 70, `所需倍率 ${_f(m, 3)}×`, 12, "start");
  b += text(400, 92, `最短對焦倍率 ${_f(mMod, 3)}×`, 12, "start", MUTED);
  b += text(400, 124, ext === 0 ? "不需接圈" : "WD < MOD → 加接圈", 13, "start", ext === 0 ? OK : WARN, 700);
  return svg(W, H, b);
}

function figImageCircle({ px_h = 4096, px_v = 3000, pixel = 3.45, circle: cdIn }) {
  const cd = cdIn === undefined ? 16 : cdIn, W = 540, H = 260, w = (px_h * pixel) / 1000, h = (px_v * pixel) / 1000;
  const d = Math.hypot(w, h), s = dv(200, Math.max(cd, d)), cx = 200, cy = 130, ok = cd >= d, edge = circleFit(d, cd) === EDGE, risk = edge ? WARN : NG;
  let b = circle(cx, cy, (cd * s) / 2, ACC_L, ACC, 2);
  b += rect(cx - (w * s) / 2, cy - (h * s) / 2, w * s, h * s, "#475569", INK, 1.5, 0, null, 0.85);
  if (!ok) for (const sx of [-1, 1]) for (const sy of [-1, 1]) b += circle(cx + (sx * w * s) / 2, cy + (sy * h * s) / 2, 7, risk, risk, 1, 0.8);
  b += text(cx, cy, "感測器", 12, "middle", "#fff", 600);
  b += text(370, 90, `像圈 φ ${_f(cd)} mm`, 13, "start", ACC, 700);
  b += text(370, 115, `感測器對角 ${fixed(d, 3)} mm`, 13, "start", INK);
  b += text(370, 150, ok ? "✓ 完整涵蓋" : edge ? "像圈臨界" : "標稱像圈不足", 14, "start", ok ? OK : risk, 700);
  if (!ok) b += text(370, 172, "→ 核對四角亮度與清晰度", 12, "start", risk);
  return svg(W, H, b);
}

function figNyquist({ pixel = 3.45, m = 0.169 }) {
  const W = 540, H = 210, n = 16, cw = 28, x0 = 46;
  let b = text(x0, 30, "空間頻率最高的圖案：一黑一白 = 1 線對（lp）", 12, "start", INK, 600);
  for (let i = 0; i < n; i++) b += rect(x0 + i * cw, 50, cw, 50, i % 2 === 0 ? "#1e293b" : "#fff", INK, 1);
  for (let i = 0; i < n; i++) b += rect(x0 + i * cw, 120, cw, 30, i % 2 ? ACC_L : ACC, ACC, 1, 0, null, 0.8);
  b += text(x0 - 6, 75, "圖案", 11, "end", MUTED);
  b += text(x0 - 6, 135, "像素", 11, "end", MUTED);
  b += hdim(x0, x0 + 2 * cw, 170, "1 lp = 2 px", ACC, 12, false);
  const lp = pixel ? 1000 / (2 * pixel) : 0;
  b += text(x0 + 3 * cw, 180, `感測器 Nyquist = 1/(2×${_f(pixel)} µm) = ${_f(lp)} lp/mm　→ 物方 ${_f(lp * m)} lp/mm`, 12, "start", INK);
  return svg(W, H, b);
}

// ===================================================================== 3. 景深與繞射
function figDof({ n = 8, m = 0.169, pixel = 3.45, k = 2 }) {
  const W = 540, H = 300, c = (pixel * k) / 1000, dof = m ? (2 * n * c * (1 + m)) / m ** 2 : 0;
  const cx = 230, yl = 50, yf = 200, ap = clamp(dv(140, n) * 2.8, 18, 120), band = clamp(n * 7, 14, 120);
  let b = path(`M${cx - 75},${yl} Q${cx},${yl - 20} ${cx + 75},${yl} Q${cx},${yl + 20} ${cx - 75},${yl} Z`, "#bfdbfe", INK, 1.5);
  b += rect(cx - 75, yl - 3, 75 - ap / 2, 6, INK, INK, 0) + rect(cx + ap / 2, yl - 3, 75 - ap / 2, 6, INK, INK, 0);
  b += text(cx - 82, yl, `光圈 F${_f(n, 1)}`, 12, "end", INK, 600);
  b += rect(cx - 160, yf - band / 2, 320, band, ACC_L, "none", 0, 0, null, 0.8);
  b += line(cx - 160, yf - band / 2, cx + 160, yf - band / 2, ACC, 1, "5 4");
  b += line(cx - 160, yf + band / 2, cx + 160, yf + band / 2, ACC, 1, "5 4");
  b += line(cx - 170, yf, cx + 170, yf, INK, 1.5);
  b += text(cx - 174, yf, "對焦面", 11, "end", INK);
  for (const sx of [-1, 1]) {
    const xTop = cx + (sx * ap) / 2, xBot = cx - (((sx * ap) / 2) * (H - 30 - yf)) / (yf - yl);
    b += line(xTop, yl, cx, yf, LIGHT, 1.6) + line(cx, yf, xBot, H - 30, LIGHT, 1.6, null, null, 0.7);
  }
  b += vdim(cx + 180, yf - band / 2, yf + band / 2, `DOF ≈ ${_f(dof)} mm`, ACC, 13);
  b += text(cx, H - 10, `容許模糊 c = ${_f(c * 1000)} µm（${_f(k, 1)} px）　F 值越大 → 光錐越窄 → 景深越大`, 11, "middle", MUTED);
  return svg(W, H, b);
}

function figAiry({ wl = 550, n = 8, m = 0.169, pixel = 3.45 }) {
  const W = 540, H = 250, d = ((2.44 * wl) / 1000) * n * (1 + m), ratio = pixel ? d / pixel : 0, cs = 30, g = 7, x0 = 50, y0 = 20;
  let b = "";
  for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) b += rect(x0 + i * cs, y0 + j * cs, cs, cs, "#f8fafc", SOFT, 1);
  const cx = x0 + (g * cs) / 2, cy = y0 + (g * cs) / 2, r = clamp((ratio * cs) / 2, 2, (g * cs) / 2);
  const col = ratio <= 2 ? OK : ratio <= 3 ? WARN : NG;
  for (const [rr, op] of [[r * 1.64, 0.12], [r * 1.25, 0.2], [r, 0.55], [r * 0.6, 0.8]]) b += circle(cx, cy, rr, col, "none", 0, op);
  b += circle(cx, cy, r, "none", col, 1.5);
  b += text(320, 70, `Airy 直徑 ${_f(d)} µm`, 14, "start", INK, 700);
  b += text(320, 98, `= ${_f(ratio)} 個像素`, 14, "start", col, 700);
  b += text(320, 130, "≤ 2 px 良好　2~3 px 略軟　> 3 px 繞射限制", 11, "start", MUTED);
  b += text(320, 160, `波長 ${int(wl)} nm、有效 F ${_f(n * (1 + m), 1)}`, 12, "start", INK);
  b += text(cx, y0 + g * cs + 16, "每格 = 1 像素", 11, "middle", MUTED);
  return svg(W, H, b);
}

function figFTradeoff() {
  const W = 540, H = 250;
  let b = "";
  [["F2.8 大光圈", 90, 24, 6, "景深淺、繞射小、亮"], ["F16 小光圈", 22, 110, 22, "景深深、繞射大、暗"]].forEach(([label, ap, band, airy, note], i) => {
    const cx = 140 + i * 260;
    b += path(`M${cx - 60},40 Q${cx},24 ${cx + 60},40 Q${cx},56 ${cx - 60},40 Z`, "#bfdbfe", INK, 1.5);
    b += rect(cx - 60, 37, 60 - ap / 2, 6, INK, INK, 0) + rect(cx + ap / 2, 37, 60 - ap / 2, 6, INK, INK, 0);
    b += rect(cx - 90, 150 - band / 2, 180, band, ACC_L, "none", 0);
    for (const sx of [-1, 1]) b += line(cx + (sx * ap) / 2, 40, cx, 150, LIGHT, 1.5) + line(cx, 150, cx - ((sx * ap) / 2) * 0.8, 230, LIGHT, 1.5, null, null, 0.6);
    b += circle(cx + 70, 150, airy / 2 + 2, airy > 10 ? NG : OK, "none", 0, 0.5);
    b += text(cx, 14, label, 13, "middle", INK, 700);
    b += text(cx, 244, note, 11, "middle", MUTED);
  });
  return svg(W, H, b);
}

// ===================================================================== 4. 動態取像
function figMotionBlur({ v = 500, t = 100, r = 0.02, b: bIn }) {
  const W = 540, H = 210;
  const blur = bIn !== undefined ? bIn || 0 : r ? (v * t) / 1e6 / r : 0;
  const cs = 30, n = 14, x0 = 60, y0 = 70, objW = 3 * cs, col = blur <= 1 ? OK : blur <= 2 ? WARN : NG, steps = 6, span = clamp(blur, 0, 8) * cs;
  let s = "";
  for (let i = 0; i < n; i++) s += rect(x0 + i * cs, y0, cs, cs * 2, "#f8fafc", SOFT, 1);
  for (let i = 0; i < steps; i++) s += rect(x0 + 3 * cs + (span * i) / (steps - 1), y0 + 10, objW, cs * 2 - 20, col, "none", 0, 3, null, 0.18);
  s += rect(x0 + 3 * cs + span, y0 + 10, objW, cs * 2 - 20, col, col, 1.5, 3, null, 0.7);
  s += line(x0 + 3 * cs, y0 - 18, x0 + 3 * cs + Math.max(span, 30), y0 - 18, INK, 1.5, null, "end");
  s += text(x0 + 3 * cs, y0 - 32, "曝光期間的移動", 11, "start", INK);
  s += text(W / 2, y0 + cs * 2 + 30, `拖影 = ${_f(blur)} px`, 15, "middle", col, 700);
  s += text(W / 2, y0 + cs * 2 + 52, "每格 = 1 像素；≤ 1 px 可接受", 11, "middle", MUTED);
  return svg(W, H, s);
}

const figMaxExposure = ({ b = 1, r = 0.02, v = 500 }) => figMotionBlur({ v, t: v ? ((b * r) / v) * 1e6 : 0, r, b });

function figSpeed({ v_mmin = 30, pitch = 100 }) {
  const W = 540, H = 220, v = (v_mmin * 1000) / 60, gap = 130;
  let b = camera(270, 10, 56, 34, 30, 18, "");
  b += lightRays([[270, 62, 270, 128]], 0.5);
  b += rect(30, 150, 480, 22, "#64748b", INK, 1.5, 11);
  for (let x = 42; x < 510; x += 24) b += circle(x, 161, 4, "#94a3b8", "none", 0);
  for (let i = 0; i < 4; i++) b += rect(55 + i * gap, 118, 60, 32, OBJ, INK, 1.5, 4);
  b += hdim(85, 85 + gap, 105, `間距 ${_f(pitch)} mm`, INK, 11);
  b += line(380, 196, 500, 196, ACC, 2, null, "end");
  b += text(372, 196, `${_f(v_mmin)} m/min = ${_f(v)} mm/s`, 12, "end", ACC, 700);
  b += text(30, 196, `每 ${_f(v ? (pitch / v) * 1000 : 0)} ms 一件`, 12, "start", INK);
  return svg(W, H, b);
}

function figFps({ v = 500, fov = 60, overlap = 5, cam_fps = 30 }) {
  const W = 540, H = 222, s = 120 / Math.max(fov, 1), step = (fov - overlap) * s;
  let b = rect(20, 120, 500, 30, OBJ, INK, 1.5) + text(270, 135, "連續移動的材料", 11, "middle", INK);
  for (let i = 0; i < 4; i++) {
    const x = 40 + i * step;
    if (x + fov * s > 520) break;
    b += rect(x, 40 + (i % 2) * 30, fov * s, 26, ACC_L, ACC, 1.5, 3);
    b += text(x + (fov * s) / 2, 53 + (i % 2) * 30, `第 ${i + 1} 張`, 11, "middle", ACC, 600);
  }
  b += line(420, 175, 520, 175, ACC, 2, null, "end") + text(412, 175, `${_f(v)} mm/s`, 12, "end", ACC, 700);
  b += text(20, 175, `每張前進 ${_f(fov - overlap)} mm → ${_f(fov > overlap ? v / (fov - overlap) : 0)} fps`, 12, "start", INK, 600);
  const vmax = fov > overlap ? (fov - overlap) * cam_fps : 0;
  b += text(20, 204, `相機 ${_f(cam_fps)} fps 最高可涵蓋 ${_f(vmax)} mm/s`, 12, "start", vmax >= v ? OK : NG, 700);
  return svg(W, H, b);
}

function figRolling({ v = 200, rows = 3000, line_time = 10, r = 0.05 }) {
  const W = 540, H = 220, skew = r ? (v * (rows - 1) * line_time) / 1e6 / r : 0, sk = clamp(skew / 3, 0, 70);
  let b = text(135, 20, "全域快門：同時曝光", 13, "middle", INK, 700) + text(400, 20, "捲簾快門：逐行曝光", 13, "middle", INK, 700);
  b += rect(85, 50, 100, 100, ACC_L, ACC, 2);
  b += poly([[350, 50], [450, 50], [450 + sk, 150], [350 + sk, 150]], sk > 3 ? "#fee2e2" : ACC_L, sk > 3 ? NG : ACC, 2);
  for (let j = 1; j < 10; j++) { const y = 50 + j * 10; b += line(330, y, 520, y, MUTED, 0.6, "2 3"); }
  b += line(310, 55, 310, 145, INK, 1.2, null, "end") + text(304, 100, "讀出順序", 10, "end", MUTED);
  b += text(400, 178, `歪斜 ≈ ${fixed(skew, 2)} px`, 14, "middle", skew > 5 ? NG : skew > 1 ? WARN : OK, 700);
  b += text(135, 178, "形狀正確", 14, "middle", OK, 700);
  b += line(220, 200, 320, 200, INK, 1.5, null, "end") + text(270, 188, "物體移動", 10, "middle", MUTED);
  return svg(W, H, b);
}

// ===================================================================== 5. 線掃描
function figLineScan({ fov = 300, npx = 8192, v = 1000, max_khz = 80 }) {
  const W = 540, H = 280, r = npx ? fov / npx : 0, hz = r ? v / r : 0;
  let b = camera(270, 8, 120, 30, 40, 18, "線掃相機");
  b += poly([[250, 56], [290, 56], [450, 170], [90, 170]], LIGHT_L, "none", 0, 0.6);
  b += poly([[60, 150], [480, 150], [520, 250], [20, 250]], OBJ, INK, 1.5);
  for (let k = 1; k < 8; k++) { const yy = 170 + k * 10; if (yy < 250) b += line(90 - (yy - 170) * 0.4, yy, 450 + (yy - 170) * 0.4, yy, "#94a3b8", 0.7); }
  b += line(90, 170, 450, 170, NG, 3);
  b += text(460, 168, "掃描線", 11, "start", NG, 700);
  b += line(30, 268, 130, 268, ACC, 2, null, "end");
  b += text(140, 268, `${_f(v)} mm/s → 逐行組成影像`, 12, "start", ACC, 700);
  b += text(20, 120, `寬 ${_f(fov)} mm / ${int(npx)} px`, 12, "start", INK);
  b += text(20, 140, `= ${_f(r * 1000)} µm/px`, 12, "start", INK, 700);
  b += text(520, 110, `行頻 ${_f(hz / 1000)} kHz`, 14, "end", ACC, 700);
  b += text(520, 130, `相機上限 ${_f(max_khz)} kHz`, 11, "end", MUTED);
  return svg(W, H, b);
}

function figLsAlong({ v = 2000, max_khz = 50, cross_um = 30 }) {
  const W = 540, H = 210, along = max_khz ? (v / (max_khz * 1000)) * 1000 : 0, ratio = cross_um ? along / cross_um : 1, s = 70;
  let b = text(130, 22, "理想：正方形像素", 13, "middle", INK, 700) + text(390, 22, "實際：最高行頻下", 13, "middle", INK, 700);
  b += rect(95, 50, s, s, ACC_L, ACC, 2);
  const hh = clamp(s * ratio, 20, 150), col = ratio <= 1 ? OK : ratio <= 1.5 ? WARN : NG;
  b += rect(355, 50, s, hh, ratio > 1 ? "#fee2e2" : ACC_L, col, 2);
  b += text(130, 140, `${_f(cross_um)} × ${_f(cross_um)} µm`, 12);
  b += text(470, 50 + hh / 2, `縱向 ${_f(along)} µm`, 12, "start", col, 700);
  b += text(390, 50 + hh + 18, `比例 ${_f(ratio)}`, 12, "middle", col, 700);
  b += line(250, 190, 250, 140, INK, 1.5, null, "end") + text(262, 165, "移動方向", 10, "start", MUTED);
  return svg(W, H, b);
}

function figEncoder({ ppr = 2500, mult = 4, dia = 63.66, res = 0.04 }) {
  const W = 540, H = 230, ppmm = dia ? (ppr * mult) / (Math.PI * dia) : 0, div = Math.max(1, pyRound(ppmm * res));
  let b = circle(80, 110, 50, OBJ, INK, 2) + circle(80, 110, 18, "#475569", INK, 1.5);
  for (let a = 0; a < 360; a += 30) b += line(80, 110, 80 + 50 * Math.cos((a * Math.PI) / 180), 110 + 50 * Math.sin((a * Math.PI) / 180), MUTED, 0.6);
  b += text(80, 180, `滾輪 Ø${_f(dia)} mm`, 11);
  b += text(80, 196, `${int(ppr)} PPR ×${int(mult)}`, 11, "middle", MUTED);
  const x0 = 170, y0 = 70, n = 16, pw = 330 / n;
  let d = `M${x0},${y0 + 30}`;
  for (let i = 0; i < n; i++) {
    const xa = x0 + i * pw;     // Python 中為 float，印出時帶 .0
    d += ` L${fl(xa)},${y0} L${fl(xa + pw / 2)},${y0} L${fl(xa + pw / 2)},${y0 + 30} L${fl(xa + pw)},${y0 + 30}`;
  }
  b += path(d, "none", INK, 1.4);
  b += text(x0, y0 - 16, "編碼器脈波", 11, "start", INK, 600);
  for (let i = 0; i < n; i += div) b += line(x0 + i * pw, y0 + 36, x0 + i * pw, y0 + 90, NG, 1.6, null, "end");
  b += text(x0, y0 + 110, `每 ${div} 個脈波觸發一行 → ${_f(ppmm ? (div / ppmm) * 1000 : 0)} µm/行`, 13, "start", NG, 700);
  b += text(x0, y0 + 132, `${_f(ppmm)} pulse/mm`, 11, "start", MUTED);
  return svg(W, H, b);
}

function figLsImage({ length = 500, res = 0.04, npx = 8192 }) {
  const W = 540, H = 230, lines = res ? length / res : 0;
  let b = rect(200, 20, 140, 190, ACC_L, ACC, 1.5);
  for (let j = 0; j < 190; j += 6) b += line(200, 20 + j, 340, 20 + j, ACC, 0.4, null, null, 0.6);
  b += rect(200, 20, 140, 6, NG, NG, 0, 0, null, 0.8) + text(350, 23, "← 一次掃描一行", 11, "start", NG, 600);
  b += hdim(200, 340, 222, `${int(npx)} px`, INK, 11, false);
  b += vdim(180, 20, 210, `${intc(lines)} 行`, INK, 12, "left");
  b += text(360, 120, `長 ${_f(length)} mm ÷ ${_f(res * 1000)} µm`, 12, "start");
  return svg(W, H + 10, b);
}

function figLsCameras({ width = 1600, res = 0.1, npx = 8192, overlap = 10 }) {
  const W = 560, H = 230, cover = npx * res;
  if (cover <= overlap) return svg(W, H, text(W / 2, H / 2, "單台涵蓋寬度需大於重疊量", 14, "middle", NG));
  const n = width <= cover ? 1 : Math.ceil((width - overlap) / (cover - overlap)), per = (width + (n - 1) * overlap) / n;
  const s = dv(480, width), x0 = 40;
  let b = rect(x0, 170, width * s, 30, OBJ, INK, 1.5, 3) + text(x0 + (width * s) / 2, 185, `材料寬 ${_f(width)} mm`, 12, "middle", INK, 600);
  for (let i = 0; i < Math.min(n, 12); i++) {
    const xs = x0 + i * (per - overlap) * s, cx = xs + (per * s) / 2;
    b += rect(cx - 12, 30, 24, 22, "#475569", INK, 1, 3);
    b += poly([[cx - 5, 52], [cx + 5, 52], [xs + per * s, 170], [xs, 170]], ACC_L, ACC, 1, 0.55);
  }
  b += text(W / 2, 16, `需要 ${n} 台線掃相機，每台 FOV ${_f(per)} mm`, 13, "middle", ACC, 700);
  return svg(W, H, b);
}

// ===================================================================== 6. 頻寬、節拍
function bar(need, cap, unit, title) {
  const W = 540, H = 150, u = cap ? need / cap : 0, col = u <= 0.8 ? OK : u <= 1 ? WARN : NG, x0 = 30, bw = 480;
  let b = text(x0, 22, title, 13, "start", INK, 700);
  b += rect(x0, 50, bw, 34, FILL, INK, 1.2, 6);
  b += rect(x0, 50, bw * clamp(u, 0, 1), 34, col, "none", 0, 6, null, 0.85);
  if (u > 1) b += text(x0 + bw - 8, 67, "超出！", 13, "end", "#fff", 700);
  b += line(x0 + bw * 0.8, 44, x0 + bw * 0.8, 90, INK, 1, "4 3") + text(x0 + bw * 0.8, 102, "80% 建議上限", 10, "middle", MUTED);
  b += text(x0, 125, `需求 ${_f(need)} ${unit}　／　介面 ${_f(cap)} ${unit}　＝　使用率 ${pyFormat(u, ".0%")}`, 13, "start", col, 700);
  return svg(W, H, b);
}
const figBwArea = ({ w = 2448, h = 2048, bits = 8, fps = 30, cap = 380 }) => bar((((w * h * bits) / 8) * fps) / 1e6, cap, "MB/s", "資料頻寬 vs 介面頻寬");
const figBwLine = ({ npx = 8192, bits = 8, khz = 50, cap = 600 }) => bar((((npx * bits) / 8) * khz * 1000) / 1e6, cap, "MB/s", "資料頻寬 vs 介面頻寬");

function figTransfer({ w = 5472, h = 3648, bits = 8, cap = 115 }) {
  const W = 540, H = 130, t = cap ? ((w * h * bits) / 8 / 1e6 / cap) * 1000 : 0, bw = clamp(t * 2, 20, 480);
  let b = text(30, 22, "一張影像的傳輸時間", 13, "start", INK, 700);
  b += rect(30, 45, bw, 30, ACC, "none", 0, 4, null, 0.8) + text(36 + bw, 60, `${_f(t)} ms`, 13, "start", ACC, 700);
  b += text(30, 105, `影像 ${_f((w * h * bits) / 8 / 1e6)} MB ÷ ${_f(cap)} MB/s`, 12, "start", MUTED);
  return svg(W, H, b);
}

function figCycle({ shots = 2, exp = 1, transfer = 15, proc = 120, move = 50, mode = "seq", target = 0 }) {
  const W = 560, H = 220;
  shots = Math.max(1, int(shots));
  const acq = shots * (exp + transfer + move), cyc = mode === "seq" ? acq + proc : Math.max(acq, proc);
  const takt = target ? 60000 / target : 0, total = Math.max(cyc, takt) * (mode !== "seq" ? 2 : 1.15) || 1, s = 470 / total, x0 = 70;
  let b = text(20, 18, "時間軸（ms）" + (mode === "seq" ? "　循序" : "　管線化"), 13, "start", INK, 700);
  b += text(x0 - 8, 60, "取像", 12, "end") + text(x0 - 8, 110, "處理", 12, "end");
  const colors = [[exp, LIGHT, "曝光"], [transfer, ACC, "傳輸"], [move, MUTED, "移動"]];
  const onePart = (start) => {
    let x = start;
    for (let k = 0; k < shots; k++) for (const [dur, col] of colors) { if (dur > 0) b += rect(x0 + x * s, 48, dur * s, 24, col, "#fff", 1, 0, null, 0.85); x += dur; }
    const ps = mode === "seq" ? x : start + acq;
    b += rect(x0 + ps * s, 98, proc * s, 24, "#7c3aed", "#fff", 1, 0, null, 0.75);
  };
  onePart(0);
  if (mode !== "seq") onePart(cyc);
  b += line(x0 + cyc * s, 36, x0 + cyc * s, 140, INK, 1.5);
  b += text(x0 + cyc * s, 152, `Cycle ${_f(cyc)} ms`, 12, "middle", INK, 700);
  if (takt) {
    const col = cyc <= takt * 0.8 ? OK : cyc <= takt ? WARN : NG;
    b += line(x0 + takt * s, 30, x0 + takt * s, 170, col, 2, "6 4");
    b += text(x0 + takt * s, 182, `節拍 ${_f(takt)} ms`, 12, "middle", col, 700);
  }
  let lx = x0;
  for (const [, col, lab] of [...colors, [1, "#7c3aed", "處理"]]) { b += rect(lx, 200, 12, 12, col, "none", 0) + text(lx + 16, 206, lab, 11, "start"); lx += 64; }
  return svg(W, H, b);
}

// ===================================================================== 7. 精度與品質
function figAccuracy({ tol = 0.1, ratio = 10, r = 0.01, k = 0.5 }) {
  const W = 540, H = 210, x0 = 40, bw = 460, n = int(clamp(ratio, 1, 20));
  let b = text(x0, 20, "全公差帶切成 n 等分，以 1 等分為取樣目標", 12, "start", INK, 600);
  for (let i = 0; i < n; i++) b += rect(x0 + (i * bw) / n, 40, bw / n, 30, i === 0 ? ACC : ACC_L, ACC, 1);
  b += hdim(x0, x0 + bw, 90, `公差帶 ${_f(tol, 4)} mm`, INK, 12, false);
  const need = ratio ? tol / ratio : 0, theo = r * k, s = tol ? bw / tol : 0, col = theo <= need ? OK : theo <= 2 * need ? WARN : NG;
  b += rect(x0, 130, clamp(r * s, 1, bw), 18, "#94a3b8", "none", 0, 3) + text(x0 + clamp(r * s, 1, bw) + 6, 139, `1 像素 ${_f(r * 1000)} µm`, 11, "start");
  b += rect(x0, 158, clamp(theo * s, 1, bw), 18, col, "none", 0, 3) + text(x0 + clamp(theo * s, 1, bw) + 6, 167, `取樣初估 ${_f(theo * 1000)} µm（×${_f(k)}）`, 11, "start", col, 700);
  b += text(x0 + bw / n / 2, 55, `${_f(need * 1000)}µm`, 10, "middle", "#fff", 700);
  return svg(W, H, b);
}

function pyFloat(x) {
  if (/^[+-]?(\d+(_\d+)*\.?(\d+(_\d+)*)?|\.\d+(_\d+)*)([eE][+-]?\d+)?$/.test(x)) return Number(x.replace(/_/g, ""));
  if (/^[+-]?(inf|infinity)$/i.test(x)) return x.startsWith("-") ? -Infinity : Infinity;
  if (/^[+-]?nan$/i.test(x)) return NaN;
  throw new FigError("ValueError");
}

function figRepeat({ data = "", tol = 0 }) {
  const W = 540, H = 220;
  let vals;
  try { vals = String(data).replace(/,/g, " ").replace(/[，;]/g, " ").split(/\s+/).filter(Boolean).map(pyFloat); } catch { vals = []; }
  if (vals.length < 2 || !vals.every(Number.isFinite)) return svg(W, H, text(W / 2, H / 2, "請輸入同一工件至少 2 筆有效讀值", 13, "middle", MUTED));
  const mu = vals.reduce((a, x) => a + x, 0) / vals.length, sd = Math.sqrt(vals.reduce((a, x) => a + (x - mu) ** 2, 0) / (vals.length - 1));
  let lo = Math.min(Math.min(...vals), mu - 3.5 * sd), hi = Math.max(Math.max(...vals), mu + 3.5 * sd);
  if (hi === lo) hi += 1;
  const y = (v) => 190 - ((v - lo) / (hi - lo)) * 160, x0 = 60, x1 = 510;
  let b = rect(x0, y(mu + 3 * sd), x1 - x0, y(mu - 3 * sd) - y(mu + 3 * sd), ACC_L, "none", 0);
  b += line(x0, y(mu), x1, y(mu), ACC, 1.5) + text(x1 + 4, y(mu), "平均", 10, "start", ACC);
  b += text(x1 + 4, y(mu + 3 * sd), "+3s", 10, "start", ACC) + text(x1 + 4, y(mu - 3 * sd), "−3s", 10, "start", ACC);
  const step = (x1 - x0 - 20) / Math.max(vals.length - 1, 1);
  vals.forEach((v, i) => { b += circle(x0 + 10 + i * step, y(v), 4, INK, "#fff", 1); });
  b += text(x0, 16, `n = ${vals.length}　樣本標準差 s = ${pyFormat(sd, ".4g")}　±3s = ${pyFormat(3 * sd, ".4g")}`, 12, "start", INK, 700);
  return svg(W, H, b);
}

function figCpk({ usl = 10.05, lsl = 9.95, mean = 10.01, sd = 0.01 }) {
  const W = 540, H = 230;
  if (sd <= 0 || usl <= lsl) return svg(W, H, text(W / 2, H / 2, "輸入有誤", 13, "middle", NG));
  const lo = Math.min(lsl, mean - 4 * sd) - (usl - lsl) * 0.1, hi = Math.max(usl, mean + 4 * sd) + (usl - lsl) * 0.1;
  const X = (v) => 40 + ((v - lo) / (hi - lo)) * 460, pts = [], tl = [], tr = [];
  for (let i = 0; i <= 200; i++) {
    const v = lo + ((hi - lo) * i) / 200, yv = 190 - 150 * Math.exp(-0.5 * ((v - mean) / sd) ** 2);
    pts.push([X(v), yv]);
    if (v <= lsl) tl.push([X(v), yv]);
    if (v >= usl) tr.push([X(v), yv]);
  }
  let b = "";
  for (const t of [tl, tr]) if (t.length > 1) b += poly([[t[0][0], 190], ...t, [t[t.length - 1][0], 190]], NG, "none", 0, 0.45);
  b += poly(pts, "none", ACC, 2, undefined, false) + line(40, 190, 500, 190, INK, 1);
  for (const [v, lab, col] of [[lsl, "LSL", NG], [usl, "USL", NG], [mean, "μ", ACC]])
    b += line(X(v), 30, X(v), 195, col, 1.5, lab !== "μ" ? "5 4" : null) + text(X(v), 210, lab, 12, "middle", col, 700);
  const cpk = Math.min(usl - mean, mean - lsl) / (3 * sd);
  b += text(40, 18, `Cpk = ${fixed(cpk, 2)}　紅色＝超出規格的機率`, 13, "start", cpk >= 1.33 ? OK : cpk >= 1 ? WARN : NG, 700);
  return svg(W, H + 10, b);
}

function figGrr({ ev = 0.002, av = 0.001, tol = 0.1 }) {
  const W = 540, H = 150, g = Math.hypot(ev, av), pt = tol ? (6 * g) / tol : 0, col = pt <= 0.1 ? OK : pt <= 0.3 ? WARN : NG;
  let b = text(30, 20, "量測系統變異（6σ_GRR）佔公差的比例", 13, "start", INK, 700);
  b += rect(30, 45, 480, 28, FILL, INK, 1.2, 4) + text(270, 59, `公差 ${_f(tol, 4)}`, 11, "middle", MUTED);
  b += rect(30, 85, 480 * clamp(pt, 0, 1), 28, col, "none", 0, 4, null, 0.85);
  b += text(40 + 480 * clamp(pt, 0, 1), 99, pyFormat(pt, ".1%"), 13, "start", col, 700);
  b += text(30, 135, "< 10% 可接受　10~30% 有條件　> 30% 不可接受", 11, "start", MUTED);
  return svg(W, H, b);
}

function figConfusion({ tp = 98, fp = 15, fn = 2, tn = 885 }) {
  const W = 540, H = 260, x0 = 170, y0 = 50, cw = 160, ch = 85;
  let b = text(x0 + cw / 2, 36, "判定 NG", 12, "middle", INK, 700) + text(x0 + cw * 1.5, 36, "判定 OK", 12, "middle", INK, 700);
  b += text(x0 - 10, y0 + ch / 2, "實際 NG", 12, "end", INK, 700) + text(x0 - 10, y0 + ch * 1.5, "實際 OK", 12, "end", INK, 700);
  for (const [i, j, v, lab, fill, col] of [[0, 0, tp, "TP 正確檢出", "#bbf7d0", OK], [1, 0, fn, "FN 漏殺", "#fecaca", NG],
    [0, 1, fp, "FP 過殺", "#fde68a", WARN], [1, 1, tn, "TN 正確放行", "#dcfce7", OK]]) {
    b += rect(x0 + i * cw, y0 + j * ch, cw, ch, fill, "#fff", 3, 8);
    b += text(x0 + i * cw + cw / 2, y0 + j * ch + 32, intc(v), 22, "middle", col, 800);
    b += text(x0 + i * cw + cw / 2, y0 + j * ch + 60, lab, 12, "middle", INK, 600);
  }
  const esc = tp + fn ? pyFormat(fn / (tp + fn), ".2%") : "無法計算（無 NG 樣本）";
  const ovk = fp + tn ? pyFormat(fp / (fp + tn), ".2%") : "無法計算（無 OK 樣本）";
  b += text(W / 2, y0 + 2 * ch + 26, `漏殺率 ${esc}　｜　過殺率 ${ovk}`, 13, "middle", INK, 700);
  return svg(W, H + 10, b);
}

// ===================================================================== 8. 光源與影像
function figExposure({ n1 = 2.8, n2 = 8 }) {
  const W = 540, H = 200;
  let b = "";
  [[n1, "原光圈"], [n2, "新光圈"]].forEach(([n, lab], i) => {
    const cx = 140 + i * 260, r = clamp(dv(60 * 2.8, n), 6, 70);
    b += circle(cx, 95, 72, "#1e293b", INK, 1.5) + circle(cx, 95, r, LIGHT_L, LIGHT, 2);
    b += text(cx, 185, `${lab} F${_f(n, 1)}`, 13, "middle", INK, 700);
  });
  const ratio = n1 ? (n2 / n1) ** 2 : 1;
  b += line(225, 95, 315, 95, INK, 1.5, null, "end");
  b += text(270, 78, `進光 ×${_f(dv(1, ratio))}`, 12, "middle", WARN, 700);
  b += text(270, 115, `曝光需 ×${_f(ratio)}`, 12, "middle", ACC, 700);
  return svg(W, H, b);
}

function figInverseSq({ e1 = 10000, d1 = 50, d2 = 100 }) {
  const W = 540, H = 220, k = d1 ? d2 / d1 : 1, sx = 60, x1 = 60 + 150, x2 = 60 + 150 * clamp(k, 0.3, 2.3);
  let b = circle(sx, 110, 10, LIGHT, LIGHT, 1);
  for (const dy of [-1, 1]) b += line(sx, 110, x2 + 10, 110 + (dy * 30 * (x2 + 10 - sx)) / 150, LIGHT, 1.2, null, null, 0.7);
  const h1 = ((30 * (x1 - sx)) / 150) * 2, h2 = ((30 * (x2 - sx)) / 150) * 2;
  b += rect(x1 - 3, 110 - h1 / 2, 6, h1, ACC, "none", 0) + rect(x2 - 3, 110 - h2 / 2, 6, h2, ACC_L, ACC, 1);
  b += text(x1, 110 - h1 / 2 - 14, `${_f(d1)} mm：${_f(e1)} lx`, 11, "middle", INK, 600);
  b += text(x2, 110 + h2 / 2 + 16, `${_f(d2)} mm：${_f(dv(e1, k ** 2))} lx`, 11, "middle", ACC, 700);
  b += text(W - 20, 30, `距離 ×${_f(k)} → 照度 ×${_f(dv(1, k ** 2))}`, 13, "end", INK, 700);
  return svg(W, H, b);
}

function figContrast({ g_def = 80, g_bg = 150, noise = 6 }) {
  const W = 540, H = 230, X = (g) => 40 + (g / 255) * 460;
  let b = line(40, 190, 500, 190, INK, 1);
  for (const g of [0, 64, 128, 192, 255]) b += text(X(g), 204, String(g), 10, "middle", MUTED);
  const sd = Math.max(noise, 0.5);
  for (const [mu, col, lab] of [[g_def, NG, "瑕疵"], [g_bg, ACC, "背景"]]) {
    const pts = [];
    for (let i = 0; i < 511; i++) { const g = i * 0.5; pts.push([X(g), 190 - 140 * Math.exp(-0.5 * ((g - mu) / sd) ** 2)]); }
    b += poly([[X(0), 190], ...pts, [X(255), 190]], col, col, 1.5, 0.3);
    b += text(X(mu), 36, `${lab} ${_f(mu)}`, 12, "middle", col, 700);
  }
  const th = (g_def + g_bg) / 2;
  b += line(X(th), 30, X(th), 190, INK, 1.2, "5 4") + text(X(th), 220, `門檻 ${_f(th)}`, 11, "middle", INK, 600);
  const cnr = noise ? Math.abs(g_def - g_bg) / noise : 0, col = cnr >= 5 ? OK : cnr >= 3 ? WARN : NG;
  b += text(500, 16, `CNR = ${_f(cnr)}`, 14, "end", col, 700);
  b += text(40, 16, "兩峰分得越開、越窄 → 越好分", 11, "start", MUTED);
  return svg(W, H, b);
}

function figDr({ fwc = 10500, rn = 2.3, adc = 8 }) {
  const W = 540, H = 160;
  log10(Math.max(rn, 0.1)); log10(Math.max(fwc, 1));
  const X = (v) => 40 + (log10(v) / 6) * 460;
  let b = text(40, 20, "電子數（對數刻度）", 12, "start", INK, 600);
  b += line(40, 90, 500, 90, INK, 1);
  for (let e = 0; e < 7; e++) b += line(X(10 ** e), 86, X(10 ** e), 94, INK, 1) + text(X(10 ** e), 108, `10^${e}`, 10, "middle", MUTED);
  b += rect(X(Math.max(rn, 1)), 55, X(fwc) - X(Math.max(rn, 1)), 26, ACC, "none", 0, 4, null, 0.75);
  b += text(X(Math.max(rn, 1)), 45, `雜訊底限 ${_f(rn)} e⁻`, 11, "start", NG, 600);
  b += text(X(fwc), 45, `飽和 ${_f(fwc)} e⁻`, 11, "end", ACC, 600);
  const db = rn ? 20 * log10(fwc / rn) : 0;
  b += text(W / 2, 140, `動態範圍 ${_f(db)} dB ≈ ${_f(rn ? log2(fwc / rn) : 0, 1)} bit　（輸出 ${int(adc)} bit = ${2 ** int(adc)} 階）`, 13, "middle", INK, 700);
  return svg(W, H, b);
}

export default {
  pixel_res: figPixelRes, req_pixels_defect: figReqPixels, fov_from_object: figFovFromObject, camera_count: figCameraCount,
  sensor_size: figSensorSize, pmag: figPmag, fov_from_mag: figFovFromMag, focal_length: figFocalLength, fov_from_f: figFovFromF,
  extension_tube: figExtension, image_circle: figImageCircle, nyquist: figNyquist, dof: figDof, airy: figAiry, f_for_dof: figFTradeoff,
  motion_blur: figMotionBlur, max_exposure: figMaxExposure, speed_convert: figSpeed, fps_needed: figFps, rolling_shutter: figRolling,
  ls_line_rate: figLineScan, ls_along_res: figLsAlong, encoder: figEncoder, ls_image_size: figLsImage, ls_cameras: figLsCameras,
  bandwidth_area: figBwArea, bandwidth_line: figBwLine, transfer_time: figTransfer, cycle_time: figCycle,
  accuracy_rule: figAccuracy, repeatability: figRepeat, cpk: figCpk, grr: figGrr, detection_metrics: figConfusion,
  exposure_equiv: figExposure, inverse_square: figInverseSq, contrast_cnr: figContrast, dynamic_range: figDr,
};
