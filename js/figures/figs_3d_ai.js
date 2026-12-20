// 3D 與 AI 公式圖（對應 Python mvtk/figures/figs_3d_ai.py 的公式部分）
import { fixed, pyFormat, pyRound } from "../core/py.js";
import { ACC, ACC_L, FILL, INK, LIGHT, MUTED, NG, OBJ, OK, WARN, circle, hdim, line, poly, rect, svg, text, vdim, fl } from "./svg.js";
import FORMULA_FIGS, { _f, clamp, dv, intc } from "./formula_figs.js";

const PURPLE = "#7c3aed";
const int = Math.trunc;
const rad = (d) => (d * Math.PI) / 180;
/** Python math.log：非正數丟錯 */
const ln = (x) => { if (!(x > 0)) throw new Error("math domain error"); return Math.log(x); };

const laser = (cx, top, label = "雷射") => rect(cx - 14, top, 28, 34, "#991b1b", INK, 1.2, 4) + text(cx, top + 17, label, 9, "middle", "#fff", 700);
const sensorBox = (cx, cy, w = 26, h = 20) => rect(cx - w / 2, cy - h / 2, w, h, "#475569", INK, 1.2, 4);

// ===================================================================== 3D
function figTri({ theta = 30, config = "std", r = 0.02, k = 0.25, rows = 0 }) {
  const W = 540, H = 300, t = rad(clamp(theta, 5, 80)), sx = 210, base = 250, stepH = 46;
  let b = text(16, 18, "雷射三角量測" + (config === "std" ? "（標準型）" : "（反射型）"), 13, "start", INK, 700);
  b += rect(60, base, 340, 22, OBJ, INK, 1.5, 2);
  b += rect(sx - 10, base - stepH, 120, stepH, "#e2e8f0", INK, 1.5, 2);
  let cx, cy, pLow, pHigh;
  if (config === "std") {
    const lx = sx, ly = 40;
    b += laser(lx, ly);
    b += line(lx, ly + 34, lx, base, NG, 2.5);
    pLow = [lx, base]; pHigh = [lx, base - stepH];
    const camD = 190;
    cx = lx + camD * Math.sin(t); cy = Math.max(base - stepH / 2 - camD * Math.cos(t), 55);
  } else {
    cx = sx; cy = 60;
    const dl = 200, lx = sx - dl * Math.sin(t), ly = base - dl * Math.cos(t);
    b += rect(lx - 14, ly - 17, 28, 34, "#991b1b", INK, 1.2, 4) + text(lx, ly, "雷射", 9, "middle", "#fff", 700);
    pLow = [sx + stepH * Math.tan(t), base]; pHigh = [sx, base - stepH];
    b += line(lx, ly, pHigh[0], pHigh[1], NG, 2.5);
    b += line(pHigh[0], pHigh[1], pLow[0], pLow[1], NG, 1.5, "4 3");
  }
  b += sensorBox(cx, cy, 34, 26) + text(cx + 26, cy - 14, "相機", 11, "start", INK, 700);
  for (const [p, col] of [[pLow, ACC], [pHigh, OK]]) { b += line(cx, cy, p[0], p[1], col, 1.3, "5 4"); b += circle(p[0], p[1], 4, col, "#fff", 1.5); }
  b += vdim(sx - 30, base - stepH, base, "Δz", INK, 12, "left");
  b += text(sx - 40, config === "std" ? 120 : 190, `θ = ${_f(theta, 1)}°`, 13, "end", ACC, 700);
  const fac = config === "std" ? Math.sin(t) : Math.tan(t), zpx = fac ? (r / fac) * 1000 : 0;
  b += text(W - 16, 260, `每像素高度 = ${_f(zpx)} µm`, 12, "end", INK, 700);
  b += text(W - 16, 280, k ? `次像素後 ≈ ${_f(zpx * k)} µm` : "", 12, "end", ACC, 700);
  if (rows) b += text(W - 16, 240, `ROI ${int(rows)} 行 → 範圍 ${_f(dv(rows * r, fac))} mm`, 12, "end", WARN, 700);
  b += text(W / 2, 295, "高度變化 Δz → 雷射點在相機中偏移 → 換算高度", 11, "middle", MUTED);
  return svg(W, H + 8, b);
}
const figTriRange = ({ r = 0.02, theta = 30, rows = 512, config = "std" }) => figTri({ theta, config, r, k: 0, rows });

