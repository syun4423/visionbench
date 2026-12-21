// 影像辨識原理（對應 Python mvtk/vision_lab.py）。每個結果都從當次合成影像計算，不讀寫案件。
// 影像以 320×200 的陣列表示；疊加的框線與文字在畫到 canvas 時才描繪。
// 亂數直接取 Python 版 numpy 的輸出；模糊與旋轉照 Pillow 的演算法，量測數字和 Python 版相同。
import { pyFormat, pyRound } from "../core/py.js";
import RNG from "../data/lab_rng.js";

export const W = 320, H = 200, N = W * H;
const GOLD = "#ffca46", RED = "#ee5448", GREEN = "#31cfa1";
const XS = new Float64Array(N), YS = new Float64Array(N);
for (let i = 0; i < N; i++) { XS[i] = i % W; YS[i] = Math.floor(i / W); }
const comma = (x) => pyFormat(x, ",.0f");
const pct = (x) => pyFormat(x, ".1%");
const f = (x, d) => pyFormat(x, `.${d}f`);

// ── 影像容器：gray（0–255 數值陣列）或 rgb（N×3），draw 為之後疊加的描繪
const grayImg = (a, w = W, h = H) => ({ w, h, gray: clip8(a), ops: [] });
const rgbImg = (rgb, w = W, h = H) => ({ w, h, rgb, ops: [] });
function clip8(a) { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.trunc(Math.min(255, Math.max(0, a[i]))); return o; }
const binary = (m) => grayImg(Array.from(m, (v) => (v ? 255 : 0)));
function toRGB(im) {
  if (im.rgb) return { ...im, rgb: im.rgb.slice(), ops: [...im.ops] };
  const rgb = new Uint8ClampedArray(im.w * im.h * 3);
  for (let i = 0; i < im.gray.length; i++) rgb[i * 3] = rgb[i * 3 + 1] = rgb[i * 3 + 2] = im.gray[i];
  return { w: im.w, h: im.h, rgb, ops: [...im.ops] };
}
const line = (pts, color, width = 1) => (ctx) => {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
  const o = width % 2 ? 0.5 : 0; // 與 PIL 相同對齊整數像素，線條不會被柔化
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(Math.round(x) + o, Math.round(y) + o) : ctx.moveTo(Math.round(x) + o, Math.round(y) + o))); ctx.stroke();
};
const box = (x0, y0, x1, y1, color, width = 1) => (ctx) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0, y1 - y0); };
const label = (x, y, t, o = {}) => (ctx) => {
  ctx.fillStyle = o.fill || "#fff"; ctx.font = `${o.size || 11}px "Source Sans", sans-serif`;
  ctx.textAlign = o.anchor?.[0] === "m" ? "center" : "left";
  ctx.textBaseline = o.anchor?.[1] === "m" ? "middle" : "top";
  ctx.fillText(t, x, y);
};

/** 影像 → canvas（瀏覽器用） */
export function toCanvas(im) {
  const c = document.createElement("canvas");
  c.width = im.w; c.height = im.h;
  const ctx = c.getContext("2d"), data = ctx.createImageData(im.w, im.h);
  for (let i = 0; i < im.w * im.h; i++) {
    if (im.rgb) data.data.set([im.rgb[i * 3], im.rgb[i * 3 + 1], im.rgb[i * 3 + 2], 255], i * 4);
    else data.data.set([im.gray[i], im.gray[i], im.gray[i], 255], i * 4);
  }
  ctx.putImageData(data, 0, 0);
  for (const op of im.ops) op(ctx);
  return c;
}

// ── 固定種子亂數：直接使用 Python 版 numpy default_rng 的輸出（tools/export_lab_rng.py），結果逐點相同
let NORMAL19 = null;
function normal19() {
  if (!NORMAL19) {
    const bin = atob(RNG.normal19), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    NORMAL19 = new Float64Array(bytes.buffer);
  }
  return NORMAL19;
}
const intStream = (seed) => { const seq = RNG.ints[seed]; let k = 0; return () => seq[k++]; };

