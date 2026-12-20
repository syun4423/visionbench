// 2D：3. 景深與繞射、4. 動態取像、5. 線掃描、6. 頻寬節拍儲存（對應 dof.py、motion.py、linescan.py、system.py）
import { OK, WARN, NG, ValueError, needPositive, out, fmtNum, pyFormat, pyRound, wholePx } from "../core/py.js";

export const F_STOPS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22];
export const dofMm = (n, m, c) => (2 * n * c * (1 + m)) / m ** 2;
export const airyUm = (wl, n, m) => 2.44 * (wl / 1000) * n * (1 + m);

export function exposureStatus(t) {
  if (t < 20) return [NG, "曝光極短：需高功率頻閃光源＋大光圈/高增益，或降低速度"];
  if (t < 100) return [WARN, "曝光偏短：建議使用頻閃（Strobe）光源"];
  return [OK, "一般 LED 光源即可"];
}
export function lineRateStatus(need, max) {
  const u = need / max, p = pyFormat(u, ".0%");
  if (u <= 0.8) return [OK, `使用率 ${p}，餘裕充足`];
  if (u <= 1.0) return [WARN, `使用率 ${p}，餘裕不足 20%`];
  return [NG, `需求超過相機最大行頻（${p}）`];
}
export function bwStatus(need, cap) {
  const u = need / cap, p = pyFormat(u, ".0%");
  if (u <= 0.8) return [OK, `頻寬使用率 ${p}`];
  if (u <= 1.0) return [WARN, `頻寬使用率 ${p}，餘裕不足`];
  return [NG, `超過介面頻寬（${p}），需降幀率/ROI/位元深度或換介面`];
}
const pick = (st, map) => map[st];

export const charts = {
  dof({ n, m, pixel, k }) {
    const c = (pixel * k) / 1000;
    return { x: "F 值", ys: ["景深 DOF (mm)"], title: "F 值與景深關係（同倍率）",
      data: { "F 值": F_STOPS, "景深 DOF (mm)": F_STOPS.map((x) => dofMm(x, m, c)) } };
  },
  f_for_dof({ dof, m, pixel, k, wl }) {
    const c = (pixel * k) / 1000;
    return { x: "F 值", ys: ["景深 DOF (mm)", "Airy 直徑 (px)", "需求景深 (mm)"], title: "景深與繞射的取捨",
      data: { "F 值": F_STOPS, "景深 DOF (mm)": F_STOPS.map((x) => dofMm(x, m, c)),
        "Airy 直徑 (px)": F_STOPS.map((x) => airyUm(wl, x, m) / pixel), "需求景深 (mm)": F_STOPS.map(() => dof) } };
  },
};

