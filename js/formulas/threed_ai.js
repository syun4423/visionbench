// 3D 與 AI 公式（對應 threed.py、ai.py）
import { OK, WARN, NG, ValueError, needPositive, out, pyFormat, pyRound, radians, degrees, lgamma } from "../core/py.js";

const C_LIGHT = 299792458.0;
export const triFactor = (theta, config) => (config === "std" ? Math.sin(radians(theta)) : Math.tan(radians(theta)));
const g = (x) => pyFormat(x, "g");

function binomCdf(x, n, p) {
  if (p <= 0) return 1.0;
  if (p >= 1) return x < n ? 0.0 : 1.0;
  const lp = Math.log(p), lq = Math.log1p(-p);
  let s = 0;
  for (let k = 0; k <= Math.trunc(x); k++) s += Math.exp(lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1) + k * lp + (n - k) * lq);
  return Math.min(s, 1.0);
}
export function upperBound(x, n, conf) {
  let lo = 0.0, hi = 1.0;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (binomCdf(x, n, mid) > 1 - conf) lo = mid; else hi = mid;
  }
  return hi;
}

export default {
  tri_z_res({ r, theta, k, config, z_req }) {
    needPositive({ 像素解析度: r, 夾角: theta, 次像素係數: k });
    if (theta >= 89) throw new ValueError("夾角需小於 89°");
    const fac = triFactor(theta, config), zPx = r / fac, zRes = zPx * k;
    const outs = [out("每像素對應高度", zPx * 1000, "µm/px", null, "未使用次像素時的 Z 解析度"),
      out("Z 解析度（含次像素）", zRes * 1000, "µm"), out("X 解析度（沿雷射線）", r * 1000, "µm/px")];
    if (z_req > 0) {
      const zq = (z_req / 1000) * (1 + 1e-9), st = zRes <= zq ? OK : zRes <= zq * 2 ? WARN : NG;
      let needTheta = null;
      const target = (r * k) / (z_req / 1000);
      if (target < 1 || config === "rev") needTheta = config === "std" ? degrees(Math.asin(Math.min(target, 1))) : degrees(Math.atan(target));
      outs.push(out("是否達需求 Z 解析度", `需求 ${g(z_req)} µm`, "", st, { ok: "符合", warn: "接近，建議加大夾角或提高解析度", ng: "不足" }[st]));
      outs.push(needTheta !== null ? out("達需求所需最小夾角", needTheta, "°")
        : out("達需求所需最小夾角", "加大夾角也不夠", "", NG, "需提高 X 解析度（縮小 FOV）"));
    }
    if (theta > 45) outs.push(out("遮蔽風險", "夾角大", "", WARN, "Z 解析度好但陰影／遮蔽變多"));
    return outs;
  },

  tri_z_range({ r, theta, rows, config, z_need }) {
    needPositive({ 像素解析度: r, 夾角: theta, ROI行數: rows });
    const fac = triFactor(theta, config), zr = (rows * r) / fac, outs = [out("Z 量測範圍", zr, "mm")];
    if (z_need > 0) {
      const st = zr >= z_need ? OK : NG;
      outs.push(out("是否涵蓋需求範圍", `需求 ${g(z_need)} mm`, "", st, st === OK ? "符合" : "範圍不足：增加 ROI 行數、縮小夾角或降低解析度"),
        out("所需 ROI 行數", Math.ceil((z_need * fac) / r), "px", null, "ROI 越小，輪廓頻率（取樣速度）越高"));
    }
    return outs;
  },

  profile_rate({ v, dy, f_max }) {
    needPositive({ 速度: v, Y間距: dy });
    const f = v / dy, outs = [out("所需輪廓頻率", f, "Hz"), out("最大曝光時間", 1e6 / f, "µs")];
    if (f_max > 0) {
      const u = f / f_max, st = u <= 0.8 ? OK : u <= 1 ? WARN : NG;
      outs.push(out("頻率使用率", u * 100, "%", st, { ok: "可行", warn: "接近上限", ng: "超過上限：降速、縮小 ROI 或放寬 Y 間距" }[st]),
        out("最高頻率下的 Y 間距", (v / f_max) * 1000, "µm"));
    }
    return outs;
  },

  occlusion({ h, theta_cam, theta_laser, width }) {
    needPositive({ 高度: h });
    const oc = h * Math.tan(radians(theta_cam)), ol = h * Math.tan(radians(theta_laser)), occ = Math.max(oc, ol);
    const outs = [out("相機遮蔽長度（看不到的區域）", oc, "mm"), out("雷射陰影長度（照不到的區域）", ol, "mm"),
      out("可量到底部的最小凹槽寬度", occ, "mm", null, "凹槽寬度需大於此值才能量到槽底")];
    if (width > 0) {
      const st = width > occ * 1.2 ? OK : width > occ ? WARN : NG;
      outs.push(out("凹槽／間隙可否量到底", `寬 ${g(width)} mm`, "", st,
        { ok: "可量測", warn: "勉強，邊緣點會缺失", ng: "會被遮蔽：縮小夾角或用雙相機／雙雷射" }[st]));
    }
    return outs;
  },

  stereo_depth({ b, f, pixel, z, dd, z_req }) {
    needPositive({ 基線: b, 焦距: f, 像素: pixel, 距離: z, 視差精度: dd });
    const fPx = f / (pixel / 1000), d = (fPx * b) / z, dz = (z ** 2 * dd) / (fPx * b);
    const outs = [out("焦距（像素單位）", fPx, "px"), out("視差 d", d, "px"), out("Z 解析度 Δz", dz * 1000, "µm"),
      out("X/Y 解析度（該距離）", (z / fPx) * 1000, "µm/px")];
    if (z_req > 0) {
      const bNeed = (z ** 2 * dd) / ((fPx * z_req) / 1000), st = dz * 1000 <= z_req ? OK : NG;
      outs.push(out("是否達需求", `需求 ${g(z_req)} µm`, "", st),
        out("達需求所需基線", bNeed, "mm", null, "基線加大 → 精度提升，但共視區變小、遮蔽增加"));
    }
    return outs;
  },

  sl_patterns({ cols, method, exp_ms, frame_ms, v, r }) {
    needPositive({ 投影欄數: cols, 每張時間: Math.max(exp_ms, frame_ms) });
    const nGray = Math.ceil(Math.log2(cols)) + 2, n = { gray: nGray, gray_ps: nGray + 4, mf: 12 }[method];
    const t = n * Math.max(exp_ms, frame_ms), outs = [out("投影圖案數", n, "張", null, "格雷碼含全亮、全暗各 1 張"), out("取像時間", t, "ms")];
    if (v > 0) {
      const mv = (v * t) / 1000;
      outs.push(out("取像期間工件移動", mv, "mm"));
      if (r > 0) {
        const px = mv / r, st = px <= 0.5 ? OK : px <= 1 ? WARN : NG;
        outs.push(out("移動量（像素）", px, "px", st, { ok: "可視為靜止", warn: "可能造成條紋錯位", ng: "工件須停止，或改用單張式（散斑／雷射）" }[st]));
      }
    }
    return outs;
  },

  fov_angle({ hfov, vfov, z, nx, ny }) {
    needPositive({ 水平視角: hfov, 距離: z });
    const w = 2 * z * Math.tan(radians(hfov) / 2), h = vfov > 0 ? 2 * z * Math.tan(radians(vfov) / 2) : 0;
    const outs = [out("視野寬度", w, "mm")];
    if (h) outs.push(out("視野高度", h, "mm"));
    if (nx > 0) outs.push(out("X 點距", w / nx, "mm"));
    if (ny > 0 && h) outs.push(out("Y 點距", h / ny, "mm"));
    return outs;
  },

  tof_range({ f_mod, phase, dist }) {
    needPositive({ 調變頻率: f_mod });
    const f = f_mod * 1e6, amb = (C_LIGHT / (2 * f)) * 1000, dPhase = ((C_LIGHT * radians(phase)) / (4 * Math.PI * f)) * 1000;
    const outs = [out("無混疊最大距離", amb, "mm", null, "超過此距離會「繞回」被誤判為近距離"), out("相位對應距離", dPhase, "mm")];
    if (dist > 0) {
      const st = dist <= amb ? OK : NG;
      outs.push(out("指定距離的飛行時間", ((2 * dist) / 1000 / C_LIGHT) * 1e9, "ns"),
        out("指定距離是否在範圍內", `${g(dist)} mm`, "", st, st === OK ? "可量測" : "超出無混疊距離：降低調變頻率或用雙頻"));
    }
    return outs;
  },

  pointcloud_size({ nx, ny, bpp, fps, hours }) {
    needPositive({ 點數X: nx, 點數Y: ny, 頻率: fps });
    const pts = nx * ny, mb = (pts * bpp) / 1e6, mbs = mb * fps;
    return [out("每幀點數", pts, "點"), out("每幀資料量", mb, "MB"),
      out("資料速率", mbs, "MB/s", mbs <= 100 ? OK : WARN, "超過 ~100 MB/s 建議 10GigE 以上"),
      out(`${g(hours)} 小時存檔量`, (mbs * hours * 3600) / 1e3, "GB")];
  },

  z_repeat_tol({ tol, sigma, ratio_ok }) {
    needPositive({ 公差: tol, 重複性: sigma });
    const pct = ((6 * sigma) / 1000 / tol) * 100, st = pct <= ratio_ok ? OK : pct <= 30 ? WARN : NG;
    return [out("6σ 佔公差比例", pct, "%", st, { ok: "感測器重複性足夠", warn: "有條件接受（10~30%）", ng: "重複性不足" }[st]),
      out("建議感測器重複性（σ）上限", ((tol * ratio_ok) / 100 / 6) * 1000, "µm")];
  },

  ai_samples({ per_cls, n_cls, rate_pct, img_per_part, daily, ok_ratio }) {
    needPositive({ 每類張數: per_cls, 類別數: n_cls, 不良率: rate_pct, 日產量: daily });
    if (rate_pct > 100) throw new ValueError("不良率不可超過 100%");
    const ng = per_cls * n_cls, parts = ng / (rate_pct / 100), days = parts / daily, st = days <= 14 ? OK : days <= 60 ? WARN : NG;
    return [out("需要的 NG 影像", ng, "張"), out("需檢查的工件數", parts, "pcs", null, "以每件 NG 只取 1 張瑕疵影像估算"),
      out("收集天數", days, "天", st, { ok: "可在合理時間內收集", warn: "收集期偏長，可先用少量樣本 + 資料增強",
        ng: "NG 太少：建議改用異常偵測（只需 OK 樣本）或人工製作／合成瑕疵" }[st]),
      out("建議 OK 影像", ng * ok_ratio, "張", null, `OK : NG ≈ ${g(ok_ratio)} : 1`),
      out("每天產生影像（全部）", daily * img_per_part, "張")];
  },

  ai_split({ total, train, val, aug }) {
    needPositive({ 總張數: total });
    if (train + val >= 100) throw new ValueError("訓練 + 驗證比例需小於 100%（需保留測試集）");
    const test = 100 - train - val, nTr = pyRound((total * train) / 100), nVa = pyRound((total * val) / 100), nTe = total - nTr - nVa;
    const st = nTe >= 100 ? OK : nTe >= 30 ? WARN : NG;
    return [out("訓練集", nTr, "張"), out("驗證集", nVa, "張"),
      out("測試集", nTe, "張", st, { ok: "", warn: "測試集偏少，指標誤差大", ng: "測試集太少，結果不可信" }[st]),
      out("測試集比例", (100 * nTe) / total, "%", null, `計畫 ${g(test)}%，依整數張數換算實際比例` + (nTe ? "" : "，請增加樣本，尚無獨立測試集")), out("增強後等效訓練張數", nTr * aug, "張", null, "增強只用於訓練集，驗證／測試集要用原始影像")];
  },

  ai_label_cost({ n, task_s, objs, review, people, hours_day }) {
    needPositive({ 張數: n, 人數: people, 每日工時: hours_day });
    const per = task_s * Math.max(objs, 1) * (1 + review / 100), hrs = (n * per) / 3600, days = hrs / (people * hours_day);
    const st = days <= 10 ? OK : days <= 30 ? WARN : NG;
    return [out("總標註工時", hrs, "人時"),
      out("所需工作天", days, "天", st, { ok: "", warn: "工期偏長，考慮增加人力或預標註", ng: "工期過長，需外包或改用較簡單的任務型式" }[st]),
      out("平均每張", per, "秒")];
  },

  ai_metrics({ tp, fp, fn, tn }) {
    if (Math.min(tp, fp, fn, tn) < 0 || tp + fp + fn + tn === 0) throw new ValueError("數量需 ≥ 0 且總數 > 0");
    const rec = tp + fn ? tp / (tp + fn) : null, prec = tp + fp ? tp / (tp + fp) : null, spec = tn + fp ? tn / (tn + fp) : null;
    const f1 = prec === null || rec === null ? null : prec + rec ? (2 * prec * rec) / (prec + rec) : 0;
    const acc = (tp + tn) / (tp + fp + fn + tn), fnr = rec === null ? null : 1 - rec, fpr = spec === null ? null : 1 - spec;
    const pct = (label, v, why, status) => (v === null ? out(label, "無法計算", "", null, why) : out(label, v * 100, "%", status ? status(v) : null));
    const noNg = "沒有 NG 樣本（TP + FN = 0）", noOk = "沒有 OK 樣本（TN + FP = 0）";
    const byFnr = (x) => (x <= 0.005 ? OK : x <= 0.02 ? WARN : NG);
    return [pct("召回率 Recall（檢出率）", rec, noNg, (x) => byFnr(1 - x)),
      pct("精確率 Precision", prec, "沒有任何判 NG 的件（TP + FP = 0）"),
      pct("F1 分數", f1, "Precision 或 Recall 無法計算"),
      out("準確率 Accuracy", acc * 100, "%", null, "不良率低時會虛高，不能單看此值"),
      pct("漏檢率 FNR（漏殺）", fnr, noNg, byFnr),
      pct("誤判率 FPR（過殺）", fpr, noOk, (x) => (x <= 0.02 ? OK : x <= 0.05 ? WARN : NG))];
  },

  iou({ ax1, ay1, ax2, ay2, bx1, by1, bx2, by2, thr }) {
    if (ax2 <= ax1 || ay2 <= ay1 || bx2 <= bx1 || by2 <= by1) throw new ValueError("框座標需 x2 > x1、y2 > y1");
    const iw = Math.max(0, Math.min(ax2, bx2) - Math.max(ax1, bx1)), ih = Math.max(0, Math.min(ay2, by2) - Math.max(ay1, by1));
    const inter = iw * ih, union = (ax2 - ax1) * (ay2 - ay1) + (bx2 - bx1) * (by2 - by1) - inter, iou = inter / union;
    const st = iou >= thr ? OK : NG;
    return [out("交集面積", inter, "px²"), out("聯集面積", union, "px²"),
      out("IoU", iou, "", st, `${st === OK ? "≥" : "<"} 門檻 ${g(thr)} → ${st === OK ? "算正確偵測（TP）" : "不算命中"}`)];
  },

  ai_validation_n({ target, conf, tested, fails }) {
    needPositive({ 目標漏檢率: target, 信心水準: conf });
    if (target >= 100) throw new ValueError("目標漏檢率須大於 0 且小於 100%");
    if (conf >= 100) throw new ValueError("信心水準需小於 100%");
    const p = target / 100, c = conf / 100, n0 = Math.ceil(Math.log(1 - c) / Math.log(1 - p));
    const outs = [out("零漏檢所需 NG 樣本數", n0, "件", null, `測 ${n0} 件 NG 全部檢出，才能以 ${g(conf)}% 信心說漏檢率 ≤ ${g(target)}%`)];
    if (tested > 0) {
      if (fails > tested) throw new ValueError("漏檢數不能大於測試數");
      const ub = upperBound(fails, tested, c), st = ub <= p ? OK : fails / tested <= p ? WARN : NG;
      outs.push(out("實測漏檢率", (fails / tested) * 100, "%"),
        out(`漏檢率上限（${g(conf)}% 信心）`, ub * 100, "%", st, { ok: "已證明達標", warn: "點估計達標，但樣本數不足以證明", ng: "未達標" }[st]));
    }
    return outs;
  },

  ai_resize({ w, h, inp, defect_px, min_px }) {
    needPositive({ 寬: w, 高: h, 模型輸入: inp, 瑕疵像素: defect_px });
    const s = inp / Math.max(w, h), after = defect_px * s, st = after >= min_px ? OK : after >= min_px / 2 ? WARN : NG;
    const outs = [out("縮放比例", s, "×"), out("縮放後影像", `${pyRound(w * s)} × ${pyRound(h * s)}`, "px"),
      out("縮放後瑕疵大小", after, "px", st, { ok: "模型看得到", warn: "偏小，偵測率可能下降", ng: "瑕疵縮到看不見：改用切圖或提高輸入尺寸" }[st])];
    if (after < min_px) {
      const n = Math.ceil(w / inp) * Math.ceil(h / inp);
      outs.push(out("改用原解析度切圖", `約 ${n} 張 ${inp}×${inp}`, "", null, "瑕疵維持原本像素數（詳見「切圖數量」工具）"));
    }
    return outs;
  },

  ai_tiles({ w, h, tile, overlap, ms, batch_ms_gain }) {
    needPositive({ 寬: w, 高: h, 切圖: tile });
    if (overlap >= tile) throw new ValueError("重疊需小於切圖大小");
    const step = tile - overlap, nx = w <= tile ? 1 : Math.ceil((w - overlap) / step), ny = h <= tile ? 1 : Math.ceil((h - overlap) / step);
    const n = nx * ny, t = n * ms * (1 - batch_ms_gain / 100);
    return [out("切圖數", `${nx} × ${ny} = ${n}`, "張"), out("每張影像推論時間", t, "ms", null, "批次推論（batch）可提升 GPU 利用率"),
      out("像素冗餘", ((n * tile * tile) / (w * h)) * 100 - 100, "%", null, "重疊造成的額外運算")];
  },

  ai_throughput({ ppm, img_per_part, t_img, pre_ms, n_cam_parallel, util }) {
    needPositive({ 產能: ppm, 每件張數: img_per_part, 推論時間: t_img, 並行串流數: n_cam_parallel, 使用率: util });
    if (pre_ms < 0) throw new ValueError("「前／後處理時間」不可為負");
    const takt = 60000 / ppm, req = (ppm / 60) * img_per_part, cap = (1000 / (t_img + pre_ms)) * n_cam_parallel;
    const devices = Math.ceil(req / ((cap * util) / 100)), u = req / cap, st = u <= util / 100 ? OK : u <= 1 ? WARN : NG;
    return [out("節拍時間", takt, "ms/件"), out("需處理影像速率", req, "張/s"), out("單一裝置處理能力", cap, "張/s"),
      out("單一裝置使用率", u * 100, "%", st, { ok: "一台足夠", warn: "超過目標使用率，尖峰可能延遲", ng: "一台不夠" }[st]),
      out("建議推論裝置數", devices, "台", null, `以 ${g(util)}% 使用率估算`)];
  },

  ai_compute({ gflops, tops, eff, params_m, prec }) {
    needPositive({ 運算量: gflops, 算力: tops, 效率: eff });
    const t = (gflops / ((tops * 1000 * eff) / 100)) * 1000;
    return [out("估算推論時間（單張）", t, "ms", null, "粗估：實際受記憶體頻寬、前後處理影響，請以實測為準"),
      out("估算吞吐上限", 1000 / t, "張/s"), out("模型權重大小", params_m * prec, "MB")];
  },
};
