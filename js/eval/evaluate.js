// 案件評估：面掃、線掃（對應 Python mvtk/evaluate.py）
import { NG, OK, WARN, ValueError, div, fixed, out, pyFormat, pyRound, wholePx } from "../core/py.js";
import C from "../data/constants.js";
import { nearestFocal } from "../formulas/basic.js";
import { F_STOPS, airyUm, bwStatus, dofMm, exposureStatus, lineRateStatus } from "../formulas/optics_motion.js";
import { AREA_SENSORS, LINE_SENSORS, lineMount } from "./sensors.js";

export const RANK = { ok: 0, warn: 1, ng: 2 };
const g = (x) => pyFormat(x, "g");
const r2 = (x, d) => Number(fixed(x, d));
export const worst = (sts) => { const s = sts.filter(Boolean); return s.length ? s.reduce((a, b) => (RANK[b] > RANK[a] ? b : a)) : OK; };
export const section = (title, items, formulas = []) => ({ title, items, formulas, get status() { return worst(items.map((o) => o.status)); } });
export const resultStatus = (res) => worst(res.sections.map((s) => s.status));

// ---------------------------------------------------------------- 光圈選擇
export function chooseF(m, pixel, k, wl, dofReq) {
  const c = (pixel * k) / 1000, nMax = (2 * pixel) / ((2.44 * wl) / 1000) / (1 + m), nLim3 = (3 * pixel) / ((2.44 * wl) / 1000) / (1 + m);
  const outs = [];
  const nBase = Math.max(...F_STOPS.filter((x) => x <= nMax), 2.8);
  let n, nNeed;
  if (dofReq > 0) {
    nNeed = (dofReq * m ** 2) / (2 * c * (1 + m));
    const cands = F_STOPS.filter((x) => x >= nNeed);
    n = Math.max(cands.length ? cands[0] : F_STOPS[F_STOPS.length - 1], nBase);
    outs.push(out("需求景深所需最小 F 值", nNeed, ""));
  } else { nNeed = 0; n = nBase; }
  const d = dofMm(n, m, c), airyPx = airyUm(wl, n, m) / pixel;
  outs.push(out("繞射建議最大 F 值（Airy ≤ 2 px）", nMax, ""));
  const stA = airyPx <= 2 ? OK : airyPx <= 3 ? WARN : NG;
  outs.push(out("建議光圈", `F${g(n)}`, ""));
  if (dofReq > 0) outs.push(out("此光圈景深", d, "mm", d >= dofReq ? OK : NG, `需求 ${g(dofReq)} mm`));
  else outs.push(out("此光圈景深", d, "mm", null, "未指定景深需求"));
  outs.push(out("Airy disk / 像素", airyPx, "px", stA, { ok: "繞射影響小", warn: "繞射使影像略軟", ng: "景深與解析度衝突，見下方建議" }[stA]));
  if (dofReq > 0 && nNeed > nLim3) outs.push(out("建議", "降低倍率、改大像素相機/短波長光源、加強工件定位或改遠心鏡頭", "", NG));
  return [n, d, airyPx, outs];
}

export function lensFor(sensorLen, fov, wd, npx) {
  const m = sensorLen / fov, f = (wd * m) / (1 + m);
  const outs = [out("所需光學倍率", m, "×"), out("理論焦距", f, "mm")];
  if (m >= 0.3) {
    outs.push(out("鏡頭類型建議", "微距或遠心鏡頭（倍率 ≥ 0.3×）", "", WARN, "以倍率選型，焦距計算僅供參考"));
    return [m, f, wd, outs];
  }
  const [lo, hi] = nearestFocal(f), opts = [lo, hi].filter(Boolean);
  const fStd = opts.reduce((a, b) => (Math.abs((b * (1 + m)) / m - wd) < Math.abs((a * (1 + m)) / m - wd) ? b : a));
  const wdNew = (fStd * (1 + m)) / m, dev = div(wdNew - wd, wd);
  outs.push(out("建議標準焦距", `${fStd} mm`, ""));
  outs.push(out("對應工作距離", wdNew, "mm", Math.abs(dev) <= 0.15 ? OK : WARN, `與設定 WD 相差 ${pyFormat(dev, "+.0%")}；此 WD 下 FOV 與解析度符合需求`));
  if (lo && wd > lo) {
    const fovAt = (sensorLen * (wd - lo)) / lo;
    outs.push(out(`若 WD 必須固定：選 ${lo} mm 的 FOV`, fovAt, "mm", null, `解析度變為 ${fixed((fovAt / npx) * 1000, 1)} µm/px`));
  }
  if (fStd < 8) outs.push(out("注意", "焦距 < 8 mm 廣角畸變大，量測不建議；可拉高 WD", "", WARN));
  return [m, fStd, wdNew, outs];
}