// ── 濾波
// Pillow ImageFilter.GaussianBlur：三次延伸盒狀模糊（BoxBlur.c），每次結果存回 8 位元
function blurRadius(radius, passes) {
  const F = Math.fround, sigma2 = F((radius * radius) / passes), L = F(Math.sqrt(12 * sigma2 + 1)), l = F(Math.floor((L - 1) / 2));
  let a = F((2 * l + 1) * (l * (l + 1) - 3 * sigma2));
  a = F(a / (6 * (sigma2 - (l + 1) * (l + 1))));
  return F(l + a);
}
function boxLine(out, inp, lastx, radius, edgeA, edgeB, ww, fw) {
  let acc = inp[0] * (radius + 1);
  for (let x = 0; x < edgeA - 1; x++) acc += inp[x];
  acc += inp[lastx] * (radius - edgeA + 1);
  const save = (x, l, r) => { out[x] = Math.floor((acc * ww + (inp[l] + inp[r]) * fw + 8388608) / 16777216) & 255; };
  if (edgeA <= edgeB) {
    for (let x = 0; x < edgeA; x++) { acc += inp[x + radius] - inp[0]; save(x, 0, x + radius + 1); }
    for (let x = edgeA; x < edgeB; x++) { acc += inp[x + radius] - inp[x - radius - 1]; save(x, x - radius - 1, x + radius + 1); }
    for (let x = edgeB; x <= lastx; x++) { acc += inp[lastx] - inp[x - radius - 1]; save(x, x - radius - 1, lastx); }
  } else {
    for (let x = 0; x < edgeB; x++) { acc += inp[x + radius] - inp[0]; save(x, 0, x + radius + 1); }
    for (let x = edgeB; x < edgeA; x++) { acc += inp[lastx] - inp[0]; save(x, 0, lastx); }
    for (let x = edgeA; x <= lastx; x++) { acc += inp[lastx] - inp[x - radius - 1]; save(x, x - radius - 1, lastx); }
  }
}
function boxRows(img, w, h, floatRadius, passes) {
  const radius = Math.trunc(floatRadius), ww = Math.trunc(Math.fround(16777216 / Math.fround(floatRadius * 2 + 1)));
  const fw = Math.floor((16777216 - (radius * 2 + 1) * ww) / 2), edgeA = Math.min(radius + 1, w), edgeB = Math.max(w - radius - 1, 0);
  const line = new Uint8Array(w);
  for (let p = 0; p < passes; p++) for (let y = 0; y < h; y++) {
    const row = img.subarray(y * w, y * w + w);
    boxLine(line, row, w - 1, radius, edgeA, edgeB, ww, fw);
    row.set(line);
  }
}
const transpose = (a, w, h) => { const o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[x * h + y] = a[y * w + x]; return o; };
function gaussian(a, sigma, w = W, h = H) {
  const img = clip8(a);
  if (!sigma) return img;
  const r = blurRadius(sigma, 3);
  if (r === 0) return img;
  boxRows(img, w, h, r, 3);
  const t = transpose(img, w, h);
  boxRows(t, h, w, r, 3);
  return transpose(t, h, w);
}
// Pillow UnsharpMask：差值 × percent / 100 以整數截去小數
const unsharp = (img, blurred, percent) => Uint8Array.from(img, (v, i) => Math.min(255, Math.max(0, v + Math.trunc(((v - blurred[i]) * percent) / 100))));
function median(a, size) {
  const r = (size - 1) >> 1, out = new Float64Array(N), win = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    win.length = 0;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) win.push(a[Math.min(H - 1, Math.max(0, y + j)) * W + Math.min(W - 1, Math.max(0, x + i))]);
    win.sort((p, q) => p - q);
    out[y * W + x] = win[win.length >> 1];
  }
  return out;
}

