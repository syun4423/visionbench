// 實務速算：只用數字把一個 2D 面掃案件從需求算到節拍（對應 Python mvtk/quick.py）
import { ValueError, div, fixed, pyRound } from "../core/py.js";
import { cmp } from "../core/tuple.js";
import { EDGE, SHORT, circleFit } from "../selection/circle.js";

export const OK = "ok", WARN = "warn", NG = "ng";
export const SENSORS = [
  ["0.3 MP · 640×480 · 7.4 µm", 640, 480, 7.4], ["1.6 MP · 1440×1080 · 3.45 µm", 1440, 1080, 3.45],
  ["2.3 MP · 1920×1200 · 5.86 µm", 1920, 1200, 5.86], ["3.2 MP · 2048×1536 · 3.45 µm", 2048, 1536, 3.45],
  ["5 MP · 2448×2048 · 3.45 µm", 2448, 2048, 3.45], ["8.9 MP · 4096×2160 · 3.45 µm", 4096, 2160, 3.45],
  ["12 MP · 4096×3000 · 3.45 µm", 4096, 3000, 3.45], ["20 MP · 5472×3648 · 2.4 µm", 5472, 3648, 2.4],
  ["24.5 MP · 5328×4608 · 2.74 µm", 5328, 4608, 2.74],
];
export const FOCALS = [4, 6, 8, 12, 16, 25, 35, 50, 75, 100];
export const FORMATS = [["1/3″", 6.0], ["1/2″", 8.0], ["1/1.8″", 8.9], ["2/3″", 11.0], ["1″", 16.0], ["1.1″", 17.6], ["4/3″", 21.6], ["APS-C", 28.4], ["35 mm 全片幅", 43.3]];
export const FOCUS_TRAVEL_MAG = 0.1;
export const WAVELENGTH_UM = 0.55;

export const DEFAULTS = { width: 80.0, height: 60.0, position: 2.0, margin: 10.0, defect: 0.1, defect_px: 3.0, sensor: "", px_h: 0, px_v: 0, pitch: 0.0,
  wd: 300.0, focal: 0.0, fnum: 4.0, blur_px: 2.0, height_var: 1.0, speed: 200.0, motion_px: 1.0, ppm: 60.0, shots: 1, fps: 30.0, process_ms: 200.0,
  tolerance: 0.0, subpixel: 0.0, line_scan: false, adjust_wd: true, mod: 0.0, exposure_ms: 0.0 };

function positive(kw) {
  for (const [name, v] of Object.entries(kw)) if (v == null || v <= 0) throw new ValueError(`「${name}」必須大於 0`);
}
export const fovNeed = (i) => { const k = 1 + i.margin / 100; return [(i.width + 2 * i.position) * k, (i.height + 2 * i.position) * k]; };
export const wholePx = (x) => Math.ceil(pyRound(x, 6));
const pixelsNeed = (i, fov) => fov.map((f) => (f / i.defect) * i.defect_px);

function pickSensor(i, need) {
  if (i.sensor === "自訂") {
    positive({ 自訂水平像素: i.px_h, 自訂垂直像素: i.px_v, 自訂像素尺寸: i.pitch });
    return ["自訂", i.px_h, i.px_v, i.pitch];
  }
  const s = SENSORS.find((x) => x[0] === i.sensor);
  if (s) return s;
  return SENSORS.find((x) => x[1] >= wholePx(need[0]) && x[2] >= wholePx(need[1])) || SENSORS[SENSORS.length - 1];
}

export function focalBoth(sensorMm, fov, wd) {
  const axes = sensorMm.map((s, axis) => { const f = fov[axis], m = s / f; return [(wd * m) / (1 + m), (s * wd) / f, m, axis, s, f]; });
  const [full, simple, m, axis, size, need] = axes.reduce((a, b) => (cmp(b, a) < 0 ? b : a));
  return { full, simple, mag: m, error: (div(simple - full, full)) * 100, axis: axis === 0 ? "水平" : "垂直", size, need, wd };
}
export const standard = (f) => { const fit = FOCALS.filter((x) => x <= f + 1e-9); return fit.length ? fit[fit.length - 1] : null; };
export const realFov = (sensorMm, f, wd) => (wd <= f ? null : sensorMm.map((s) => (s * (wd - f)) / f));