function figProfile({ v = 200, dy = 0.05, f_max = 4000 }) {
  const W = 540, H = 230, n = 9, gap = 18;
  let b = text(16, 18, "逐條輪廓堆疊成 3D", 13, "start", INK, 700);
  for (let i = 0; i < n; i++) {
    const y = 60 + i * gap, pts = [];
    for (let j = 0; j < 45; j++) pts.push([80 + j * 8, y - 6 * Math.sin(j / 4 + i / 3) - (j > 20 && j < 32 ? 10 : 0)]);
    b += poly(pts, "none", i < n - 1 ? ACC : NG, i < n - 1 ? 1.5 : 2.5, undefined, false);
  }
  b += vdim(450, 60, 60 + gap, `Δy = ${_f(dy * 1000)} µm`, INK, 11);
  b += line(470, 70, 470, 200, ACC, 2, null, "end") + text(480, 140, `${_f(v)} mm/s`, 11, "start", ACC, 700);
  const f = dy ? v / dy : 0, col = !f_max || f <= f_max * 0.8 ? OK : f <= f_max ? WARN : NG;
  b += text(W / 2, 225, `輪廓頻率 = ${_f(v)} ÷ ${_f(dy)} = ${_f(f)} Hz` + (f_max ? `（上限 ${_f(f_max)} Hz）` : ""), 12, "middle", col, 700);
  return svg(W, H + 10, b);
}

function figOcclusion({ h = 3, theta_cam = 30, theta_laser = 0, width = 2 }) {
  const W = 540, H = 260, s = clamp(110 / Math.max(h, width, 0.1), 5, 60), base = 210, x0 = 170, gw = width * s, gh = h * s;
  let b = text(16, 18, "段差／凹槽造成的死角", 13, "start", INK, 700);
  b += poly([[40, base - gh], [x0, base - gh], [x0, base], [x0 + gw, base], [x0 + gw, base - gh], [500, base - gh], [500, base + 20], [40, base + 20]], OBJ, INK, 1.5);
  const tc = rad(theta_cam), occ = Math.min(h * Math.tan(tc) * s, gw);
  b += rect(x0 + gw - occ, base - 6, occ, 6, NG, "none", 0, 0, null, 0.75);
  const cnr = [x0 + gw, base - gh], tCam = (cnr[1] - 55) / Math.max(Math.cos(tc), 0.05);
  const cam = [Math.min(cnr[0] + tCam * Math.sin(tc), 505), 55];
  b += line(x0 + gw - occ, base, cam[0], cam[1], ACC, 1.2, "5 4");
  b += sensorBox(cam[0], cam[1] - 6) + text(cam[0] - 20, cam[1] - 6, "相機", 11, "end", INK, 700);
  if (theta_laser > 0) b += rect(x0, base - 3, Math.min(h * Math.tan(rad(theta_laser)) * s, gw), 3, WARN, "none", 0);
  b += vdim(x0 - 20, base - gh, base, `h ${_f(h)}`, INK, 11, "left");
  b += hdim(x0, x0 + gw, base + 40, `寬 ${_f(width)} mm`, INK, 11, false);
  const occMm = h * Math.tan(tc), col = width > occMm * 1.2 ? OK : width > occMm ? WARN : NG;
  b += text(W - 16, 240, `遮蔽 ${_f(occMm)} mm（紅色＝看不到）`, 12, "end", col, 700);
  return svg(W, H + 20, b);
}

function figStereo({ b = 100, f = 12, pixel = 3.45, z = 800, dd = 0.25 }) {
  const W = 540, H = 270, bb = clamp((b / Math.max(z, 1)) * 600, 40, 300), cx = 250, l = cx - bb / 2, r = cx + bb / 2, py = 220;
  let out = text(16, 18, "雙目視差", 13, "start", INK, 700);
  for (const x of [l, r]) { out += rect(x - 16, 40, 32, 22, "#475569", INK, 1.2, 4); out += line(x, 62, cx, py, ACC, 1.3, "5 4"); }
  out += hdim(l, r, 30, `基線 B = ${_f(b)} mm`, INK, 11);
  out += circle(cx, py, 6, NG, "#fff", 1.5) + text(cx + 12, py, "目標點", 11, "start", NG, 700);
  out += vdim(r + 50, 62, py, `Z = ${_f(z)} mm`, INK, 11);
  const fPx = pixel ? f / (pixel / 1000) : 0, dz = fPx && b ? (z ** 2 * dd) / (fPx * b) : 0, d = z ? (fPx * b) / z : 0;
  out += text(W - 16, 240, `視差 ${_f(d)} px`, 12, "end", INK, 700);
  out += text(W - 16, 260, `ΔZ ≈ ${_f(dz)} mm（∝ Z²）`, 12, "end", ACC, 700);
  return svg(W, H + 10, out);
}