// ── 點陣繪圖（與 PIL 相同，不做反鋸齒）
// Pillow Image.rotate（NEAREST）：角度先取 mod 360，矩陣 round 到 15 位，再以 16.16 定點逐點累加（Geometry.c affine_fixed）
function rotate(a, angle, fill, dx = 0) {
  angle = ((angle % 360) + 360) % 360;
  if (!dx && angle === 0) return Float64Array.from(a);
  if (!dx && angle === 180) return Float64Array.from(a).reverse();
  const r = -(angle * Math.PI) / 180, c = pyRound(Math.cos(r), 15), s = pyRound(Math.sin(r), 15), cx = W / 2, cy = H / 2;
  const m = [c, s, 0, pyRound(-Math.sin(r), 15), c, 0];
  m[2] = m[0] * (-cx - dx) + m[1] * (-cy) + cx;
  m[5] = m[3] * (-cx - dx) + m[4] * (-cy) + cy;
  const FIX = (v) => Math.floor(v * 65536 + 0.5);
  const a0 = FIX(m[0]), a1 = FIX(m[1]), a3 = FIX(m[3]), a4 = FIX(m[4]);
  let a2 = FIX(m[2] + m[0] * 0.5 + m[1] * 0.5), a5 = FIX(m[5] + m[3] * 0.5 + m[4] * 0.5);
  const out = new Float64Array(N).fill(fill);
  for (let y = 0; y < H; y++) {
    let xx = a2, yy = a5;
    for (let x = 0; x < W; x++) {
      const xin = xx >> 16;
      if (xin >= 0 && xin < W) { const yin = yy >> 16; if (yin >= 0 && yin < H) out[y * W + x] = a[yin * W + xin]; }
      xx += a0; yy += a3;
    }
    a2 += a1; a5 += a4;
  }
  return out;
}
function fillWhere(a, test, v) { for (let i = 0; i < N; i++) if (test(XS[i], YS[i])) a[i] = v; }
// Pillow ImageDraw.ellipse（Draw.c ellipseNew）：以半像素為單位的 Bresenham 四分之一橢圓，逐列填滿
function* quarter(a, b) {
  if (a < 0 || b < 0) return;
  let cx = a, cy = b % 2;
  const ex = a % 2, ey = b, a2 = a * a, b2 = b * b, a2b2 = a2 * b2, dl = (x, y) => Math.abs(a2 * y * y + b2 * x * x - a2b2);
  for (;;) {
    yield [cx, cy];
    if (cx === ex && cy === ey) return;
    let nx = cx, ny = cy + 2, nd = dl(nx, ny);
    if (nx > 1) {
      let d = dl(cx - 2, cy + 2);
      if (nd > d) { nx = cx - 2; ny = cy + 2; nd = d; }
      d = dl(cx - 2, cy);
      if (nd > d) { nx = cx - 2; ny = cy; }
    }
    cx = nx; cy = ny;
  }
}
function ellipseSpans(a, b) {
  const out = [], leftmost = a % 2, o = quarter(a, b), i = quarter(a - 2 * (a + b - 1), b - 2 * (a + b - 1));
  let first = o.next();
  if (first.done || a + b < 1) return out;
  let [pr, py] = first.value, pl = leftmost, fin = false;
  while (!fin) {
    const y = py, r = pr;
    let l = pl, step;
    while (!(step = o.next()).done && step.value[1] <= y);
    if (step.done) fin = true; else [pr, py] = step.value;
    let inner = null;
    while (!(step = i.next()).done) { if (step.value[1] > y) { inner = step.value[0]; break; } l = step.value[0]; }
    pl = inner === null ? leftmost : inner;
    if ((l > 0 || l < r) && y > 0) out.push([l === 0 ? 2 : l, y, r]);
    if (y > 0) out.push([-r, y, -l]);
    if (l > 0 || l < r) out.push([l === 0 ? 2 : l, -y, r]);
    out.push([-r, -y, -l]);
  }
  return out;
}
const inEllipse = (x0, y0, x1, y1) => {
  const a = x1 - x0, b = y1 - y0, rows = new Map();
  for (const [X0, Y, X1] of ellipseSpans(a, b)) {
    const y = y0 + Math.trunc((Y + b) / 2), lo = x0 + Math.trunc((X0 + a) / 2), hi = x0 + Math.trunc((X1 + a) / 2);
    rows.set(y, [...(rows.get(y) || []), [lo, hi]]);
  }
  return (x, y) => (rows.get(y) || []).some(([lo, hi]) => x >= lo && x <= hi);
};
const inRect = (x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
function inRounded(x0, y0, x1, y1, r) {
  return (x, y) => {
    if (!inRect(x0, y0, x1, y1)(x, y)) return false;
    const cx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : x, cy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : y;
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  };
}

// ── 圖表
function chart(values, marker = null) {
  const len = values.length, peak = Math.max(1, ...values), ops = [];
  ops.push((ctx) => { ctx.fillStyle = "#192c3a"; ctx.fillRect(0, 0, W, H); });
  for (let y = 30; y < 170; y += 35) ops.push(line([[16, y], [303, y]], "#405767"));
  values.forEach((v, i) => { const x = 16 + (i * 287) / (len - 1); ops.push(line([[x, 165], [x, 165 - (142 * v) / peak]], GREEN)); });
  for (const i of [0, Math.floor(len / 2), len - 1]) ops.push(label(16 + (i * 287) / (len - 1), 177, String(i), { anchor: "mt" }));
  if (marker != null) { const x = 16 + (marker * 287) / (len - 1); ops.push(line([[x, 11], [x, 168]], GOLD, 2)); }
  return { w: W, h: H, rgb: new Uint8ClampedArray(N * 3), ops };
}

function panel() {
  const a = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const x = XS[i], y = YS[i];
    a[i] = Math.abs(x - 160) < 132 && Math.abs(y - 100) < 77 ? 132 + Math.floor(x / 6) : 32;
    if (x > 70 && x < 248 && Math.abs(y - 40 - x * 0.32) < 2) a[i] = 72;
  }
  return a;
}
const bincount = (a) => { const h = new Array(256).fill(0); for (const v of a) h[v]++; return h; };