export function run(input) {
  const i = { ...DEFAULTS, ...input };
  positive({ 工件寬: i.width, 工件高: i.height, 最小瑕疵: i.defect, 瑕疵像素: i.defect_px, 工作距離: i.wd, 光圈值: i.fnum, 容許模糊: i.blur_px,
    產線速度: i.ppm, 每件張數: i.shots, 相機幀率: i.fps });
  if (i.position < 0 || i.margin < 0 || i.process_ms < 0 || i.speed < 0 || i.height_var < 0 || i.exposure_ms < 0)
    throw new ValueError("定位誤差、餘量、處理時間、速度、高低差、曝光不可為負");
  const steps = {};
  const fov = fovNeed(i);
  steps.fov = { fov };

  const need = pixelsNeed(i, fov), needPx = need.map(wholePx);
  const [name, ph, pv, pitch] = pickSensor(i, need);
  const enough = ph >= needPx[0] && pv >= needPx[1];
  const anyFits = SENSORS.some((s) => s[1] >= needPx[0] && s[2] >= needPx[1]);
  steps.pixels = { need, need_px: needPx, sensor: name, px: [ph, pv], pitch, enough, any_fits: anyFits, status: enough ? OK : NG };
  const sensorMm = [(ph * pitch) / 1000, (pv * pitch) / 1000];

  const fb = focalBoth(sensorMm, fov, i.wd);
  const fullPick = standard(fb.full), simplePick = standard(fb.simple);
  const simpleReal = simplePick ? realFov(sensorMm, simplePick, i.wd) : null;
  const simpleOk = Boolean(simpleReal) && simpleReal.every((r, k) => r >= fov[k] - 1e-6);
  steps.focal = { ...fb, full_pick: fullPick, simple_pick: simplePick, simple_real: simpleReal, simple_ok: simpleOk,
    gap: fb.error <= 5 ? OK : fb.error <= 15 ? WARN : NG };

  const f = i.focal || fullPick;
  if (!f) throw new ValueError(`需要的焦距 ${fixed(fb.full, 1)} mm 比最短的市售焦距 ${FOCALS[0]} mm 還短，請拉長 WD 或改用廣角鏡`);
  if (i.wd <= f) throw new ValueError("工作距離必須大於焦距才能成像");
  const atWd = realFov(sensorMm, f, i.wd);
  const fitWd = Math.max(...sensorMm.map((s, k) => f * (1 + fov[k] / s)));
  const installWd = Math.ceil(pyRound(fitWd * 10, 9)) / 10;
  const wd = i.adjust_wd ? installWd : i.wd;
  const rf = realFov(sensorMm, f, wd);
  const covers = rf.every((r, k) => r >= fov[k] - 1e-6);
  const m = f / (wd - f), res = Math.max(rf[0] / ph, rf[1] / pv);
  steps.choose = { focal: f, auto: !i.focal, wd, fit_wd: fitWd, install_wd: installWd, adjusted: i.adjust_wd, at_wd: atWd, real: rf, covers, mag: m, res,
    defect_px: i.defect / res, status: covers ? OK : NG };
  steps.res = { res, need: fov[0] / ph, defect_px: i.defect / res, status: i.defect / res >= i.defect_px - 1e-9 ? OK : NG };

  const diag = Math.hypot(...sensorMm);
  const hit = FORMATS.find(([, c]) => circleFit(diag, c) !== SHORT) || [null, null];
  const [fmt, circle] = hit, borderline = fmt !== null && circleFit(diag, circle) === EDGE;
  steps.circle = { diag, format: fmt, borderline, status: !fmt ? NG : borderline ? WARN : OK };

  const estimated = !(i.mod > f), mMax = estimated ? FOCUS_TRAVEL_MAG : f / (i.mod - f);
  const needRing = m > mMax + 1e-9, ringMax = f * m, ring = needRing ? f * (m - mMax) : 0.0;
  steps.mod = { mag: m, m_max: mMax, estimated, ring, ring_max: ringMax, pending: estimated && needRing,
    status: m > 0.5 ? NG : m > 0.3 || (needRing && !estimated) ? WARN : OK };

  const c = (i.blur_px * pitch) / 1000;
  const dof = (2 * i.fnum * c * (1 + m)) / m ** 2;
  const needF = i.height_var ? (i.height_var * m ** 2) / (2 * c * (1 + m)) : 0;
  const stop = Math.max(i.fnum, needF);
  const airyNow = 2.44 * WAVELENGTH_UM * i.fnum * (1 + m);
  const airyStop = stop > i.fnum ? 2.44 * WAVELENGTH_UM * stop * (1 + m) : null;
  const airy = airyStop || airyNow, diffraction = airy > 2 * pitch;
  steps.dof = { dof, coc: c, need_f: needF, airy, airy_now: airyNow, airy_stop: airyStop, diffraction,
    status: needF > 16 ? NG : dof < i.height_var || diffraction ? WARN : OK };

  if (i.speed) {
    const limit = ((i.motion_px * res) / i.speed) * 1e6;
    const blur = i.exposure_ms ? (i.speed * i.exposure_ms) / 1000 / res : null;
    const over = blur !== null && blur > i.motion_px + 1e-9;
    steps.exposure = { us: limit, blur, over, status: over ? (blur > 2 * i.motion_px ? NG : WARN) : limit >= 50 ? OK : WARN };
  } else steps.exposure = { us: Infinity, blur: null, over: false, status: OK };

  const budget = 60000 / i.ppm, grab = i.shots * Math.max(1000 / i.fps, i.exposure_ms), used = grab + i.process_ms;
  steps.takt = { budget, grab, used, spare: budget - used, status: used <= budget * 0.8 ? OK : used <= budget ? WARN : NG };

  if (i.tolerance) {
    const target = (2 * i.tolerance) / 10, effective = res * (i.subpixel || 1);
    steps.measure = { target, res, effective, status: res <= target ? OK : effective <= target ? WARN : NG };
  }
  if (i.line_scan) {
    positive({ 移動速度: i.speed });
    steps.line = { rate: i.speed / res / 1000, pixels: wholePx(fov[0] / res) };
  }
  return steps;
}

export function verdict(steps) {
  const order = [OK, WARN, NG];
  return Object.values(steps).filter((s) => "status" in s).map((s) => s.status).reduce((a, b) => (order.indexOf(b) > order.indexOf(a) ? b : a), OK);
}