function figSl({ cols = 1024, method = "gray_ps" }) {
  const W = 540, H = 210, nGray = Math.ceil(Math.log2(Math.max(cols, 2))) + 2;
  const n = { gray: nGray, gray_ps: nGray + 4, mf: 12 }[method] ?? nGray, show = Math.min(n, 12);
  let b = text(16, 18, `投影條紋序列（共 ${n} 張）`, 13, "start", INK, 700);
  const tw = 36, th = 60, gap = 6, x0 = (W - show * (tw + gap)) / 2;
  for (let i = 0; i < show; i++) {
    const x = x0 + i * (tw + gap);
    b += rect(x, 50, tw, th, "#fff", INK, 1);
    if (method === "mf" || (method === "gray_ps" && i >= show - 4)) {
      for (let j = 0; j < 12; j++) {
        const v = 0.5 + 0.5 * Math.sin(j / 1.9 + (i * Math.PI) / 2);
        b += rect(x + (j * tw) / 12, 50, tw / 12 + 0.3, th, "#1e293b", "none", 0, 0, null, fl(Number(fixed(v, 2))));
      }
    } else if (i === 1) b += rect(x, 50, tw, th, "#1e293b", "none", 0);
    else if (i > 1) {
      const k = 2 ** (i - 1), sw = tw / k;
      for (let j = 0; j < k; j++) if (j % 2 === 1 && sw >= 0.6) b += rect(x + j * sw, 50, sw, th, "#1e293b", "none", 0);
    }
  }
  if (n > show) b += text(x0 + show * (tw + gap), 80, "…", 16, "start", INK, 700);
  b += text(W / 2, 135, "每個像素記錄一串亮／暗 → 解碼出投影欄位 → 三角量測得到高度", 12, "middle", INK);
  b += text(W / 2, 160, "格雷碼：粗到細的黑白條紋　相移：正弦條紋平移相位", 11, "middle", MUTED);
  b += text(W / 2, 185, "⚠ 取像期間工件必須靜止", 12, "middle", WARN, 700);
  return svg(W, H, b);
}

function figFovAngle({ hfov = 60, z = 1000, nx = 1280 }) {
  const W = 540, H = 250, a = rad(clamp(hfov, 5, 160)), w = 2 * z * Math.tan(a / 2), half = clamp(Math.tan(a / 2) * 170, 20, 230);
  const cx = 250, top = 50, bot = 220;
  let b = text(16, 18, "視角與距離決定視野", 13, "start", INK, 700);
  b += sensorBox(cx, top - 8, 40, 22);
  b += poly([[cx, top], [cx - half, bot], [cx + half, bot]], ACC_L, ACC, 1.2, 0.6);
  b += hdim(cx - half, cx + half, bot + 18, `W = ${_f(w)} mm`, ACC, 12, false);
  b += vdim(cx + half + 30 < 500 ? cx + half + 30 : 500, top, bot, `Z ${_f(z)}`, INK, 11);
  b += text(cx, top + 40, `${_f(hfov, 1)}°`, 12, "middle", INK, 700);
  if (nx) b += text(16, 240, `點距 ≈ ${_f(w / nx)} mm`, 12, "start", INK, 700);
  return svg(W, H + 10, b);
}

function figTof({ f_mod = 20, phase = 90 }) {
  const W = 540, H = 220, x0 = 90, x1 = 520, ph = rad(phase);
  let b = text(16, 18, "間接 ToF：量測反射光的相位差", 13, "start", INK, 700);
  for (const [yc, sh, col, lab] of [[70, 0, LIGHT, "發射光"], [150, ph, ACC, "反射光"]]) {
    const pts = [];
    for (let x = x0; x < x1; x += 4) pts.push([x, yc - 25 * Math.sin(((x - x0) / (x1 - x0)) * 4 * Math.PI - sh)]);
    b += poly(pts, "none", col, 2.2, undefined, false) + text(16, yc, lab, 12, "start", col, 700);
  }
  const shift = ((phase / 360) * (x1 - x0)) / 2;
  b += hdim(x0 + (x1 - x0) / 8, x0 + (x1 - x0) / 8 + shift, 108, `φ = ${_f(phase, 1)}°`, NG, 11);
  const amb = f_mod ? 299792458 / (2 * f_mod * 1e6) : 0, d = f_mod ? (299792458 * ph) / (4 * Math.PI * f_mod * 1e6) : 0;
  b += text(W / 2, 205, `距離 = ${_f(d)} m　｜　無混疊距離 = ${_f(amb)} m（f = ${_f(f_mod)} MHz）`, 12, "middle", INK, 700);
  return svg(W, H + 5, b);
}