export function histogram(offset, contrast, clip) {
  const base = panel(), a = clip8(base.map((v) => ((v - 128) * contrast) / 100 + 128 + offset)), hist = bincount(a);
  let out = toRGB(grayImg(a));
  if (clip) for (let i = 0; i < N; i++) { if (a[i] === 0) out.rgb.set([56, 146, 255], i * 3); else if (a[i] === 255) out.rgb.set([255, 76, 62], i * 3); }
  let lo = 255, hi = 0; for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return [[grayImg(base), out, chart(hist)], `灰階 ${lo}～${hi}　全黑 ${comma(hist[0])} 點，全白 ${comma(hist[255])} 點。兩端合計 ${pct((hist[0] + hist[255]) / N)}。`];
}

export function filtering(noise, radius, mode) {
  const clean = panel(), Z = normal19(), noisy = clip8(clean.map((v, i) => v + noise * Z[i]));
  const smooth = clip8(gaussian(noisy, radius));
  const out = mode === "高斯平滑" ? smooth : mode === "中值濾波" ? clip8(median(noisy, 2 * radius + 1))
    : unsharp(noisy, smooth, 160);
  const error = (im) => { let s = 0; for (let i = 0; i < N; i++) s += Math.abs(im[i] - clean[i]); return s / N; };
  let sum = 0, sq = 0, n = 0;
  for (let y = 40; y < 65; y++) for (let x = 145; x < 170; x++) { const v = out[y * W + x]; sum += v; sq += v * v; n++; }
  const std = Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2));
  return [[grayImg(noisy), grayImg(smooth), grayImg(out)], `${mode}　相對乾淨原圖的平均絕對灰階誤差 ${f(error(noisy), 2)} → ${f(error(out), 2)}。平坦區灰階標準差 ${f(std, 2)}。`];
}

export function otsu(a) {
  const hist = bincount(a), count = [], total = [];
  let c = 0, t = 0;
  for (let i = 0; i < 256; i++) { c += hist[i]; t += hist[i] * i; count.push(c); total.push(t); }
  let best = -1, arg = -1, any = false;
  for (let i = 0; i < 256; i++) {
    const valid = count[i] > 0 && count[i] < a.length;
    const score = valid ? (total[255] * count[i] - total[i] * a.length) ** 2 / (count[i] * (a.length - count[i])) : 0;
    any ||= valid;
    if (score > best) { best = score; arg = i; }
  }
  return any ? arg + 1 : Math.min(...a);
}

export function threshold(light, fixed, gradient) {
  const mark = Array.from(XS, (x, i) => Math.abs(x - 160) < 49 && Math.abs(YS[i] - 100) < 24);
  const a = clip8(Array.from(XS, (x, i) => (mark[i] ? 82 : 158) + light + (gradient ? (x - 160) * 0.55 : 0) + Math.floor(YS[i] / 24)));
  const auto = otsu(a);
  const stats = (t) => { let miss = 0, wrong = 0; for (let i = 0; i < N; i++) { if (mark[i] && a[i] >= t) miss++; if (!mark[i] && a[i] < t) wrong++; } return `漏掉 ${comma(miss)} 點，誤選 ${comma(wrong)} 點`; };
  return [[grayImg(a), binary(Array.from(a, (v) => v < fixed)), binary(Array.from(a, (v) => v < auto))], `固定 ${fixed}　${stats(fixed)}。Otsu ${auto}　${stats(auto)}。`];
}

export function registration(dx, angle, follow) {
  const obj = new Float64Array(N).fill(30);
  fillWhere(obj, inRounded(74, 58, 246, 142, 9), 166);
  for (const x of [100, 220]) fillWhere(obj, inEllipse(x - 7, 93, x + 7, 107), 235);
  fillWhere(obj, inRect(178, 86, 189, 94), 55);
  const a = rotate(obj, angle, 30, dx), im = grayImg(a);
  const hx = [], hy = [];
  for (let i = 0; i < N; i++) if (a[i] > 210) { hx.push(XS[i]); hy.push(YS[i]); }
  const mx = hx.reduce((s, v) => s + v, 0) / hx.length;
  const points = [(v) => v < mx, (v) => v > mx].map((sel) => {
    let sx = 0, sy = 0, n = 0; hx.forEach((v, i) => { if (sel(v)) { sx += v; sy += hy[i]; n++; } }); return [sx / n, sy / n];
  });
  const center = [(points[0][0] + points[1][0]) / 2, (points[0][1] + points[1][1]) / 2];
  const theta = Math.atan2(points[1][1] - points[0][1], points[1][0] - points[0][0]);
  const inspect = (cx, cy, t) => {
    let n = 0;
    for (let i = 0; i < N; i++) {
      const u = (XS[i] - cx) * Math.cos(t) + (YS[i] - cy) * Math.sin(t), v = (YS[i] - cy) * Math.cos(t) - (XS[i] - cx) * Math.sin(t);
      if (Math.abs(u - 24) <= 14 && Math.abs(v + 10) <= 11 && a[i] === 55) n++;
    }
    const overlay = toRGB(im);
    const corners = [[10, -21], [38, -21], [38, 1], [10, 1]].map(([i, j]) => [cx + i * Math.cos(t) - j * Math.sin(t), cy + i * Math.sin(t) + j * Math.cos(t)]);
    overlay.ops.push(line([...corners, corners[0]], GOLD, 2), line(points, GREEN, 2));
    return [overlay, n];
  };
  const [fixedImg, n] = inspect(160, 100, 0), [tracked, k] = inspect(center[0], center[1], theta);
  const selected = follow ? k : n, deg = -(theta * 180) / Math.PI;
  return [[im, fixedImg, tracked], `量得中心 x = ${f(center[0], 1)} px，逆時針角度 ${f(deg || 0, 1)}°。固定框 ${n} 點，補正框 ${k} 點。採用${follow ? "補正" : "固定"}框，${selected >= 60 ? "NG，找到瑕疵" : "OK，漏檢"}（60 點起判 NG）。`];
}