// ===================================================================== 面掃描
export const AREA_DEFAULTS = { obj_l: 80.0, obj_w: 60.0, margin: 15.0, defect: 0.1, ppd: 3.0, tol: 0.0, ratio: 10.0, subpix: 1.0, overlap: 5.0,
  wd: 300.0, dof_req: 2.0, k_coc: 2.0, wl: 550.0, speed: 0.0, blur: 1.0, exposure_static: 2000.0, bits: 8, interface: "USB3 Vision (5 Gbps)",
  ppm: 60.0, proc_ms: 150.0, move_ms: 0.0, pipeline: false, global_only: true, sensor_choice: "" };
export const AREA_LABELS = { obj_l: ["工件長", "mm"], obj_w: ["工件寬", "mm"], margin: ["定位餘量", "%"], defect: ["最小瑕疵", "mm"], ppd: ["瑕疵涵蓋像素", "px"],
  tol: ["量測公差帶", "mm"], ratio: ["量測能力比", ":1"], subpix: ["次像素係數", ""], overlap: ["多相機重疊", "mm"], wd: ["工作距離", "mm"],
  dof_req: ["需求景深", "mm"], k_coc: ["容許模糊", "px"], wl: ["光源波長", "nm"], speed: ["移動速度", "mm/s"], blur: ["容許動態模糊", "px"],
  exposure_static: ["靜止時曝光", "µs"], bits: ["位元深度", "bit"], interface: ["相機介面", ""], ppm: ["需求產能", "pcs/min"],
  proc_ms: ["每張處理時間", "ms"], move_ms: ["每件機構時間", "ms"], pipeline: ["管線化處理", ""], global_only: ["只用全域快門", ""], sensor_choice: ["指定相機", ""] };

function areaPlan(s, needX, needY, rReq, ov) {
  let best = null;
  for (const rot of [false, true]) {
    const [H, V] = rot ? [s.v, s.h] : [s.h, s.v], cx = H * rReq, cy = V * rReq;
    if (cx <= ov || cy <= ov) continue;
    const nx = needX <= cx ? 1 : wholePx((needX - ov) / (cx - ov)), ny = needY <= cy ? 1 : wholePx((needY - ov) / (cy - ov));
    const fx = (needX + (nx - 1) * ov) / nx, fy = (needY + (ny - 1) * ov) / ny, r = Math.max(fx / H, fy / V);
    const plan = { sensor: s, rot, H, V, nx, ny, n: nx * ny, r, fov_x: H * r, fov_y: V * r };
    if (!best || plan.n < best.n || (plan.n === best.n && r < best.r)) best = plan;
  }
  return best;
}

