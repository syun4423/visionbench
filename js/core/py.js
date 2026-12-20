// 模擬 Python 的數值行為，讓 JS 版和 Python 版輸出一字不差。

export class ValueError extends Error {}

export const OK = "ok", WARN = "warn", NG = "ng";

/** Python round()：四捨六入五成雙（銀行家捨入），digits 預設 0。 */
export function pyRound(x, digits = 0) {
  const k = 10 ** digits;
  const y = x * k;
  const r = Math.round(y);
  // 剛好在 .5 上（且乘法沒有誤差）時取偶數
  if (Math.abs(y % 1) === 0.5 && y / k === x) return (r % 2 === 0 ? r : r - 1) / k;
  return r / k;
}

/** Python 的 f"{x:.Nf}"。toFixed 依二進位精確值四捨五入，只有「精確值剛好在 .5」時和 Python 不同：
 *  toFixed 取遠離 0 的一邊，Python 取偶數。 */
export function fixed(x, d) {
  if (!Number.isFinite(x)) return x > 0 ? "inf" : x < 0 ? "-inf" : "nan";
  let s = x.toFixed(d);
  if (Math.abs(x) < 1e21) {
    const long = Math.abs(x).toFixed(Math.min(100, d + 30));      // 精確十進位展開
    const dot = long.indexOf("."), cut = dot + (d ? d + 1 : 0);
    const rest = long.slice(dot + d + 1);
    if (/^50*$/.test(rest)) {
      const kept = long.slice(0, d ? cut : dot);                  // 直接截斷的結果
      const last = +kept[kept.length - 1];
      if (last % 2 === 0) s = (x < 0 ? "-" : "") + kept;            // 截斷後已是偶數：Python 取它
    }
  }
  // Python 對 -0 與四捨五入成 0 的負數都保留負號
  if ((Object.is(x, -0) || x < 0) && !s.startsWith("-")) s = "-" + s;
  return s;
}

const group = (s) => {
  const [i, f] = s.split(".");
  const neg = i.startsWith("-");
  const g = (neg ? i.slice(1) : i).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + g + (f !== undefined ? "." + f : "");
};

/** Python 的 f"{x:.Ne}"：指數至少兩位數。 */
export function expo(x, d) {
  let s = x.toExponential(d);
  if (Object.is(x, -0)) s = "-" + s;
  return s.replace(/e([+-])(\d)$/, "e$10$2");
}

/** Python 的 f"{x:g}"／".Ng"。 */
export function gfmt(x, p = 6) {
  if (typeof x === "number" && Number.isInteger(x) && !Object.is(x, -0) && Math.abs(x) < 1e16 && String(x).length <= p) return String(x);
  if (!Number.isFinite(x)) return x > 0 ? "inf" : x < 0 ? "-inf" : "nan";
  if (x === 0) return Object.is(x, -0) ? "-0" : "0";
  const e = Math.floor(Math.log10(Math.abs(Number(x.toExponential(p - 1)))));
  let s;
  if (e < -4 || e >= p) {
    s = x.toExponential(p - 1).replace(/\.?0+e/, "e");
    s = s.replace(/e([+-])(\d)$/, "e$10$2");
  } else {
    s = fixed(x, Math.max(p - 1 - e, 0));
    if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  }
  return s;
}

/** 依格式字串模擬 Python format spec：".2f" ",.0f" ".0%" "+.1f" "g" ".3e" ".4g"。 */
export function pyFormat(x, spec) {
  const m = /^([+])?(,)?(?:\.(\d+))?([fe%g])?$/.exec(spec);
  if (!m) throw new Error("不支援的格式 " + spec);
  const [, plus, comma, prec, type] = m;
  let s;
  if (type === "%") s = fixed(x * 100, prec === undefined ? 6 : +prec) + "%";
  else if (type === "e") s = expo(x, prec === undefined ? 6 : +prec);
  else if (type === "g" || !type) s = gfmt(x, prec === undefined ? 6 : Math.max(+prec, 1));
  else s = fixed(x, +prec);
  if (comma) s = group(s.replace("%", "")) + (s.endsWith("%") ? "%" : "");
  if (plus && !s.startsWith("-")) s = "+" + s;
  return s;
}