function components(mask, minimum) {
  const seen = new Uint8Array(N), im = toRGB(binary(mask)), sizes = [];
  for (let s = 0; s < N; s++) {
    if (!mask[s] || seen[s]) continue;
    const queue = [s]; seen[s] = 1;
    let x0 = W, y0 = H, x1 = 0, y1 = 0, n = 0;
    for (let q = 0; q < queue.length; q++) {
      const p = queue[q], x = p % W, y = (p / W) | 0;
      n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const [b, c] of [[y - 1, x], [y + 1, x], [y, x - 1], [y, x + 1]]) {
        const j = b * W + c;
        if (b >= 0 && b < H && c >= 0 && c < W && mask[j] && !seen[j]) { seen[j] = 1; queue.push(j); }
      }
    }
    if (n >= minimum) {
      sizes.push(n);
      im.ops.push(box(x0 - 2, y0 - 2, x1 + 2, y1 + 2, GOLD, 2), label(x0, y0 - 16, String(n), { fill: GREEN }));
    }
  }
  return [im, sizes];
}

export function blobs(gap, minimum, limit) {
  const mask = new Uint8Array(N);
  for (const [cx, cy, r] of [[100, 98, 17], [134 + gap, 98, 16], [245, 66, 9], [210, 156, 4], [44, 45, 2]])
    for (let i = 0; i < N; i++) if ((XS[i] - cx) ** 2 + (YS[i] - cy) ** 2 <= r * r) mask[i] = 1;
  const [result, sizes] = components(mask, minimum), largest = sizes.length ? Math.max(...sizes) : 0, total = sizes.reduce((s, v) => s + v, 0);
  return [[grayImg(Array.from(mask, (m) => (m ? 38 : 192))), binary(mask), result],
    `保留 ${sizes.length} 塊，共 ${comma(total)} 點，最大一塊 ${comma(largest)} 點。單塊達 ${comma(limit)} 點判 NG，目前${largest >= limit ? " NG" : " OK"}。`];
}

export function edges(width, blur, gate) {
  const x0 = 160 - Math.floor(width / 2);
  const base = Array.from(XS, (x, i) => (x >= x0 && x < x0 + width && Math.abs(YS[i] - 100) < 70 ? 198 : 42));
  const im = grayImg(clip8(gaussian(base, blur)));
  const profile = Array.from(im.gray.slice(100 * W, 101 * W)), grad = profile.slice(1).map((v, i) => Math.abs(v - profile[i]));
  const argmax = (arr, off = 0) => arr.reduce((b, v, i) => (v > arr[b] ? i : b), 0) + off;
  const left = argmax(grad.slice(0, 160)), right = argmax(grad.slice(160), 160);
  const out = toRGB(im);
  out.ops.push(line([[0, 100], [319, 100]], GREEN, 2));
  let msg;
  if (Math.min(grad[left], grad[right]) >= gate) {
    for (const pos of [left, right]) out.ops.push(line([[pos, 18], [pos, 182]], GOLD, 2));
    msg = `兩邊緣在 ${left + 0.5} 與 ${right + 0.5} px，量得寬度 ${right - left} px。`;
  } else msg = "邊緣強度不足，無法量測。降低門檻或改善對焦。";
  return [[im, chart(profile), out], `最大相鄰灰階差 ${f(Math.max(...grad), 0)}。${msg}`];
}