function figPointcloud({ nx = 2048, ny = 1000, bpp = 12, fps = 4 }) {
  const W = 540, H = 220;
  let b = text(16, 18, "點雲：每點存 X、Y、Z", 13, "start", INK, 700);
  for (let i = 0; i < 14; i++) for (let j = 0; j < 22; j++)
    b += circle(60 + j * 10 + i * 6, 60 + i * 9 - 18 * Math.exp(-((j - 11) ** 2 + (i - 7) ** 2) / 18), 2.2, ACC, "none", 0, 0.75);
  const mb = (nx * ny * bpp) / 1e6;
  b += text(360, 80, `${intc(nx)} × ${intc(ny)} 點`, 13, "start", INK, 700);
  b += text(360, 105, `× ${bpp} B／點`, 12, "start", MUTED);
  b += text(360, 135, `= ${_f(mb)} MB／幀`, 14, "start", ACC, 700);
  b += text(360, 160, `× ${_f(fps)} fps = ${_f(mb * fps)} MB/s`, 12, "start", INK, 700);
  return svg(W, H, b);
}

function figZRep({ tol = 0.1, sigma = 1, ratio_ok = 10 }) {
  const W = 540, H = 150, pct = tol ? ((6 * sigma) / 1000 / tol) * 100 : 0, col = pct <= ratio_ok ? OK : pct <= 30 ? WARN : NG, x0 = 30, bw = 480;
  let b = text(x0, 22, "感測器 6σ 佔高度公差的比例", 13, "start", INK, 700);
  b += rect(x0, 45, bw, 26, FILL, INK, 1.2, 4) + text(x0 + bw / 2, 58, `公差 ${_f(tol)} mm`, 11, "middle", MUTED);
  b += rect(x0, 82, bw * clamp(pct / 100, 0.005, 1), 26, col, "none", 0, 4, null, 0.85);
  b += text(x0 + bw * clamp(pct / 100, 0.005, 1) + 8, 95, `${_f(pct)}%`, 13, "start", col, 700);
  b += text(x0, 130, "< 10% 佳　10~30% 有條件　> 30% 不足", 11, "start", MUTED);
  return svg(W, H, b);
}

// ===================================================================== AI
function hbar(rows, title, unit, W = 540) {
  const H = 50 + rows.length * 34, mx = Math.max(...rows.map((r) => r[1]), 1e-9), bw = W - 250;
  let b = text(16, 20, title, 13, "start", INK, 700);
  rows.forEach(([lab, v, col], i) => {
    const y = 40 + i * 34, vs = Number.isInteger(v) ? intc(v) : _f(v);
    b += text(130, y + 12, lab, 12, "end", INK, 600);
    b += rect(140, y, Math.max((bw * v) / mx, 2), 24, col, "none", 0, 4, null, 0.85);
    b += text(146 + (bw * v) / mx, y + 12, `${vs} ${unit}`, 12, "start", INK, 700);
  });
  return svg(W, H, b);
}

function figAiSamples({ per_cls = 200, n_cls = 4, rate_pct = 0.5, daily = 20000, ok_ratio = 3 }) {
  const ng = per_cls * n_cls, parts = rate_pct ? ng / (rate_pct / 100) : 0, days = daily ? parts / daily : 0;
  const col = days <= 14 ? OK : days <= 60 ? WARN : NG, W = 540;
  let b = text(16, 20, `要收集 ${intc(ng)} 張 NG，需檢查 ${_f(parts)} 件 ≈ ${_f(days)} 天`, 13, "start", col, 700);
  [["檢查工件", 1.0, OBJ], [`NG 工件（${_f(rate_pct)}%）`, 0.45, WARN], ["NG 訓練影像", 0.3, NG]].forEach(([lab, wv, c], i) => {
    const y = 45 + i * 46, w = 420 * wv;
    b += rect(W / 2 - w / 2, y, w, 34, c, "none", 0, 6, null, 0.8);
    b += text(W / 2, y + 17, lab, 12, "middle", i ? "#fff" : INK, 700);
  });
  b += text(W / 2, 200, `OK 影像建議 ${intc(ng * ok_ratio)} 張（${_f(ok_ratio)} : 1）`, 12, "middle", MUTED);
  return svg(W, 215, b);
}

