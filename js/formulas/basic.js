// 2D：1. 解析度與視野、2. 鏡頭選型（對應 Python mvtk/formulas/resolution.py、lens.py）
import { OK, WARN, NG, ValueError, needPositive, out, fixed, wholePx, pyFormat } from "../core/py.js";
import { circleFit, circleNote, EDGE, SHORT } from "../selection/circle.js";
import C from "../data/constants.js";

export function nearestFormat(diag) {
  const F = C.formats, lo = F[0][1], hi = F[F.length - 1][1];
  if (diag > hi * 1.05) return `約 Type ${fixed(diag / 16, 1)}（大於全片幅，以原廠標示為準）`;
  if (diag < lo * 0.95) return `小於 ${F[0][0]}`;
  let best = F[0];
  for (const f of F) if (Math.abs(f[1] - diag) < Math.abs(best[1] - diag)) best = f;
  return best[0];
}

export function nearestFocal(f) {
  const lower = C.focals.filter((x) => x <= f), upper = C.focals.filter((x) => x > f);
  return [lower.length ? Math.max(...lower) : null, upper.length ? Math.min(...upper) : null];
}

const lensAdvice = (m) => out("建議", m >= 0.3 ? "遠心或微距鏡頭" : "一般 FA 定焦鏡頭", "", null,
  "倍率 ≥ 0.3× 時一般定焦鏡頭需加接圈，畫質易下降");