export function matching(angle, cutoff, search) {
  const ref = new Float64Array(N).fill(29);
  fillWhere(ref, (x, y) => (x >= 105 && x <= 145 && y >= 46 && y <= 154) || (x >= 145 && x <= 216 && y >= 114 && y <= 154), 220);
  fillWhere(ref, inEllipse(113, 55, 135, 77), 29);
  const target = rotate(ref, angle, 29), a = target.map((v) => v > 100);
  let best = null;
  for (let t = search ? -90 : 0; t <= (search ? 90 : 0); t += 5) {
    const b = rotate(ref, t, 29).map((v) => v > 100);
    let inter = 0, uni = 0; for (let i = 0; i < N; i++) { if (a[i] && b[i]) inter++; if (a[i] || b[i]) uni++; }
    const score = inter / uni;
    if (!best || score > best[0]) best = [score, t, b];
  }
  const [score, t, b] = best, overlay = new Uint8ClampedArray(N * 3);
  for (let i = 0; i < N; i++) { if (a[i] && b[i]) overlay.set([44, 183, 148], i * 3); else if (a[i] !== b[i]) overlay.set([243, 128, 67], i * 3); }
  return [[grayImg(ref), grayImg(target), rgbImg(overlay)], `最佳角度 ${t}°，重疊分數 ${pct(score)}，門檻 ${cutoff}%。${score * 100 >= cutoff ? "匹配成功" : "未達門檻"}。`];
}

export function calibration(length, measured, elevation) {
  const ruler = (n) => {
    const x = Math.floor((320 - n) / 2);
    return { w: W, h: H, rgb: new Uint8ClampedArray(N * 3), ops: [(ctx) => { ctx.fillStyle = "#20303c"; ctx.fillRect(0, 0, W, H); ctx.fillStyle = "#bacdd3"; ctx.fillRect(x, 65, n, 72); },
      line([[x, 47], [x + n, 47]], GOLD, 2), line([[x, 40], [x, 152]], GOLD, 2), line([[x + n, 40], [x + n, 152]], GOLD, 2), label(160, 20, `${n} px`, { anchor: "mt" })] };
  };
  const scale = length / 200, actual = (length * measured) / 200, projected = pyRound((measured * 300) / (300 - elevation)), estimate = projected * scale;
  return [[ruler(200), ruler(measured), ruler(projected)], `比例 ${f(scale, 4)} mm/px。已知工件寬 ${f(actual, 2)} mm，套用原比例量得 ${f(estimate, 2)} mm，偏差 ${pyFormat(estimate - actual, "+.2f")} mm。`];
}

/** PIL 的 RGB → HSV（0–255） */
function hsv(r, g, b) {
  const maxc = Math.max(r, g, b), minc = Math.min(r, g, b);
  if (maxc === minc) return [0, 0, maxc];
  const cr = maxc - minc, s = cr / maxc, rc = (maxc - r) / cr, gc = (maxc - g) / cr, bc = (maxc - b) / cr;
  let h = r === maxc ? bc - gc : g === maxc ? 2 + rc - bc : 4 + gc - rc;
  h = (h / 6 + 1) % 1;
  return [Math.min(255, Math.trunc(h * 255)), Math.min(255, Math.trunc(s * 255)), maxc];
}

export function colors(light, tolerance, method) {
  const rgb = new Uint8ClampedArray(N * 3), mRgb = new Uint8Array(N), mHsv = new Uint8Array(N), target = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    let c = [80, 80, 80];
    for (const [cx, col] of [[65, [220, 40, 35]], [160, [216, 112, 38]], [255, [50, 165, 95]]]) if ((XS[i] - cx) ** 2 + (YS[i] - 100) ** 2 < 38 ** 2) c = col;
    const [r, g, b] = c.map((v) => Math.trunc(Math.min(255, Math.max(0, (v * light) / 100))));
    rgb.set([r, g, b], i * 3);
    const [hh, ss, vv] = hsv(r, g, b), d = Math.abs((hh * 360) / 255);
    mHsv[i] = Math.min(d, 360 - d) <= tolerance && ss >= 90 && vv >= 40 ? 1 : 0;
    mRgb[i] = r > 175 && g < 95 && b < 95 ? 1 : 0;
    target[i] = (XS[i] - 65) ** 2 + (YS[i] - 100) ** 2 < 38 ** 2 ? 1 : 0;
  }
  const mask = method === "RGB" ? mRgb : mHsv;
  let hit = 0, tot = 0, wrong = 0;
  for (let i = 0; i < N; i++) { if (target[i]) { tot++; if (mask[i]) hit++; } else if (mask[i]) wrong++; }
  return [[rgbImg(rgb), binary(mRgb), binary(mHsv)], `${method}　紅色零件選中 ${pct(hit / tot)}，誤選其他區域 ${comma(wrong)} 點。`];
}