function figAiSplit({ total = 1500, train = 70, val = 15, aug = 5 }) {
  if (total > 0 && train + val < 100) { train = (pyRound((total * train) / 100) * 100) / total; val = (pyRound((total * val) / 100) * 100) / total; }
  const W = 540, H = 150, test = Math.max(0, 100 - train - val), x0 = 30, bw = 480;
  let b = text(x0, 22, "資料集切分", 13, "start", INK, 700), x = x0;
  for (const [lab, p, col] of [["訓練", train, ACC], ["驗證", val, PURPLE], ["測試", test, OK]]) {
    const w = (bw * p) / 100;
    b += rect(x, 45, w, 40, col, "#fff", 2, 4, null, 0.85);
    if (w > 40) b += text(x + w / 2, 65, `${lab} ${_f(p)}%`, 12, "middle", "#fff", 700);
    x += w;
  }
  b += text(x0, 110, `訓練 ${intc(pyRound((total * train) / 100))} 張 × 增強 ${_f(aug)} 倍 → 等效 ${intc(pyRound(((total * train) / 100) * aug))} 張`, 12, "start", INK, 600);
  b += text(x0, 132, "測試集只在最後評估一次；同一工件不可同時出現在訓練與測試", 11, "start", MUTED);
  return svg(W, H, b);
}

function figAiLabel({ n = 2000, task_s = 15, objs = 1.5, review = 20, people = 2, hours_day = 6 }) {
  const hrs = (n * task_s * Math.max(objs, 1) * (1 + review / 100)) / 3600, W = 540, H = 190;
  let b = text(16, 20, "標註示意", 13, "start", INK, 700);
  [["分類", 3], ["框", 15], ["多邊形", 60]].forEach(([lab, s], i) => {
    const x = 40 + i * 120;
    b += rect(x, 40, 90, 70, FILL, INK, 1.2, 4) + circle(x + 45, 75, 12, OBJ, INK, 1);
    if (i === 0) b += text(x + 45, 52, "NG", 11, "middle", NG, 700);
    else if (i === 1) b += rect(x + 28, 58, 34, 34, "none", NG, 2);
    else b += poly([[x + 33, 70], [x + 45, 60], [x + 58, 68], [x + 55, 86], [x + 38, 88]], NG, NG, 1.5, 0.35);
    b += text(x + 45, 125, `${lab}｜約 ${s} 秒`, 11, "middle", s === task_s ? ACC : MUTED, s === task_s ? 700 : 400);
  });
  b += text(400, 60, `${intc(n)} 張`, 13, "start", INK, 700);
  b += text(400, 85, `= ${_f(hrs)} 人時`, 14, "start", ACC, 700);
  b += text(400, 110, `${int(people)} 人 → ${_f(hrs / Math.max(people * hours_day, 0.1))} 天`, 12, "start", INK, 600);
  return svg(W, H, b);
}

function figIou({ ax1 = 100, ay1 = 100, ax2 = 200, ay2 = 180, bx1 = 120, by1 = 110, bx2 = 215, by2 = 190, thr = 0.5 }) {
  const W = 540, H = 240, xs = [ax1, ax2, bx1, bx2], ys = [ay1, ay2, by1, by2], mnx = Math.min(...xs), mny = Math.min(...ys);
  const s = Math.min(260 / Math.max(Math.max(...xs) - mnx, 1), 170 / Math.max(Math.max(...ys) - mny, 1));
  const X = (v) => 50 + (v - mnx) * s, Y = (v) => 40 + (v - mny) * s;
  let b = rect(X(ax1), Y(ay1), (ax2 - ax1) * s, (ay2 - ay1) * s, ACC_L, ACC, 2, 0, null, 0.8);
  b += rect(X(bx1), Y(by1), (bx2 - bx1) * s, (by2 - by1) * s, "none", NG, 2, 0, "6 4");
  const ix1 = Math.max(ax1, bx1), iy1 = Math.max(ay1, by1), ix2 = Math.min(ax2, bx2), iy2 = Math.min(ay2, by2);
  const inter = Math.max(0, ix2 - ix1) * Math.max(0, iy2 - iy1);
  if (inter) b += rect(X(ix1), Y(iy1), (ix2 - ix1) * s, (iy2 - iy1) * s, PURPLE, "none", 0, 0, null, 0.45);
  const union = (ax2 - ax1) * (ay2 - ay1) + (bx2 - bx1) * (by2 - by1) - inter, iou = union > 0 ? inter / union : 0;
  b += text(X(ax1) + 4, Y(ay1) - 10, "A 標註", 11, "start", ACC, 700);
  b += text(X(bx2) - 4, Y(by2) + 14, "B 預測", 11, "end", NG, 700);
  const col = iou >= thr ? OK : NG;
  b += text(370, 90, "IoU = 交集 ÷ 聯集", 13, "start", INK, 700);
  b += text(370, 120, `= ${_f(iou, 3)}`, 22, "start", col, 800);
  b += text(370, 150, `門檻 ${_f(thr)} → ${iou >= thr ? "命中 TP" : "未命中"}`, 12, "start", col, 700);
  b += text(370, 175, "紫色＝交集", 11, "start", PURPLE);
  return svg(W, H, b);
}

