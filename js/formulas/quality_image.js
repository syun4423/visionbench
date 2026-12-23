// 2D：7. 量測精度與品質、8. 光源與影像品質（對應 quality.py、image.py）
import { OK, WARN, NG, ValueError, needPositive, out, pyFormat, erf } from "../core/py.js";

function parseNumbers(text) {
  for (const sep of [",", "\n", "\t", ";", "，"]) text = text.split(sep).join(" ");
  const vals = text.split(/\s+/).filter((x) => x.trim()).map((x) => {
    const v = Number(x);
    if (!Number.isFinite(v) || !/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$|^[+-]?(inf|infinity|nan)$/i.test(x))
      throw new ValueError(`could not convert string to float: '${x}'`);
    return v;
  });
  if (vals.length < 2) throw new ValueError("請提供同一工件至少 2 筆量測值，才能計算樣本標準差。");
  return vals;
}
const normCdf = (z) => 0.5 * (1 + erf(z / Math.SQRT2));

export default {
  accuracy_rule({ tol, ratio, r, k }) {
    needPositive({ 公差帶: tol, 比例: ratio, 像素解析度: r, 次像素係數: k });
    const need = tol / ratio, theo = r * k, st = theo <= need ? OK : theo <= need * 2 ? WARN : NG;
    return [out("取樣目標（全公差帶 ÷ 比例）", need * 1000, "µm"),
      out("取樣初估（像素間距 × 係數）", theo * 1000, "µm", st,
        { ok: "符合取樣目標，仍須實測重複性", warn: "超出取樣目標，請確認選型條件", ng: "超出取樣目標，需提高解析度" }[st]),
      out("所需最大像素解析度", (need / k) * 1000, "µm/px")];
  },

  repeatability({ data, tol }) {
    const vals = parseNumbers(data), n = vals.length;
    const mean = vals.reduce((s, x) => s + x, 0) / n;
    const sd = Math.sqrt(vals.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1));
    const metric = (label,value,note="") => out(label,value,"",null,note,6);
    const outs = [out("量測次數 n", n, "次"), metric("平均值",mean),metric("最小值",Math.min(...vals)),metric("最大值",Math.max(...vals)),
      metric("實際跳動全距",Math.max(...vals)-Math.min(...vals),"本批最大值 − 最小值"), metric("樣本標準差 s",sd,"由本批讀值估計 σ"),
      metric("估計半寬 3s",3*sd,"以平均值為中心，上下各 3s"),metric("估計分布寬度 6s",6*sd)];
    if (tol > 0) {
      const p=6*sd/tol*100, band=p<=10?"≤ 10%":p<=30?"10%～30%":"> 30%";
      outs.push(out("6s 佔全公差帶",p,"%",null,"參考區間 "+band+"，驗收依約定規格",2));
    }
    return outs;
  },

  cpk({ usl, lsl, mean, sd }) {
    needPositive({ 標準差: sd });
    if (usl <= lsl) throw new ValueError("規格上限必須大於下限");
    const cp = (usl - lsl) / (6 * sd), cpu = (usl - mean) / (3 * sd), cpl = (mean - lsl) / (3 * sd), cpk = Math.min(cpu, cpl);
    const ppm = (1 - normCdf((usl - mean) / sd) + normCdf((lsl - mean) / sd)) * 1e6;
    const st = cpk >= 1.33 ? OK : cpk >= 1.0 ? WARN : NG;
    return [out("Cp（製程潛在能力）", cp, ""), out("Cpu", cpu, ""), out("Cpl", cpl, ""),
      out("Cpk（實際製程能力）", cpk, "", st, { ok: "≥ 1.33 製程能力足夠", warn: "1.0~1.33 尚可，需改善", ng: "< 1.0 能力不足" }[st]),
      out("推估不良率", ppm, "PPM")];
  },

  grr({ ev, av, tol, pv }) {
    if (ev < 0 || av < 0) throw new ValueError("標準差不可為負");
    needPositive({ 公差帶: tol });
    const grr = Math.sqrt(ev ** 2 + av ** 2), pt = ((6 * grr) / tol) * 100, st = pt <= 10 ? OK : pt <= 30 ? WARN : NG;
    const outs = [out("σ_GRR", grr, ""),
      out("%GRR（對公差，P/T）", pt, "%", st, { ok: "≤ 10% 可接受", warn: "10~30% 視應用與成本有條件接受", ng: "> 30% 量測系統不可接受" }[st])];
    if (pv > 0) {
      const tv = Math.sqrt(grr ** 2 + pv ** 2), ndc = grr > 0 ? (1.41 * pv) / grr : Infinity;
      outs.push(out("%GRR（對總變異）", (grr / tv) * 100, "%"));
      outs.push(out("ndc（可區分類別數）", ndc, "", ndc >= 5 ? OK : NG, "需 ≥ 5"));
    }
    return outs;
  },

  detection_metrics({ tp, fp, fn, tn }) {
    for (const [k, v] of Object.entries({ TP: tp, FP: fp, FN: fn, TN: tn })) if (v < 0) throw new ValueError(`${k} 不可為負`);
    const total = tp + fp + fn + tn;
    if (total === 0) throw new ValueError("總數為 0");
    const div = (a, b) => (b ? a / b : null);
    const recall = div(tp, tp + fn), prec = div(tp, tp + fp), overkill = div(fp, fp + tn), escape = div(fn, tp + fn);
    const f1 = prec === null || recall === null ? null : prec + recall ? (2 * prec * recall) / (prec + recall) : 0;
    const pct = (label, v, why, status, note = "") =>
      v === null ? out(label, "無法計算", "", null, why) : out(label, v * 100, "%", status ? status(v) : null, note);
    const noNg = "沒有 NG 樣本（TP + FN = 0）", noOk = "沒有 OK 樣本（FP + TN = 0）";
    return [
      out("總數", total, "pcs"), out("整體正確率 Accuracy", ((tp + tn) / total) * 100, "%"),
      pct("檢出率 Recall（NG 抓到比例）", recall, noNg),
      pct("漏殺率 Escape rate", escape, noNg, (x) => (x === 0 ? OK : x <= 0.001 ? WARN : NG), "NG 被判 OK：會流到客戶端"),
      pct("過殺率 Overkill rate", overkill, noOk, (x) => (x <= 0.01 ? OK : x <= 0.03 ? WARN : NG), "OK 被判 NG：浪費良品、增加複判"),
      pct("NG 判定準確率 Precision", prec, "沒有任何判 NG 的件（TP + FP = 0）"),
      f1 === null ? out("F1 score", "無法計算", "", null, "Precision 或 Recall 無法計算") : out("F1 score", f1, ""),
      out("漏殺 PPM（以總數計）", (fn / total) * 1e6, "PPM"),
    ];
  },

  exposure_equiv({ t1, n1, g1, n2, g2, light }) {
    needPositive({ 原曝光時間: t1, 原F值: n1, 新F值: n2, 光源亮度倍率: light });
    const t2 = (t1 * (n2 / n1) ** 2 * 10 ** ((g1 - g2) / 20)) / light, stops = 2 * Math.log2(n2 / n1);
    return [out("光圈變化", stops, "檔（stop）", null, "正值＝變暗"), out("新曝光時間", t2, "µs", null, "維持相同影像亮度"),
      out("曝光時間倍率", t2 / t1, "×")];
  },

  inverse_square({ e1, d1, d2 }) {
    needPositive({ 原照度: e1, 原距離: d1, 新距離: d2 });
    const e2 = e1 * (d1 / d2) ** 2;
    return [out("新照度", e2, "lx（或相對值）"), out("亮度比例", (e2 / e1) * 100, "%")];
  },

  contrast_cnr({ g_def, g_bg, noise }) {
    needPositive({ 雜訊標準差: noise });
    const diff = Math.abs(g_def - g_bg), mich = g_def + g_bg > 0 ? diff / (g_def + g_bg) : 0, cnr = diff / noise;
    const st = cnr >= 5 ? OK : cnr >= 3 ? WARN : NG;
    return [out("灰階差", diff, "GL"), out("Michelson 對比", mich * 100, "%"),
      out("對比雜訊比 CNR", cnr, "", st, { ok: "可穩定檢出", warn: "可檢出但易誤判，建議改善打光", ng: "難以穩定檢出，需重新設計光源" }[st]),
      out("建議二值化門檻（中點）", (g_def + g_bg) / 2, "GL")];
  },

  dynamic_range({ fwc, rn, adc }) {
    needPositive({ 滿井容量: fwc, 讀取雜訊: rn, ADC位元數: adc });
    const dr = fwc / rn, db = 20 * Math.log10(dr), eff = Math.log2(dr), snr = Math.sqrt(fwc), st = adc >= eff - 0.5 ? OK : WARN;
    return [out("動態範圍", dr, ": 1"), out("動態範圍", db, "dB"), out("等效位元數", eff, "bit"),
      out(`ADC ${pyFormat(adc, ".0f")} bit 灰階數`, 2 ** Math.trunc(adc), "階", st,
        st === OK ? "ADC 位元足夠" : "感測器動態範圍高於 ADC，可改用 10/12 bit 輸出"),
      out("最大訊噪比 SNR_max（散粒雜訊限制）", 20 * Math.log10(snr), "dB"), out("每灰階約對應電子數（8 bit）", fwc / 255, "e⁻/GL")];
  },
};