export function lighting(power, direction, method) {
  const outs = [[], [], []].map(() => new Float64Array(N)), plate = new Uint8Array(N), mark = new Uint8Array(N);
  const lowMark = 44 + 178 * Math.abs(Math.sin((direction * Math.PI) / 180));
  for (let i = 0; i < N; i++) {
    const x = XS[i], y = YS[i];
    plate[i] = Math.abs(x - 160) < 118 && Math.abs(y - 100) < 68 ? 1 : 0;
    mark[i] = Math.abs(y - 52 - x * 0.29) < 2 && Math.abs(x - 160) < 79 ? 1 : 0;
    const glare = Math.exp(-((x - 100) ** 2 + (y - 85) ** 2) / 1700);
    outs[0][i] = plate[i] ? (mark[i] ? 75 : 168) + 130 * glare : 24;
    outs[1][i] = plate[i] ? (mark[i] ? lowMark : 44) : 12;
    outs[2][i] = plate[i] ? 19 : 238;
  }
  const images = outs.map((a) => grayImg(a.map((v) => (v * power) / 100)));
  const sel = images[["同軸光", "低角度光", "背光"].indexOf(method)].gray;
  const mean = (test) => { let s = 0, n = 0; for (let i = 0; i < N; i++) if (test(i)) { s += sel[i]; n++; } return s / n; };
  const surf = mean((i) => plate[i] && !mark[i]);
  const gap = mean((i) => mark[i]) - surf, edge = surf - mean((i) => !plate[i]);
  return [images, `${method}　刮傷減表面 ${pyFormat(gap, "+.1f")} 灰階，表面減背景 ${pyFormat(edge, "+.1f")} 灰階。全白像素 ${pct(sel.filter((v) => v === 255).length / N)}。`];
}

// Code 39 數字子集。由左至右，1 表寬，0 表窄，條和空交替。
export const CODE39 = Object.fromEntries([..."0123456789*"].map((k, i) => [k, [52, 289, 97, 352, 49, 304, 112, 37, 292, 100, 148][i]]));
export function decode39(row) {
  const runs = [];
  for (const bit of row) { if (runs.length && runs[runs.length - 1][0] === bit) runs[runs.length - 1][1]++; else runs.push([bit, 1]); }
  if (runs.length < 3 || runs[0][0] || runs[runs.length - 1][0]) return null;
  const widths = runs.slice(1, -1).map(([, n]) => n);
  if (widths.length % 10 !== 9 || Math.min(runs[0][1], runs[runs.length - 1][1]) < 20) return null;
  const reverse = Object.fromEntries(Object.entries(CODE39).map(([k, v]) => [v, k]));
  let result = "";
  for (let i = 0; i < widths.length; i += 10) {
    if (i && widths[i - 1] !== 2) return null;
    const bars = widths.slice(i, i + 9);
    if (bars.some((w) => w !== 2 && w !== 6)) return null;
    result += reverse[bars.reduce((s, w, j) => s + ((w === 6 ? 1 : 0) << (8 - j)), 0)] ?? "?";
  }
  if (result.length < 3 || result[0] !== "*" || result[result.length - 1] !== "*" || !/^\d+$/.test(result.slice(1, -1))) return null;
  return result.slice(1, -1);
}

// OCR 數字樣板：Python 版以 Pillow 內建字型 36 px 畫出（tools/export_lab_rng.py 匯出），字形與判讀分數完全相同
let GLYPHS = null;
function glyph(d) {
  GLYPHS ||= Object.fromEntries(Object.entries(RNG.glyphs).map(([k, rows]) => [k, Uint8Array.from(rows.join(""), (c) => +c)]));
  return GLYPHS[d];
}

export function codes(lot, damage, target) {
  const templates = [..."0123456789"].map(glyph), a = new Float64Array(N).fill(255);
  [...lot].forEach((d, i) => { const g = glyph(d); for (let y = 0; y < 48; y++) for (let x = 0; x < 36; x++) a[(12 + y) * W + 88 + i * 36 + x] = g[y * 36 + x] ? 0 : 255; });
  let x = 64;
  for (const ch of "*" + lot + "*") {
    [...CODE39[ch].toString(2).padStart(9, "0")].forEach((v, j) => {
      const width = v === "1" ? 6 : 2;
      if (j % 2 === 0) for (let y = 84; y < 169; y++) for (let k = x; k < x + width; k++) a[y * W + k] = 0;
      x += width;
    });
    x += 2;
  }
  const original = grayImg(a);
  if (target === "文字" || target === "兩者") for (let y = 12; y < 60; y++) for (let k = 88; k < 88 + damage; k++) a[y * W + k] = 255;
  if (target === "條碼" || target === "兩者") for (let y = 84; y < 169; y++) for (let k = 96; k < 96 + damage; k++) a[y * W + k] = 255;
  const mask = a.map((v) => (v < 128 ? 1 : 0));
  let text = "";
  for (let i = 0; i < 4; i++) {
    const scores = templates.map((t) => { let inter = 0, uni = 0; for (let y = 0; y < 48; y++) for (let k = 0; k < 36; k++) { const s = mask[(12 + y) * W + 88 + i * 36 + k], v = t[y * 36 + k]; if (s && v) inter++; if (s || v) uni++; } return uni ? inter / uni : 0; });
    const top = Math.max(...scores);
    text += top >= 0.85 ? String(scores.indexOf(top)) : "?";
  }
  const code = decode39(Array.from(mask.slice(125 * W, 126 * W), Boolean));
  const overlay = toRGB(grayImg(a));
  for (let i = 0; i < 4; i++) overlay.ops.push(box(88 + i * 36, 12, 123 + i * 36, 59, text[i] === lot[i] ? GREEN : RED, 2));
  overlay.ops.push(line([[24, 125], [296, 125]], code === lot ? GREEN : RED, 2), label(160, 183, `OCR ${text}    Code 39 ${code || "----"}`, { anchor: "mm", fill: "#000" }));
  return [[original, grayImg(a), overlay], `預期批號 ${lot}　OCR ${text}　Code 39 ${code || "無法解碼"}。${lot === text && text === code ? "兩者皆相符" : "讀取異常，需複判"}。`];
}