function figValid({ target = 1, conf = 95 }) {
  const rows = [], ps = [5, 2, 1, 0.5, 0.1], okConf = conf > 0 && conf < 100;
  for (const p of ps) {
    const n = okConf ? Math.ceil(dv(ln(1 - conf / 100), ln(1 - p / 100))) : 0;
    rows.push([`漏檢 ≤ ${pyFormat(p, "g")}%`, n, Math.abs(p - target) < 1e-9 ? NG : OBJ]);
  }
  if (ps.every((p) => Math.abs(p - target) > 1e-9) && target > 0 && target < 100 && okConf)
    rows.push([`漏檢 ≤ ${pyFormat(target, "g")}%`, Math.ceil(dv(ln(1 - conf / 100), ln(1 - target / 100))), NG]);
  return hbar(rows, `${_f(conf, 1)}% 信心、零漏檢所需 NG 件數`, "件");
}

function figResize({ w = 5472, h = 3648, inp = 640, defect_px = 12, min_px = 8 }) {
  const W = 540, H = 230, s = Math.max(w, h) ? inp / Math.max(w, h) : 1, after = defect_px * s;
  let b = text(16, 18, "整張縮放 vs 切圖", 13, "start", INK, 700);
  const bw = 200, bh = clamp((200 * h) / Math.max(w, 1), 60, 140);
  b += rect(30, 50, bw, bh, FILL, INK, 1.5, 4) + circle(30 + bw * 0.6, 50 + bh * 0.4, 6, NG, "none", 0);
  b += text(30 + bw / 2, 50 + bh + 16, `原圖 ${int(w)}×${int(h)}｜瑕疵 ${_f(defect_px)} px`, 11);
  const sw = 70;
  b += line(245, 50 + bh / 2, 300, 50 + bh / 2, INK, 1.5, null, "end") + text(272, 40 + bh / 2, `×${_f(s, 3)}`, 10, "middle", MUTED);
  b += rect(310, 50 + bh / 2 - (sw * bh) / bw / 2, sw, (sw * bh) / bw, FILL, INK, 1.2, 3);
  b += circle(310 + sw * 0.6, 50 + bh / 2 - (sw * bh) / bw / 2 + ((sw * bh) / bw) * 0.4, Math.max(6 * s * 3, 0.8), NG, "none", 0);
  const col = after >= min_px ? OK : NG;
  b += text(345, 50 + bh / 2 + (sw * bh) / bw / 2 + 16, `縮到 ${inp}：瑕疵剩 ${_f(after)} px`, 11, "middle", col, 700);
  b += text(W - 16, 215, `模型需 ≥ ${_f(min_px)} px → ${after >= min_px ? "整張縮放即可" : "改用原解析度切圖"}`, 12, "end", col, 700);
  return svg(W, H, b);
}

function figTiles({ w = 5472, h = 3648, tile = 640, overlap = 64, ms = 8, batch_ms_gain = 30 }) {
  const W = 540, H = 250, step = Math.max(tile - overlap, 1);
  const nx = w <= tile ? 1 : Math.ceil((w - overlap) / step), ny = h <= tile ? 1 : Math.ceil((h - overlap) / step);
  const s = Math.min(380 / Math.max(w, 1), 190 / Math.max(h, 1)), x0 = 30, y0 = 40;
  let b = text(16, 18, `切成 ${nx} × ${ny} = ${nx * ny} 張`, 13, "start", INK, 700);
  b += rect(x0, y0, w * s, h * s, FILL, INK, 1.5);
  for (let i = 0; i < Math.min(nx, 30); i++) for (let j = 0; j < Math.min(ny, 30); j++) {
    const tx = Math.min(i * step, Math.max(w - tile, 0)), ty = Math.min(j * step, Math.max(h - tile, 0));
    b += rect(x0 + tx * s, y0 + ty * s, Math.min(tile, w) * s, Math.min(tile, h) * s, "none", ACC, 0.8, 0, null, 0.8);
  }
  b += rect(x0, y0, Math.min(tile, w) * s, Math.min(tile, h) * s, ACC_L, ACC, 1.8, 0, null, 0.7);
  b += text(x0 + w * s + 12, 70, `切圖 ${int(tile)} px`, 12, "start", ACC, 700);
  b += text(x0 + w * s + 12, 92, `重疊 ${int(overlap)} px`, 12, "start", INK);
  b += text(x0 + w * s + 12, 120, `≈ ${_f(nx * ny * ms * (1 - batch_ms_gain / 100))} ms`, 13, "start", INK, 700);
  b += text(x0 + w * s + 12, 140, `批次節省 ${pyFormat(batch_ms_gain, "g")}%`, 10, "start", MUTED);
  return svg(W, H, b);
}