export function evaluateArea(input) {
  const inp = { ...AREA_DEFAULTS, ...input };
  const k = 1 + inp.margin / 100, needX = inp.obj_l * k, needY = inp.obj_w * k;
  const rDef = inp.defect / inp.ppd, rMeas = inp.tol > 0 ? inp.tol / inp.ratio / inp.subpix : Infinity, rReq = Math.min(rDef, rMeas);
  const sensors = AREA_SENSORS.filter((s) => s.shutter === "Global" || !inp.global_only);
  const plans = sensors.map((s) => areaPlan(s, needX, needY, rReq, inp.overlap)).filter(Boolean)
    .map((p, i) => [p, i]).sort((a, b) => a[0].n - b[0].n || a[0].sensor.mp - b[0].sensor.mp || a[1] - b[1]).map(([p]) => p);
  if (!plans.length) throw new ValueError("找不到可行的相機組合，請檢查輸入");
  let chosen = plans[0];
  if (inp.sensor_choice) chosen = plans.find((p) => p.sensor.label === inp.sensor_choice) || chosen;
  const candidates = plans.slice(0, 8).map((p) => ({ "相機": p.sensor.label, "快門": p.sensor.shutter, "格式": p.sensor.fmt,
    "相機數": `${p.nx}×${p.ny} = ${p.n}`, "解析度 µm/px": r2(p.r * 1000, 2), "單台 FOV mm": `${fixed(p.fov_x, 1)} × ${fixed(p.fov_y, 1)}`, "旋轉 90°": p.rot ? "是" : "" }));
  const s = chosen.sensor, secs = [];

  let items = [out("需涵蓋範圍（含餘量）", `${fixed(needX, 1)} × ${fixed(needY, 1)}`, "mm"),
    out("瑕疵需求解析度", rDef * 1000, "µm/px", null, `${g(inp.defect)} mm ÷ ${g(inp.ppd)} px`)];
  if (inp.tol > 0) items.push(out("量測需求解析度", rMeas * 1000, "µm/px", null, `公差 ${g(inp.tol)} ÷ ${g(inp.ratio)} ÷ 次像素 ${g(inp.subpix)}`));
  items.push(out("最終需求解析度", rReq * 1000, "µm/px"));
  items.push(out("單台所需像素（不分割）", `${wholePx(needX / rReq)} × ${wholePx(needY / rReq)}`, "px"));
  secs.push(section("1. 解析度需求", items, ["req_pixels_defect", "accuracy_rule", "fov_from_object"]));

  const r = chosen.r, nCam = chosen.n;
  items = [out("建議相機", s.label, ""),
    out("感測器尺寸", `${fixed(s.width_mm, 2)} × ${fixed(s.height_mm, 2)}（對角 ${fixed(s.diag_mm, 1)} mm，${s.fmt}）`, "mm"),
    out("相機數量", `${chosen.nx} × ${chosen.ny} = ${nCam}`, "台", nCam === 1 ? OK : WARN, nCam === 1 ? "單台可涵蓋" : "需多台相機或移動多次取像"),
    out("單台 FOV", `${fixed(chosen.fov_x, 1)} × ${fixed(chosen.fov_y, 1)}`, "mm"),
    out("實際像素解析度", r * 1000, "µm/px"),
    out("瑕疵實際涵蓋像素", inp.defect / r, "px", inp.defect / r >= inp.ppd * 0.999 ? OK : NG)];
  if (chosen.rot) items.push(out("安裝方向", "相機旋轉 90°（長邊對工件長邊）", ""));
  if (inp.speed > 0 && s.shutter !== "Global") items.push(out("快門", "捲簾快門有行間錯位風險，請核對容許誤差並試拍", "", WARN));
  secs.push(section("2. 相機選型", items, ["sensor_size", "camera_count"]));

  const [m, fStd, wdUsed, lensOuts] = lensFor((chosen.H * s.pixel) / 1000, chosen.fov_x, inp.wd, chosen.H);
  const circles = Object.entries(C.circles), fit = circles.filter(([, v]) => v >= s.diag_mm).map(([, v]) => v);
  const circle = fit.length ? Math.min(...fit) : null;
  lensOuts.push(out("鏡頭像圈需求", `≥ ${fixed(s.diag_mm, 1)} mm`, "", circle ? OK : NG, circle ? `可選 ${circles.find(([, v]) => v === circle)[0]}` : "需特殊大像圈鏡頭"));
  if (inp.tol > 0) lensOuts.push(out("量測建議", "尺寸量測建議使用遠心鏡頭或低畸變鏡頭，並做校正", "", WARN));
  secs.push(section("3. 鏡頭選型", lensOuts, ["focal_length", "fov_from_f", "image_circle", "pmag"]));

  const [nF, d, , dofOuts] = chooseF(m, s.pixel, inp.k_coc, inp.wl, inp.dof_req);
  secs.push(section("4. 景深與繞射", dofOuts, ["dof", "airy", "f_for_dof"]));

  let tUse;
  if (inp.speed > 0) {
    const tMax = ((inp.blur * r) / inp.speed) * 1e6, [st, note] = exposureStatus(tMax);
    tUse = Math.min(tMax, inp.exposure_static);
    items = [out("移動速度", inp.speed, "mm/s"), out("最大曝光時間", tMax, "µs", st, note)];
  } else {
    tUse = inp.exposure_static;
    items = [out("取像方式", "靜止取像", "", OK, `曝光以 ${g(tUse)} µs 估算`)];
  }
  items.push(out("光圈 F 值對亮度影響", `F${g(nF)}`, "", null, "F 值越大越需要更亮光源或更長曝光"));
  secs.push(section("5. 曝光與動態模糊", items, ["max_exposure", "motion_blur", "exposure_equiv"]));

  const cap = C.interfaces[inp.interface], mb = (s.h * s.v * inp.bits) / 8 / 1e6, fps = inp.ppm / 60, bw = mb * fps;
  const [stBw, noteBw] = bwStatus(bw, cap), tTr = (mb / cap) * 1000, acq = tUse / 1000 + tTr + inp.move_ms;
  const procTotal = inp.proc_ms * nCam, cyc = inp.pipeline ? Math.max(acq, procTotal) : acq + procTotal;
  const takt = inp.ppm > 0 ? 60000 / inp.ppm : Infinity, u = cyc / takt, stC = u <= 0.8 ? OK : u <= 1 ? WARN : NG;
  secs.push(section("6. 頻寬與節拍", [out("單張影像", mb, "MB"), out("每台所需頻寬", bw, "MB/s", stBw, `${inp.interface}：${noteBw}`),
    out("單張傳輸時間", tTr, "ms"), out("估算 Cycle time", cyc, "ms", null, (inp.pipeline ? "管線化" : "循序") + `；處理 ${g(inp.proc_ms)} ms × ${nCam} 台`),
    out("需求節拍", takt, "ms", stC, `時間使用率 ${pyFormat(u, ".0%")}`)], ["bandwidth_area", "transfer_time", "cycle_time"]));

  if (inp.tol > 0) {
    const need = inp.tol / inp.ratio, theo = r * inp.subpix, st = theo <= need ? OK : theo <= need * 2 ? WARN : NG;
    secs.push(section("7. 尺寸量測取樣初估", [out("取樣目標", need * 1000, "µm"),
      out("取樣初估", theo * 1000, "µm", st, `${fixed(r * 1000, 1)} µm/px × ${g(inp.subpix)}，實際跳動需重複量測`)], ["accuracy_rule", "repeatability", "grr"]));
  }
  const extra = { obj_l: inp.obj_l, obj_w: inp.obj_w, need_x: needX, need_y: needY, fov_x: chosen.fov_x, fov_y: chosen.fov_y, nx: chosen.nx, ny: chosen.ny,
    overlap: inp.overlap, f: fStd, wd: wdUsed, m, n_f: nF, dof: d, dof_req: inp.dof_req, r, defect: inp.defect, speed: inp.speed };
  return { kind: "area", inputs: inp, input_labels: AREA_LABELS, candidates, chosen: s.label, sections: secs, extra };
}