export default {
  pixel_res({ fov, npx }) {
    needPositive({ 視野: fov, 像素數: npx });
    const r = fov / npx;
    return [out("像素解析度（物方）", r, "mm/px"), out("像素解析度", r * 1000, "µm/px"), out("每 mm 像素數", 1 / r, "px/mm")];
  },

  req_pixels_defect({ fov_x, fov_y, defect, ppd }) {
    needPositive({ 視野寬: fov_x, 視野高: fov_y, 最小瑕疵: defect, 瑕疵涵蓋像素數: ppd });
    const r = defect / ppd, nx = wholePx(fov_x / r), ny = wholePx(fov_y / r);
    return [
      out("所需像素解析度", r, "mm/px", null, "達到取樣目標後仍需試拍確認對比"),
      out("所需水平像素", nx, "px"), out("所需垂直像素", ny, "px"),
      out("所需總像素", (nx * ny) / 1e6, "MP", null, "選相機時兩個方向都要 ≥ 上面數值"),
    ];
  },

  fov_from_object({ obj_l, obj_w, margin, px_h, px_v, pos = 0 }) {
    needPositive({ 工件長: obj_l, 工件寬: obj_w, 水平像素: px_h, 垂直像素: px_v });
    if (pos < 0) throw new ValueError("定位誤差不可為負");
    const k = 1 + margin / 100;
    // 工件可能往兩側偏，兩邊都要留：先加 2 × 定位誤差，再乘餘量
    const nx = (obj_l + 2 * pos) * k, ny = (obj_w + 2 * pos) * k, aspect = px_h / px_v;
    const [fx, fy, lim] = nx / ny >= aspect ? [nx, nx / aspect, "水平方向"] : [ny * aspect, ny, "垂直方向"];
    const r = fx / px_h;
    return [
      out("需涵蓋範圍（含餘量）", `${fixed(nx, 2)} × ${fixed(ny, 2)}`, "mm"),
      out("感測器長寬比", aspect, ""),
      out("實際 FOV（依感測器比例）", `${fixed(fx, 2)} × ${fixed(fy, 2)}`, "mm"),
      out("受限方向", lim, "", null, "FOV 由這個方向決定"),
      out("像素解析度", r, "mm/px"), out("像素解析度", r * 1000, "µm/px"),
    ];
  },

  camera_count({ length, fov, overlap }) {
    needPositive({ 檢測總長: length, 單台FOV: fov });
    if (overlap >= fov) throw new ValueError("重疊量必須小於單台 FOV");
    const n = length <= fov ? 1 : wholePx((length - overlap) / (fov - overlap));
    const cover = n * fov - (n - 1) * overlap;
    return [out("所需相機（或拍照）數量", n, "台/次"), out("實際總涵蓋長度", cover, "mm"), out("多出的餘量", cover - length, "mm")];
  },

  sensor_size({ px_h, px_v, pixel }) {
    needPositive({ 水平像素: px_h, 垂直像素: px_v, 像素尺寸: pixel });
    const w = (px_h * pixel) / 1000, h = (px_v * pixel) / 1000, d = Math.hypot(w, h);
    return [
      out("感測器寬", w, "mm"), out("感測器高", h, "mm"), out("對角線", d, "mm"),
      out("約等於光學格式", nearestFormat(d), "", null, "選鏡頭時像圈需 ≥ 對角線"),
      out("總像素", (px_h * px_v) / 1e6, "MP"),
    ];
  },

  pmag({ sensor, fov }) {
    needPositive({ 感測器尺寸: sensor, 視野: fov });
    const m = sensor / fov;
    return [out("光學倍率 PMAG", m, "×"), out("縮小比", 1 / m, ": 1", null, "物體縮小幾倍成像到感測器"), lensAdvice(m)];
  },

  fov_from_mag({ sw, sh, px_h, m }) {
    needPositive({ 感測器寬: sw, 感測器高: sh, 水平像素數: px_h, 光學倍率: m });
    const p = sw / px_h;
    return [
      out("視野寬 FOV_H", sw / m, "mm"), out("視野高 FOV_V", sh / m, "mm"),
      out("像素尺寸 p", p * 1000, "µm", null, "感測器寬 ÷ 水平像素數；與規格書不符時請檢查輸入"),
      out("每像素對應尺寸（1 px 精度）", (p / m) * 1000, "µm/px", null,
        "= 視野寬 ÷ 水平像素數 = 像素尺寸 ÷ 倍率。這是像素解析度，不等於量測精度"),
      lensAdvice(m),
    ];
  },

  focal_length({ sensor, fov, wd }) {
    needPositive({ 感測器尺寸: sensor, 視野: fov, 工作距離: wd });
    const m = sensor / fov, f = (wd * m) / (1 + m), simple = (sensor * wd) / fov;
    const [lo, hi] = nearestFocal(f), sLo = nearestFocal(simple)[0];
    const outs = [
      out("光學倍率 m", m, "×"),
      out("理論焦距 f", f, "mm", null, "完整版（薄透鏡）：不查表時用這個"),
      out("簡化估算焦距 f ≈ h·WD/H", simple, "mm", null, "看表時用：先抓大概，再查鏡頭廠 FOV／WD 表"),
      out("簡化式比完整版偏長", ((simple - f) / f) * 100, "%", m <= 0.05 ? OK : WARN,
        m <= 0.05 ? "等於倍率 m × 100%；遠距離兩式幾乎相同" : "等於倍率 m × 100%；近拍不看表時請用完整版"),
    ];
    for (const std of [lo, hi].filter((x) => x)) {
      const wdNeed = (std * (1 + m)) / m;
      const fovAt = wd > std ? (sensor * (wd - std)) / std : NaN;
      const bySimple = std === sLo && sLo !== lo ? "（照簡化版會選這支）" : "";
      outs.push(out(`選用 ${std} mm：維持 FOV 需 WD`, wdNeed, "mm"));
      // 原 WD 不大於焦距時無法成像（同「已知焦距求視野」會拒絕 WD ≤ f），不能說成視野變小
      outs.push(out(`選用 ${std} mm：在原 WD 下 FOV`, fovAt, "mm", fovAt >= fov ? OK : WARN,
        (Number.isNaN(fovAt) ? `原 WD ${pyFormat(wd, "g")} mm 不大於焦距，無法成像；請改用上一列的 WD` : fovAt >= fov ? "≥ 需求 FOV 才拍得完整" : "FOV 變小，拍不完整") + bySimple));
    }
    if (sLo && sLo !== lo && sLo !== hi && wd > sLo) {
      const fovS = (sensor * (wd - sLo)) / sLo;
      outs.push(out(`照簡化版選 ${sLo} mm：在原 WD 下 FOV`, fovS, "mm", fovS >= fov ? OK : WARN,
        fovS >= fov ? "仍夠" : "比需求小，照簡化版選鏡頭會拍不全"));
    }
    return outs;
  },

  fov_from_f({ f, wd, sensor, npx }) {
    needPositive({ 焦距: f, 工作距離: wd, 感測器尺寸: sensor, 像素數: npx });
    if (wd <= f) throw new ValueError("工作距離必須大於焦距才能成像");
    const m = f / (wd - f), fov = sensor / m, simple = (sensor * wd) / f, err = ((simple - fov) / fov) * 100;
    return [
      out("光學倍率 m", m, "×"), out("視野 FOV", fov, "mm"), out("像素解析度", (fov / npx) * 1000, "µm/px"),
      out("像距 v（鏡頭到感測器）", f * (1 + m), "mm"),
      out("簡化估算 FOV ≈ h·WD/f", simple, "mm", null, "把像距當成焦距的速算，常見於廠商 Q&A"),
      out("簡化估算偏大", err, "%", err <= 5 ? OK : WARN,
        err <= 5 ? "WD 遠大於焦距，速算可用" : "誤差約等於倍率 m；近拍時請用上方薄透鏡結果或廠商 FOV 計算表"),
    ];
  },

  extension_tube({ f, wd, mod }) {
    needPositive({ 焦距: f, 工作距離: wd, 最短對焦距離: mod });
    if (wd <= f) throw new ValueError("工作距離必須大於焦距");
    if (mod <= f) throw new ValueError("最短對焦距離必須大於焦距（物距不大於焦距時無法成像，請確認型錄數值）");
    const m = f / (wd - f), mMod = f / (mod - f), ext = Math.max(0, f * (m - mMod));
    const st = ext === 0 ? OK : ext <= 0.5 * f ? WARN : NG;
    const outs = [
      out("所需倍率 m", m, "×"), out("鏡頭最短對焦時的倍率", mMod, "×"),
      out("所需接圈長度（估算）", ext, "mm", st,
        ext === 0 ? "不需接圈" : st === WARN ? "可用接圈" : "接圈過長，畫質與亮度下降明顯，建議改微距或遠心鏡頭"),
    ];
    if (ext) outs.push(out("接圈上限（超過就對不到焦）", f * m, "mm", null,
      `可用範圍 ${fixed(ext, 2)} ～ ${fixed(f * m, 2)} mm，挑落在範圍內的市售規格再用對焦環微調`));
    return outs;
  },

  image_circle({ px_h, px_v, pixel, circle }) {
    needPositive({ 水平像素: px_h, 垂直像素: px_v, 像素尺寸: pixel, 像圈: circle });
    const w = (px_h * pixel) / 1000, h = (px_v * pixel) / 1000, d = (w ** 2 + h ** 2) ** 0.5, ratio = circle / d;
    const fit = circleFit(d, circle), st = fit === EDGE ? WARN : fit === SHORT ? NG : OK;
    return [out("感測器對角線", d, "mm"), out("鏡頭像圈", circle, "mm"), out("像圈 / 對角線", ratio, "", st, circleNote(d, circle))];
  },

  nyquist({ pixel, m }) {
    needPositive({ 像素尺寸: pixel, 倍率: m });
    const sensorLp = 1000 / (2 * pixel), objLp = sensorLp * m;
    return [
      out("感測器 Nyquist 頻率", sensorLp, "lp/mm", null, "鏡頭在此頻率需有足夠 MTF"),
      out("物方可分辨線對", objLp, "lp/mm"),
      out("物方最小可分辨線寬（一條線）", (1 / (2 * objLp)) * 1000, "µm"),
      out("建議鏡頭解析力", `在 ${fixed(sensorLp, 0)} lp/mm 時 MTF ≥ 30%`),
    ];
  },
};