function figThroughput({ ppm = 120, img_per_part = 4, t_img = 25, pre_ms = 10, n_cam_parallel = 1, util = 70 }) {
  const W = 540, H = 160, takt = ppm ? 60000 / ppm : 0, need = (img_per_part * (t_img + pre_ms)) / Math.max(n_cam_parallel, 1);
  const u = takt ? need / takt : 0, col = u <= util / 100 ? OK : u <= 1 ? WARN : NG, x0 = 30, bw = 480;
  let b = text(x0, 22, "每件處理時間 vs 節拍", 13, "start", INK, 700);
  b += rect(x0, 45, bw, 34, FILL, INK, 1.2, 6);
  const seg = (bw * clamp(u, 0, 1)) / Math.max(img_per_part, 1);
  for (let i = 0; i < int(Math.min(img_per_part, 40)); i++) b += rect(x0 + i * seg, 45, seg, 34, col, "#fff", 1, 3, null, 0.85);
  b += line(x0 + (bw * util) / 100, 40, x0 + (bw * util) / 100, 85, INK, 1, "4 3");
  b += text(x0 + (bw * util) / 100, 97, `${_f(util)}% 目標`, 10, "middle", MUTED);
  b += text(x0, 130, `${int(img_per_part)} 張 × ${_f(t_img + pre_ms)} ms = ${_f(need)} ms ／ 節拍 ${_f(takt)} ms ＝ ${pyFormat(u, ".0%")}`, 13, "start", col, 700);
  return svg(W, H, b);
}

function figCompute({ gflops = 28, tops = 100, eff = 30, params_m = 11, prec = 2 }) {
  const rows = [["FP32", params_m * 4, OBJ], ["FP16", params_m * 2, prec === 2 ? ACC : OBJ], ["INT8", params_m * 1, prec === 1 ? ACC : OBJ]];
  if (prec === 4) rows[0] = ["FP32", params_m * 4, ACC];
  const t = tops && eff ? (gflops / ((tops * 1000 * eff) / 100)) * 1000 : 0;
  return hbar(rows, `模型大小（估算推論 ≈ ${_f(t)} ms）`, "MB");
}

export default {
  tri_z_res: figTri, tri_z_range: figTriRange, profile_rate: figProfile, occlusion: figOcclusion, stereo_depth: figStereo,
  sl_patterns: figSl, fov_angle: figFovAngle, tof_range: figTof, pointcloud_size: figPointcloud, z_repeat_tol: figZRep,
  ai_samples: figAiSamples, ai_split: figAiSplit, ai_label_cost: figAiLabel, ai_metrics: FORMULA_FIGS.detection_metrics,
  iou: figIou, ai_validation_n: figValid, ai_resize: figResize, ai_tiles: figTiles, ai_throughput: figThroughput, ai_compute: figCompute,
};