// ===================================================================== 線掃描
export const LINE_DEFAULTS = { width: 600.0, margin: 5.0, defect: 0.3, ppd: 3.0, speed: 500.0, wd: 500.0, overlap: 10.0, dof_req: 3.0, k_coc: 2.0,
  wl: 550.0, bits: 8, interface: "CoaXPress CXP-6 ×1", frame_len: 1000.0, proc_ms: 500.0, enc_ppr: 0, enc_mult: 4, enc_dia: 63.66, sensor_choice: "" };
export const LINE_LABELS = { width: ["檢測寬度", "mm"], margin: ["寬度餘量", "%"], defect: ["最小瑕疵", "mm"], ppd: ["瑕疵涵蓋像素", "px"],
  speed: ["移動速度", "mm/s"], wd: ["工作距離", "mm"], overlap: ["相機間重疊", "mm"], dof_req: ["需求景深", "mm"], k_coc: ["容許模糊", "px"],
  wl: ["光源波長", "nm"], bits: ["位元深度", "bit"], interface: ["相機介面", ""], frame_len: ["每幀處理長度", "mm"], proc_ms: ["每幀處理時間", "ms"],
  enc_ppr: ["編碼器 PPR", ""], enc_mult: ["編碼器倍頻", "×"], enc_dia: ["滾輪直徑", "mm"], sensor_choice: ["指定相機", ""] };