export default {
  dof({ n, m, pixel, k }) {
    needPositive({ F值: n, 倍率: m, 像素尺寸: pixel, 容許模糊像素數: k });
    const c = (pixel * k) / 1000, d = dofMm(n, m, c);
    return [out("有效 F 值 N_eff", n * (1 + m), ""), out("容許模糊圈 c", c * 1000, "µm"),
      out("景深 DOF（總範圍）", d, "mm"), out("對焦點前後各約", d / 2, "mm")];
  },

  airy({ wl, n, m, pixel }) {
    needPositive({ 波長: wl, F值: n, 像素尺寸: pixel });
    const d = airyUm(wl, n, m), ratio = d / pixel, st = ratio <= 2 ? OK : ratio <= 3 ? WARN : NG;
    const nMax = (2 * pixel) / ((2.44 * wl) / 1000) / (1 + m);
    return [
      out("有效 F 值 N_eff", n * (1 + m), ""), out("Airy disk 直徑", d, "µm"),
      out("Airy disk / 像素", ratio, "px", st, pick(st, { ok: "繞射影響小", warn: "開始因繞射變軟", ng: "繞射限制，再多像素也無法更清楚" })),
      out("建議最大 F 值（Airy ≤ 2 px）", nMax, ""),
      out("繞射截止頻率（感測器側）", 1 / ((wl / 1e6) * n * (1 + m)), "lp/mm"),
    ];
  },

  f_for_dof({ dof, m, pixel, k, wl }) {
    needPositive({ 需求景深: dof, 倍率: m, 像素尺寸: pixel, 容許模糊: k, 波長: wl });
    const c = (pixel * k) / 1000, nNeed = (dof * m ** 2) / (2 * c * (1 + m));
    const nMax = (2 * pixel) / ((2.44 * wl) / 1000) / (1 + m), nLim3 = (3 * pixel) / ((2.44 * wl) / 1000) / (1 + m);
    const [st, note] = nNeed <= nMax ? [OK, "景深與解析度可同時滿足"] : nNeed <= nLim3 ? [WARN, "可達成，但繞射會使影像略軟"]
      : [NG, "景深與解析度衝突：需降低倍率、改大像素/短波長、或改用遠心/自動對焦"];
    return [out("所需最小 F 值", nNeed, ""), out("繞射建議最大 F 值（Airy ≤ 2 px）", nMax, ""),
      out("繞射容忍上限 F 值（Airy ≤ 3 px）", nLim3, ""), out("判斷", note, "", st)];
  },

  motion_blur({ v, t, r }) {
    needPositive({ 速度: v, 曝光時間: t, 像素解析度: r });
    const mm = (v * t) / 1e6, px = mm / r, st = px <= 1 ? OK : px <= 2 ? WARN : NG;
    return [out("曝光期間移動距離", mm * 1000, "µm"),
      out("動態模糊", px, "px", st, pick(st, { ok: "可接受", warn: "邊緣略拖影，量測案件不建議", ng: "拖影明顯，需縮短曝光" }))];
  },

  max_exposure({ b, r, v }) {
    needPositive({ 容許模糊: b, 像素解析度: r, 速度: v });
    const t = ((b * r) / v) * 1e6, [st, note] = exposureStatus(t);
    return [out("最大曝光時間", t, "µs", st, note), out("最大曝光時間", t / 1000, "ms")];
  },

  speed_convert({ v_mmin, pitch, ppm_target }) {
    needPositive({ 線速: v_mmin, 工件間距: pitch });
    const v = (v_mmin * 1000) / 60, ppm = (v / pitch) * 60;
    const outs = [out("速度", v, "mm/s"), out("工件通過頻率", ppm, "pcs/min"),
      out("每個工件間隔時間", (pitch / v) * 1000, "ms"), out("每小時產能 UPH", ppm * 60, "pcs/h")];
    if (ppm_target > 0) outs.push(out("需求產能", ppm_target, "pcs/min", ppm >= ppm_target ? OK : NG,
      ppm >= ppm_target ? "線速足夠" : "線速不足以達成需求產能"));
    return outs;
  },

  fps_needed({ v, fov, overlap, cam_fps = 30 }) {
    needPositive({ 速度: v, 移動方向FOV: fov, 相機幀率: cam_fps });
    if (overlap >= fov) throw new ValueError("重疊量必須小於 FOV");
    const step = fov - overlap, fps = v / step, vMax = step * cam_fps, ok = vMax >= v;
    return [out("每張影像前進距離", step, "mm"), out("所需幀率", fps, "fps"),
      out("取像間隔", 1000 / fps, "ms", null, "曝光＋傳輸＋處理（若非管線化）需 < 此時間"),
      out("相機每秒可涵蓋長度（最高速度）", vMax, "mm/s", ok ? OK : NG,
        ok ? `≥ 移動速度 ${fmtNum(v)} mm/s，不漏拍` : `低於移動速度 ${fmtNum(v)} mm/s，會漏拍：提高幀率、加大 FOV 或改線掃描`)];
  },

  rolling_shutter({ v, rows, line_time, r }) {
    needPositive({ 速度: v, 行數: rows, 單行讀出時間: line_time, 像素解析度: r });
    const readout = (rows - 1) * line_time, skew = (v * readout) / 1e6, px = skew / r, st = px <= 1 ? OK : px <= 5 ? WARN : NG;
    return [out("首末行曝光起始時間差", readout / 1000, "ms"), out("頂部與底部時間差造成位移", skew, "mm"),
      out("影像歪斜（變形）", px, "px", st, pick(st, { ok: "可忽略", warn: "明顯變形，量測不可用", ng: "嚴重變形，優先考慮全域快門" }), px >= 10 ? 2 : null)];
  },

  ls_line_rate({ fov, npx, v, max_khz }) {
    needPositive({ 掃描寬度: fov, 像素數: npx, 速度: v, 相機最大行頻: max_khz });
    const r = fov / npx, hz = v / r, [st, note] = lineRateStatus(hz, max_khz * 1000);
    return [out("橫向解析度（垂直於移動方向）", r * 1000, "µm/px"), out("所需行頻（正方形像素）", hz / 1000, "kHz", st, note),
      out("行週期 = 最大曝光時間", 1e6 / hz, "µs"), out("每秒產生影像長度", v, "mm/s")];
  },

  ls_along_res({ v, max_khz, cross_um }) {
    needPositive({ 速度: v, 相機最大行頻: max_khz, 橫向解析度: cross_um });
    const along = (v / (max_khz * 1000)) * 1000, ratio = along / cross_um, st = ratio <= 1 ? OK : ratio <= 1.5 ? WARN : NG;
    return [out("最高行頻下的最小縱向解析度", along, "µm/px"),
      out("縱向 / 橫向 比例", ratio, "", st, pick(st, { ok: "可做到正方形像素", warn: "影像縱向被壓縮，小瑕疵縱向可能漏檢",
        ng: "縱向解析度不足：需更高行頻相機、降速或多台相機分段" })),
      out("達成正方形像素的最高速度", (cross_um / 1000) * max_khz * 1000, "mm/s")];
  },

  encoder({ ppr, mult, dia, res, v }) {
    needPositive({ 編碼器每轉脈波: ppr, 滾輪直徑: dia, 目標縱向解析度: res });
    const circ = Math.PI * dia, ppmm = (ppr * mult) / circ, ideal = ppmm * res;
    const div = Math.max(1, pyRound(ideal)), actual = div / ppmm, err = ((actual - res) / res) * 100;
    const outs = [out("滾輪周長", circ, "mm"), out("每 mm 脈波數", ppmm, "pulse/mm"),
      out("每脈波移動距離", (1 / ppmm) * 1000, "µm"), out("理想分頻值", ideal, ""),
      out("建議分頻（整數）", div, "pulse/line"),
      out("實際縱向解析度", actual * 1000, "µm/px", Math.abs(err) <= 5 ? OK : WARN, `與目標誤差 ${pyFormat(err, "+.1f")}%`)];
    if (ideal < 1) outs.push(out("警告", "編碼器解析度不足：每行不到 1 個脈波，需更高 PPR 或乘數", "", NG));
    if (v > 0) {
      outs.push(out("編碼器 A/B 相頻率", (v * ppr) / circ / 1000, "kHz", null,
        "編碼器實際輸出的訊號頻率，需低於相機或擷取卡編碼器輸入的最大頻率"));
      if (mult > 1) outs.push(out(`×${pyFormat(mult, "g")} 倍頻後計數頻率`, (v * ppmm) / 1000, "kHz", null,
        "解碼後每秒的計數次數；規格若以計數頻率標示，改和這個值比較"));
      outs.push(out("對應行頻", v / actual / 1000, "kHz"));
    }
    return outs;
  },

  ls_image_size({ length, res, npx, bits, ncam }) {
    needPositive({ 檢測長度: length, 縱向解析度: res, 像素數: npx, 位元深度: bits, 相機數: ncam });
    const lines = wholePx(length / res), mb = (lines * npx * bits) / 8 / 1e6;
    return [out("每張影像行數（高度）", lines, "px"), out("單台影像尺寸", `${npx} × ${lines}`, "px"),
      out("單台影像大小", mb, "MB"), out("全部相機合計", mb * ncam, "MB"),
      out("每公尺資料量（全部相機）", ((npx * bits) / 8 / 1e6 / res) * 1000 * ncam, "MB/m")];
  },

  ls_cameras({ width, res, npx, overlap }) {
    needPositive({ 總寬度: width, 需求解析度: res, 像素數: npx });
    const cover = npx * res;
    if (overlap >= cover) throw new ValueError("重疊量大於單台涵蓋寬度");
    const n = width <= cover ? 1 : wholePx((width - overlap) / (cover - overlap)), per = (width + (n - 1) * overlap) / n;
    return [out("單台在需求解析度下可涵蓋", cover, "mm"), out("所需相機數", n, "台"),
      out("每台實際 FOV", per, "mm"), out("實際橫向解析度", (per / npx) * 1000, "µm/px")];
  },

  bandwidth_area({ w, h, bits, fps, cap }) {
    needPositive({ 寬: w, 高: h, 位元深度: bits, 幀率: fps });
    const mbps = ((w * h * bits) / 8) * fps / 1e6, [st, note] = bwStatus(mbps, cap);
    return [out("單張影像大小", (w * h * bits) / 8 / 1e6, "MB"), out("所需頻寬", mbps, "MB/s"),
      out("所需頻寬", (mbps * 8) / 1000, "Gbps"), out("介面可用頻寬", cap, "MB/s", st, note),
      out("此介面可達最高幀率", cap / ((w * h * bits) / 8 / 1e6), "fps")];
  },

  bandwidth_line({ npx, bits, khz, cap }) {
    needPositive({ 像素數: npx, 位元深度: bits, 行頻: khz });
    const mbps = ((npx * bits) / 8) * khz * 1000 / 1e6, [st, note] = bwStatus(mbps, cap);
    return [out("所需頻寬", mbps, "MB/s"), out("介面可用頻寬", cap, "MB/s", st, note),
      out("此介面可達最高行頻", (cap * 1e6) / ((npx * bits) / 8) / 1000, "kHz")];
  },

  transfer_time({ w, h, bits, cap }) {
    needPositive({ 寬: w, 高: h, 位元深度: bits });
    const mb = (w * h * bits) / 8 / 1e6, t = (mb / cap) * 1000;
    return [out("單張影像大小", mb, "MB"), out("單張傳輸時間", t, "ms"), out("介面限制最高幀率", 1000 / t, "fps")];
  },

  cycle_time({ shots, exp, transfer, proc, move, mode, target, fps = 0 }) {
    needPositive({ 拍照次數: shots });
    if (fps < 0) throw new ValueError("相機幀率不可為負");
    const frame = fps ? 1000 / fps : 0, shot = Math.max(exp + transfer + move, frame);
    const cyc = mode === "seq" ? shots * shot + proc : Math.max(shots * shot, proc);
    if (cyc <= 0) throw new ValueError("曝光、傳輸、處理與移動時間合計為 0，無法計算節拍與產能");
    const outs = [
      out("每張取像時間", shot, "ms", null, fps ? (frame > exp + transfer + move ? "受相機幀率限制（1000 ÷ fps）" : "曝光＋傳輸＋移動") : ""),
      out("單件 Cycle time", cyc, "ms"), out("每分鐘產能", 60000 / cyc, "pcs/min"), out("UPH", 3600000 / cyc, "pcs/h"),
    ];
    if (target > 0) {
      const takt = 60000 / target, u = cyc / takt;
      outs.push(out("需求節拍時間", takt, "ms", u <= 0.8 ? OK : u <= 1 ? WARN : NG, `時間使用率 ${pyFormat(u, ".0%")}`));
    }
    return outs;
  },

  storage({ w, h, bits, per_day, days, comp }) {
    needPositive({ 寬: w, 高: h, 位元深度: bits, 壓縮比: comp });
    const mb = (w * h * bits) / 8 / 1e6 / comp, daily = (mb * per_day) / 1000;
    return [out("單張存檔大小", mb, "MB"), out("每日資料量", daily, "GB"), out(`${pyFormat(days, ".0f")} 天總量`, (daily * days) / 1000, "TB")];
  },
};