/** registry.fmt_num：依數值大小自動選擇顯示位數。 */
export function fmtNum(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return "-";
  if (v === Infinity) return "∞";
  const a = Math.abs(v);
  if (a === 0) return "0";
  if (a >= 10000) return pyFormat(v, ",.0f");
  if (a >= 100) { const s = pyFormat(v, ",.1f"); return s.endsWith(".0") ? s.slice(0, -2) : s; }
  if (a >= 1) return fixed(v, 3).replace(/0+$/, "").replace(/\.$/, "");
  if (a >= 0.001) return fixed(v, 5).replace(/0+$/, "").replace(/\.$/, "");
  return expo(v, 3);
}

export function needPositive(kw) {
  for (const [k, v] of Object.entries(kw)) {
    if (v === null || v === undefined || !(v > 0)) throw new ValueError(`「${k}」必須大於 0`);
  }
}

export const out = (label, value, unit = "", status = null, note = "", decimals = null) => ({ label, value, unit, status, note, decimals });
export const wholePx = (x) => Math.ceil(pyRound(x, 6));

// ---- 數學函式（Python math 有、JS 沒有）
/** erf：高精度（相對誤差約 1e-16），用級數與連分式。 */
export function erf(x) {
  const ax = Math.abs(x);
  if (ax < 2.5) {
    let sum = x, term = x, n = 0;
    const x2 = x * x;
    do { n++; term *= -x2 / n; sum += term / (2 * n + 1); } while (Math.abs(term / (2 * n + 1)) > 1e-17 * Math.abs(sum) && n < 200);
    return (2 / Math.sqrt(Math.PI)) * sum;
  }
  return Math.sign(x) * (1 - erfc(ax));
}
function erfc(x) {
  // Lentz 連分式，x ≥ 2.5
  let f = x, C = x, D = 0;
  for (let n = 1; n < 300; n++) {
    const a = n / 2;
    D = x + a * D; D = 1 / D;
    C = x + a / C;
    const delta = C * D; f *= delta;
    if (Math.abs(delta - 1) < 1e-16) break;
  }
  return Math.exp(-x * x) / Math.sqrt(Math.PI) / f;
}

const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function lgamma(x) {
  if (Number.isInteger(x) && x <= 0) throw new ValueError(`expected a noninteger or positive integer, got ${pyRepr(x)}`);
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  if (Number.isInteger(x) && x <= 171) { let s = 0; for (let k = 2; k < x; k++) s += Math.log(k); return s; }
  x -= 1;
  let a = LANCZOS[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

export const radians = (d) => (d * Math.PI) / 180;
export const degrees = (r) => (r * 180) / Math.PI;
export const sum = (a) => a.reduce((s, x) => s + x, 0);

/** Python 的除法：除以 0 時丟 ZeroDivisionError（JS 會變成 Infinity） */
export class ZeroDivisionError extends Error {}
export const div = (a, b) => { if (b === 0) throw new ZeroDivisionError("division by zero"); return a / b; };
/** Python math.log：非正數丟 ValueError */
export const plog = (x, isFloat = true) => {
  if (!(x > 0)) throw new ValueError("expected a positive input" + (isFloat ? `, got ${pyRepr(x)}` : ""));
  return Math.log(x);
};
/** Python float 的 repr（最短可還原位數；指數 < -4 或 ≥ 16 時用科學記號） */
export function pyRepr(x) {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  if (x === 0) return Object.is(x, -0) ? "-0.0" : "0.0";
  const [mant, ex] = x.toExponential().split("e"), e = Number(ex);
  const neg = mant.startsWith("-"), digits = mant.replace("-", "").replace(".", "");
  let body;
  if (e < -4 || e >= 16) body = `${digits[0]}${digits.length > 1 ? "." + digits.slice(1) : ""}e${e < 0 ? "-" : "+"}${String(Math.abs(e)).padStart(2, "0")}`;
  else if (e >= digits.length - 1) body = digits + "0".repeat(e - digits.length + 1) + ".0";
  else if (e >= 0) body = digits.slice(0, e + 1) + "." + digits.slice(e + 1);
  else body = "0." + "0".repeat(-e - 1) + digits;
  return (neg ? "-" : "") + body;
}
/** Python math.ceil：無限大丟 OverflowError */
export class OverflowError extends Error {}
export const pceil = (x) => { if (!Number.isFinite(x)) throw new OverflowError("cannot convert float infinity to integer"); return Math.ceil(x); };