// =====================================================================
// 案件評估圖（對應 Python eval_3d_setup / eval_3d_section / eval_ai_pipeline / eval_ai_data）
// =====================================================================
const PURPLE_L2 = "#ede9fe";
export function eval3dSetup(x) {
  const W = 460, H = 320, k = x.tech, n = x.n;
  let b = text(14, 18, `架設示意：${x.tech_name}`, 13, "start", INK, 700);
  const s = 380 / Math.max(x.size_x * 1.15, n * x.per), base = 250, ox = W / 2 - (x.size_x * s) / 2;
  b += rect(ox, base, x.size_x * s, 20, OBJ, INK, 1.5, 3);
  b += text(W / 2, base + 10, `工件寬 ${_f(x.size_x)} mm`, 11, "middle", INK, 600);
  const span = n * x.per, start = W / 2 - (span * s) / 2;
  for (let i = 0; i < Math.min(n, 8); i++) {
    const cx = start + (i + 0.5) * x.per * s, top = 60, half = (x.per * s) / 2;
    if (k === "laser") {
      b += laser(cx - 14, top - 10, "") + sensorBox(cx + 16, top + 6, 22, 16);
      b += line(cx - 14, top + 24, cx - half, base, NG, 1.2) + line(cx - 14, top + 24, cx + half, base, NG, 1.2);
      b += line(cx - half, base, cx + half, base, NG, 3);
    } else if (k === "sl") {
      b += rect(cx - 30, top - 6, 24, 18, PURPLE, INK, 1, 3) + sensorBox(cx + 18, top + 3, 22, 16);
      b += poly([[cx - 18, top + 12], [cx - half, base], [cx + half, base]], PURPLE_L2, PURPLE, 1, 0.6);
    } else {
      b += sensorBox(cx, top, 40, 18);
      b += poly([[cx, top + 9], [cx - half, base], [cx + half, base]], ACC_L, ACC, 1, 0.55);
    }
  }
  b += text(W / 2, 290, `${n} 台｜單台視野 ${_f(x.per)} mm｜點距 ${_f(x.spacing * 1000)} µm`, 12, "middle", ACC, 700);
  if (x.motion.startsWith("輸送") && x.speed) b += text(W / 2, 310, `移動 ${_f(x.speed)} mm/s（垂直紙面）`, 11, "middle", MUTED);
  return svg(W, H + 10, b);
}

export function eval3dSection(x) {
  const W = 460, H = 320;
  let b = text(14, 18, "高度範圍與精度", 13, "start", INK, 700);
  const cap = x.z_cap, need = x.z_range, s = 200 / Math.max(cap, need, 1e-6), y0 = 270;
  b += rect(80, y0 - cap * s, 90, cap * s, ACC_L, ACC, 1.5, 4);
  b += text(125, y0 + 16, "可量測範圍", 11, "middle", ACC, 700);
  b += text(125, y0 - cap * s - 10, `${_f(cap)} mm`, 12, "middle", ACC, 700);
  const col = cap >= need ? OK : NG;
  b += rect(200, y0 - need * s, 90, need * s, col === NG ? "#fee2e2" : "#dcfce7", col, 1.5, 4);
  b += text(245, y0 + 16, "需求高度", 11, "middle", col, 700);
  b += text(245, y0 - need * s - 10, `${_f(need)} mm`, 12, "middle", col, 700);
  b += text(320, 120, "估計 Z 重複性", 12, "start", INK, 600);
  b += text(320, 145, `${_f(x.z_est)} µm`, 18, "start", ACC, 800);
  if (x.occ) {
    b += text(320, 185, "段差遮蔽", 12, "start", INK, 600);
    b += text(320, 207, `約 ${_f(x.occ)} mm`, 14, "start", WARN, 700);
  }
  return svg(W, H, b);
}

export function evalAiPipeline(x) {
  const W = 460, H = 320;
  let b = text(14, 18, "推論流程與時間", 13, "start", INK, 700);
  const steps = [["原圖", `${x.img_w}×${x.img_h}`],
    [x.resize_ok ? "縮放" : "切圖", x.resize_ok ? `${x.model_in} px` : `${x.nx}×${x.ny} → ${x.tiles} 張`],
    [x.task_name, `${_f(x.t_tile)} ms／張`], ["判定", "OK / NG"]];
  steps.forEach(([n, d], i) => {
    const y = 45 + i * 62, col = [OBJ, ACC_L, PURPLE_L2, "#dcfce7"][i];
    b += rect(110, y, 240, 44, col, INK, 1.2, 8);
    b += text(230, y + 15, n, 13, "middle", INK, 700) + text(230, y + 32, d, 11, "middle", INK);
    if (i < 3) b += line(230, y + 44, 230, y + 60, INK, 1.5, null, "end");
  });
  const u = x.takt ? x.t_part / x.takt : 0, col = u <= 0.7 ? OK : u <= 1 ? WARN : NG;
  b += text(W / 2, 305, `每件 ${_f(x.t_part)} ms ／ 節拍 ${_f(x.takt)} ms（${pyFormat(u, ".0%")}）→ ${x.devices} 台`, 12, "middle", col, 700);
  return svg(W, H + 10, b);
}

export const evalAiData = (x) => hbar([["需要 NG", x.ng_need, NG], ["已有 NG", x.ng_have, OK], ["建議 OK", x.ok_need, ACC], ["驗收 NG", x.n_ng, WARN]],
  `資料規劃（標註約 ${_f(x.label_h)} 人時）`, "張", 460);