function linePlan(s, need, rReq, ov, v) {
  const cover = s.n * rReq;
  if (cover <= ov) return null;
  const n = need <= cover ? 1 : wholePx((need - ov) / (cover - ov)), per = (need + (n - 1) * ov) / n, r = per / s.n;
  const needHz = v / r, maxHz = s.max_khz * 1000;
  let along, hz, st, note;
  if (needHz <= maxHz) { along = r; hz = needHz; [st, note] = lineRateStatus(needHz, maxHz); }
  else { along = v / maxHz; hz = maxHz; st = along <= rReq ? WARN : NG; note = st === WARN ? "非正方形像素" : "縱向解析度不足"; }
  return { sensor: s, n, per, r, along, hz, need_hz: needHz, st, note };
}

export function evaluateLine(input) {
  const inp = { ...LINE_DEFAULTS, ...input };
  const need = inp.width * (1 + inp.margin / 100), rReq = inp.defect / inp.ppd;
  const plans = LINE_SENSORS.map((s) => linePlan(s, need, rReq, inp.overlap, inp.speed)).filter(Boolean).map((p, i) => [p, i])
    .sort((a, b) => (a[0].st === NG) - (b[0].st === NG) || a[0].n - b[0].n || a[0].need_hz / (a[0].sensor.max_khz * 1000) - b[0].need_hz / (b[0].sensor.max_khz * 1000) || a[1] - b[1]).map(([p]) => p);
  if (!plans.length) throw new ValueError("找不到可行的線掃相機組合");
  let chosen = plans[0];
  if (inp.sensor_choice) chosen = plans.find((p) => p.sensor.label === inp.sensor_choice) || chosen;
  const candidates = plans.map((p) => ({ "相機": p.sensor.label, "相機數": p.n, "橫向 µm/px": r2(p.r * 1000, 1), "縱向 µm/px": r2(p.along * 1000, 1),
    "所需行頻 kHz": r2(p.need_hz / 1000, 2), "相機上限 kHz": p.sensor.max_khz, "判斷": { ok: "✅", warn: "⚠️", ng: "❌" }[p.st] + " " + p.note }));
  const s = chosen.sensor, secs = [];
  secs.push(section("1. 解析度需求", [out("需涵蓋寬度（含餘量）", need, "mm"),
    out("需求解析度（橫向、縱向）", rReq * 1000, "µm/px", null, `${g(inp.defect)} mm ÷ ${g(inp.ppd)} px`),
    out("單台所需像素（不分割）", wholePx(need / rReq), "px")], ["req_pixels_defect", "ls_cameras"]));
  const n = chosen.n;
  const items = [out("建議相機", s.label, ""), out("感測器長度", s.length_mm, "mm"),
    out("相機數量", n, "台", n === 1 ? OK : WARN, n === 1 ? "" : "多台需同一編碼器同步觸發"), out("每台 FOV", chosen.per, "mm"),
    out("橫向解析度", chosen.r * 1000, "µm/px"), out("縱向解析度", chosen.along * 1000, "µm/px", chosen.st, chosen.note),
    out("所需行頻", chosen.need_hz / 1000, "kHz", chosen.need_hz <= s.max_khz * 1000 ? OK : chosen.st, `縱向點距與橫向相同所需；相機上限約 ${g(s.max_khz)} kHz`)];
  if (chosen.need_hz > chosen.hz) items.push(out("實際行頻（受上限限制）", chosen.hz / 1000, "kHz", null, `縱向點距變為 ${fixed(chosen.along * 1000, 1)} µm`));
  secs.push(section("2. 線掃相機選型", items, ["ls_line_rate", "ls_along_res", "ls_cameras"]));
  const [m, fStd, wdUsed, lensOuts] = lensFor(s.length_mm, chosen.per, inp.wd, s.n);
  lensOuts.push(out("建議接環 / 像圈", `${lineMount(s.length_mm)}（像圈 ≥ ${fixed(s.length_mm, 1)} mm）`, ""));
  secs.push(section("3. 鏡頭選型", lensOuts, ["focal_length", "pmag", "image_circle"]));
  const [nF, d, , dofOuts] = chooseF(m, s.pixel, inp.k_coc, inp.wl, inp.dof_req);
  secs.push(section("4. 景深與繞射", dofOuts, ["dof", "airy", "f_for_dof"]));
  const tMax = 1e6 / chosen.hz, [st, note] = exposureStatus(tMax);
  secs.push(section("5. 曝光與光源", [out("最大曝光時間（行週期）", tMax, "µs", st, note), out("光源建議", "高亮度線光源（聚光型）＋平場校正", ""),
    out("光圈", `F${g(nF)}`, "", null, "線掃描曝光短，光圈不宜過小")], ["ls_line_rate", "exposure_equiv"]));
  const cap = C.interfaces[inp.interface], bw = ((s.n * inp.bits) / 8) * chosen.hz / 1e6, [stBw, noteBw] = bwStatus(bw, cap);
  const frameLines = wholePx(inp.frame_len / chosen.along), frameMb = (frameLines * s.n * inp.bits) / 8 / 1e6;
  const frameTime = (inp.frame_len / inp.speed) * 1000, u = inp.proc_ms / frameTime, stP = u <= 0.8 ? OK : u <= 1 ? WARN : NG;
  secs.push(section("6. 頻寬、資料量與處理時間", [out("每台所需頻寬", bw, "MB/s", stBw, `${inp.interface}：${noteBw}`),
    out("每幀影像", `${s.n} × ${frameLines}`, "px", null, `${fixed(frameMb, 1)} MB`), out("每幀產生時間", frameTime, "ms"),
    out("處理時間使用率", u * 100, "%", stP, "每幀必須在下一幀產生前處理完"), out("每小時資料量（全部相機）", (bw * n * 3600) / 1e6, "TB")], ["bandwidth_line", "ls_image_size"]));
  if (inp.enc_ppr > 0) {
    const ppmm = (inp.enc_ppr * inp.enc_mult) / (Math.PI * inp.enc_dia), ideal = ppmm * chosen.along, div = Math.max(1, pyRound(ideal)), actual = div / ppmm;
    const stE = ideal < 1 ? NG : Math.abs(actual - chosen.along) / chosen.along <= 0.05 ? OK : WARN;
    const its = [out("每 mm 脈波數", ppmm, "pulse/mm"), out("分頻設定", div, "pulse/line", stE, ideal < 1 ? "編碼器解析度不足" : `理想值 ${fixed(ideal, 2)}`),
      out("實際縱向解析度", actual * 1000, "µm/px"),
      out("編碼器 A/B 相頻率", (inp.speed * inp.enc_ppr) / (Math.PI * inp.enc_dia) / 1000, "kHz", null, "需低於相機或擷取卡編碼器輸入的最大頻率")];
    if (inp.enc_mult > 1) its.push(out(`×${inp.enc_mult} 倍頻後計數頻率`, (inp.speed * ppmm) / 1000, "kHz", null, "規格若以計數頻率標示，改和這個值比較"));
    secs.push(section("7. 編碼器", its, ["encoder"]));
  }
  const extra = { width: inp.width, need, n, per: chosen.per, overlap: inp.overlap, f: fStd, wd: wdUsed, speed: inp.speed, hz: chosen.hz,
    along: chosen.along, r: chosen.r, n_f: nF, dof: d, dof_req: inp.dof_req };
  return { kind: "line", inputs: inp, input_labels: LINE_LABELS, candidates, chosen: s.label, sections: secs, extra };
}