function dataset(seed, pairs, both) {
  const next = intStream(seed), images = [], features = [], labels = [];
  for (let j = 0; j < pairs; j++) for (const defect of [false, true]) {
    const ox = next(), oy = next(), mask = new Uint8Array(64 * 64);
    const length = defect ? next() : 0, thick = defect ? next() : 0, rad = defect ? 0 : next();
    let x0 = 64, x1 = 0, y0 = 64, y1 = 0, n = 0;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      let u = x - 32 - ox, v = y - 32 - oy;
      if (defect && both && j % 2) [u, v] = [v, u];
      const on = defect ? Math.abs(u) <= length && Math.abs(v) <= thick : u * u + v * v <= rad * rad;
      if (on) { mask[y * 64 + x] = 1; n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    }
    images.push(mask); features.push([n / 320, (x1 - x0 + 1) / 48, (y1 - y0 + 1) / 48]); labels.push(defect);
  }
  return [images, features, labels];
}

export function classify(limit, coverage, sample) {
  const [examples, train, labels] = dataset(39, 24, coverage), [images, features, truth] = dataset(140, 20, true);
  const area = images.map((m) => m.reduce((s, v) => s + v, 0));
  const nearest = features.map((ft) => train.map((t, j) => [t.reduce((s, v, k) => s + (ft[k] - v) ** 2, 0), j]).sort((p, q) => p[0] - q[0] || p[1] - q[1]).slice(0, 3).map(([, j]) => j));
  const model = nearest.map((ids) => ids.filter((j) => labels[j]).length >= 2), rule = area.map((v) => v >= limit), i = sample - 1;
  const scaled = (m, size, fill = (v) => (v ? 42 : 209)) => (ctx, ox, oy) => {
    const s = size / 64;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const v = fill(m[y * 64 + x]); if (v == null) continue; ctx.fillStyle = typeof v === "string" ? v : `rgb(${v},${v},${v})`; ctx.fillRect(ox + x * s, oy + y * s, s, s); }
  };
  const card = (tag, flag, extra = []) => ({ w: W, h: H, rgb: new Uint8ClampedArray(N * 3), ops: [(ctx) => { ctx.fillStyle = "#1c3040"; ctx.fillRect(0, 0, W, H); scaled(images[i], 160)(ctx, 80, 8); },
    ...extra, label(160, 184, tag + (flag ? " NG" : " OK"), { anchor: "mm", size: 15, fill: flag ? "#ff9b87" : "#6df9be" })] });
  const mark = 150 - Math.trunc((limit * 130) / 400);
  const areaCard = card("Area", rule[i], [(ctx) => scaled(images[i], 160, (v) => (v ? GOLD : null))(ctx, 80, 8), box(259, 20, 271, 150, "#fff"),
    (ctx) => { ctx.fillStyle = GOLD; const top = 150 - Math.trunc((area[i] * 130) / 400); ctx.fillRect(260, top, 11, 150 - top); },
    line([[252, mark], [278, mark]], RED, 3), label(265, 163, String(limit), { anchor: "mm" })]);
  const modelCard = card("3-NN", model[i], nearest[i].flatMap((idx, pos) => { const y = 10 + 55 * pos; return [(ctx) => scaled(examples[idx], 46)(ctx, 256, y), box(255, y - 1, 302, y + 46, labels[idx] ? RED : GREEN, 2)]; }));
  const summary = (pred) => `漏檢 ${truth.filter((t, k) => t && !pred[k]).length}/20，誤殺 ${truth.filter((t, k) => !t && pred[k]).length}/20`;
  return [[card("Label", truth[i]), areaCard, modelCard],
    `第 ${sample} 件面積 ${area[i]} 點，最近 3 個訓練樣本有 ${nearest[i].filter((j) => labels[j]).length} 個 NG。全批 40 件　面積規則 ${summary(rule)}；近鄰分類 ${summary(model)}。`];
}
