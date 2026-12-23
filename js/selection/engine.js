// 以型錄規格篩選單站，再以指定站數檢查控制器與介面需求（對應 Python mvtk/selection/engine.py）
import C from "../data/constants.js";
import { div, fixed, pyFormat, pyRound } from "../core/py.js";
import { minBy, sortBy } from "../core/tuple.js";
import { chooseF } from "../eval/evaluate.js";
import { FQ_RANGES, ITEMS, TABLES, cite } from "./catalog.js";
import { EDGE, SHORT, circleFit, circleNote } from "./circle.js";

const g = (x) => pyFormat(x, "g");
const f3g = (x) => pyFormat(x, ".3g");

export const TASKS = {
  "對位定位": ["同軸", "背光", "環形"],
  "表面刮傷": ["低角度", "條形", "半球漫射"], "尺寸量測": ["背光", "同軸"], "有無／組裝": ["環形", "半球漫射"],
  "顏色辨識": ["半球漫射", "環形"], "文字辨識": ["同軸", "條形"], "條碼讀取": ["同軸", "低角度", "環形"], "連續線掃": ["線光"],
};
export const DEFAULT = { name: "金屬件外觀檢查", customer: "", task: "表面刮傷", surface: "反光金屬", width: 80.0, height: 50.0, margin: 15.0,
  defect: 0.2, px: 3.0, wd: 300.0, depth: 4.0, speed: 200.0, fps: 50.0, bits: 8, expo: 100.0, proc: 10.0, motion_px: 1.0, ratio: 10.0, subpix: 1.0, shots: 1, peak: 0.0, wait_ms: 0.0, parallel: 1, count: 1, net: "不限", bus: "不限",
  color: "不限", global_only: true, tol: 0.0, ai: "不指定", io: "不限", code: "Data Matrix", mark: "印刷", light_type: "自動", light_color: "自動",
  clearance: 0.0, light_height: 40.0, family: "工業相機", camera: "", lens: "", light: "", driver: "", controller: "", budget: 0.0 };
export const FAMILIES = { "工業相機": ["面掃相機", "線掃相機"], "套裝視覺": ["FH 相機", "智慧相機", "讀碼器"] };
export const CAM_GROUPS = Object.values(FAMILIES).flat();
export const LENSES = ["定焦鏡頭", "遠心鏡頭", "微距鏡頭", "變焦鏡頭"];
export const PIN = { ...Object.fromEntries(CAM_GROUPS.map((x) => [x, "camera"])), ...Object.fromEntries(LENSES.map((x) => [x, "lens"])),
  "控制器": "controller", "調光器": "driver", "光源": "light" };
export const LICENSE = { "傷痕抽出": "FH-UMAI1", "缺陷學習": "FH-UMLIC-08" };
export const CODE_TASK = "條碼讀取";
export const LINE_TASK = "連續線掃";

export const options = (groups) => Object.keys(ITEMS).filter((k) => groups.includes(ITEMS[k].group));
export const familyOf = (item) => Object.keys(FAMILIES).find((f) => FAMILIES[f].includes(item.group)) || "";
export const cameras = (family) => options(FAMILIES[family]);
export function routeFamily(q) {
  const found = q.camera && q.camera in ITEMS ? familyOf(ITEMS[q.camera]) : "";
  return found || q.family || "工業相機";
}
export const mounts = (lens) => (lens.mounts && lens.mounts.length ? lens.mounts : [lens.mount]);
export const diagonal = (cam) => (cam.pitch ? (Math.hypot(cam.x, cam.y || 0) * cam.pitch) / 1000 : null);
export function need(q) {
  const extra = 2 * (q.position || 0), scale = 1 + q.margin / 100;
  return [(q.width + extra) * scale, (q.height + extra) * scale];
}
const extKey = (lens, wd) => TABLES.extensions[lens.model]?.[g(wd)];
export const extension = (lens, wd) => extKey(lens, wd) || null;
export const lensFormat = (model) => ({ 6: "2/3″", 20: "1″", 24: "1.1″" })[ITEMS[model].mp];

export function field(cam, lens, wd) {
  if (cam.field) {
    let [a, b, x1, x2, y1, y2, u, v] = FQ_RANGES[cam.field];
    if (cam.x === 928) [y1, y2] = [u, v];
    const t = Math.max(0, Math.min(1, (wd - a) / (b - a)));
    return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, null, "FQ2 p.20 視野端點內插，另留 ±10% 視野公差"];
  }
  if (!cam.pitch) return [0, 0, null, "缺少有效感測尺寸，依 FQ2 p.30 實測"];
  let mag, basis;
  if (lens.mag) {
    mag = lens.mag;
    basis = !lens.zoom ? "型錄固定倍率" : `變焦設定 ${f3g(mag)}×（範圍 ${g(lens.zoom[0])}–${g(lens.zoom[1])}×）`;
  } else if (lens.magrange) {
    const [near, far] = lens.wdrange, [m1, m2] = lens.magrange;
    const a = div(1 / m2 - 1 / m1, far - near), inv = 1 / m1 + a * (wd - near);
    if (inv <= 0) return [0, 0, null, "WD 超出可換算範圍"];
    mag = 1 / inv;
    const lo = Math.min(near, far), hi = Math.max(near, far);
    basis = wd >= lo - 1e-9 && wd <= hi + 1e-9
      ? `${lens.doc} 型錄兩端倍率 ${g(m1)}×@${g(near)} mm、${g(m2)}×@${g(far)} mm 內插，型錄倍率位數有限，需實測視野`
      : `${lens.doc} 型錄倍率只對應 ${g(lo)}–${g(hi)} mm，WD ${g(wd)} mm 為外推估算，依據不足，須實測對焦與視野`;
  } else {
    const f = lens.focal;
    if (!f || wd <= f) return [0, 0, null, "缺少相容鏡頭或 WD 不足"];
    const key = g(wd);
    let row = TABLES.wd[lens.model]?.[key], text = TABLES.wd_text[lens.model]?.[key];
    const ext = extension(lens, wd);
    if (ext) { row = ext.slice(1); text = TABLES.extensions_text[lens.model][key].slice(1); }
    if (row) {
      mag = row[0];
      const model = lens.model;
      basis = `Computar p.${TABLES.lens_page[model]} 倍率 ${g(mag)}×，${lensFormat(model)} 標準表 ${text[1]} × ${text[2]} mm，按有效像面換算`;
    } else {
      mag = f / (wd - f);
      basis = "薄透鏡近似，需核對主平面、畸變及實際視野";
    }
  }
  const k = div(cam.pitch / 1000, mag);
  return [cam.x * k, (cam.y || 0) * k, mag, basis];
}

/** 倍率對應距離以外的 WD：回傳待確認說明，否則 null */
export function magWarn(lens, wd) {
  if (!lens?.magrange || !lens.wdrange) return null;
  const [a, b] = lens.wdrange, lo = Math.min(a, b), hi = Math.max(a, b);
  return wd < lo - 1e-9 || wd > hi + 1e-9 ? `WD 超出型錄倍率對應距離 ${g(lo)}–${g(hi)} mm，倍率為外推，須實測對焦與視野` : null;
}

export function lensChecks(cam, lens, wd) {
  const bad = [];
  if (!mounts(lens).includes(cam.mount)) bad.push(`接口 ${cam.mount} 與 ${mounts(lens).join("／")} 不同，無法直裝`);
  if (wd < (lens.minwd || 0) && !extension(lens, wd)) bad.push(`WD 小於最近對焦 ${g(lens.minwd)} mm`);
  if (lens.maxwd && wd > lens.maxwd) bad.push(`WD 超過型錄對焦範圍 ${g(lens.maxwd)} mm`);
  // 只有倍率對應距離、沒有完整對焦上下限的鏡頭：端點外不一定無法對焦，但倍率是外推，列為待確認（見 magWarn）
  if (lens.fixedwd && wd !== lens.fixedwd) bad.push(`${lens.group === "遠心鏡頭" ? "遠心鏡" : "此鏡頭"}指定 WD ${g(lens.fixedwd)} mm`);
  const d = diagonal(cam);
  if (d && lens.circle && circleFit(d, lens.circle) === SHORT) bad.push(circleNote(d, lens.circle));
  return bad;
}

function zoomSetting(q, cam, lens) {
  const [w, h] = need(q), [lo, hi] = lens.zoom, k = cam.pitch / 1000;
  const fit = Math.min(div(cam.x * k, w), cam.group !== "線掃相機" && cam.y ? div(cam.y * k, h) : Infinity);
  return { ...lens, mag: Math.max(lo, Math.min(hi, fit)) };
}

function controller(q, cam, cables) {
  const module = q.ai, controllers = options(["控制器"]).map((k) => ITEMS[k]);
  const faults = (c) => {
    const issues = [];
    if (c.ports < cables) issues.push(`控制器僅有 ${c.ports} 埠，取像需 ${cables} 埠`);
    if (cam.model.endsWith("12") && q.count > 4) issues.push("FH p.27 此型號每台控制器限接四台");
    if (module !== "不指定" && !c.ai.includes(module)) issues.push("控制器不支援指定 AI 功能");
    if (c.model.startsWith("FH-L") && cam.x > 720) issues.push("Lite 限 30／40 萬畫素");
    return issues;
  };
  const chosen = ITEMS[q.controller] || minBy(controllers, (c) => [faults(c).length, c.ports, c.ai.length, c.model.startsWith("FH-L")]);
  return [chosen, faults(chosen)];
}

function optical(q, cam, lens) {
  const line = cam.group === "線掃相機", bad = [], warn = [];
  const [w, h] = need(q);
  if (cam.field) {
    const [lo, hi] = FQ_RANGES[cam.field];
    if (!(lo <= q.wd && q.wd <= hi)) bad.push(`WD 超出 ${lo}–${hi} mm`);
    const a = q.wd - q.depth / 2, b = q.wd + q.depth / 2;
    if (!(lo <= a && a <= b && b <= hi)) bad.push("高度變化超出架設距離");
    if (lens) bad.push("內建鏡頭無法換裝");
  } else if (cam.mount === "自動對焦") {
    if (lens) bad.push("已含鏡頭模組");
    warn.push("按 p.32 模組光學圖確認對焦範圍");
  } else if (lens) {
    bad.push(...lensChecks(cam, lens, q.wd));
    const mw = magWarn(lens, q.wd); if (mw) warn.push(mw);
    const d = diagonal(cam);
    if (d && lens.circle && circleFit(d, lens.circle) === EDGE) warn.push(circleNote(d, lens.circle));
    if (d && !lens.circle) warn.push(`${lens.doc} 未標示此型號像圈，需向原廠確認可涵蓋 ${fixed(d, 1)} mm`);
    if (cam.pitch && lens.px && cam.pitch < lens.px - 0.05) warn.push(`像素 ${g(cam.pitch)} µm 小於鏡頭對應 ${g(lens.px)} µm，解像力可能不足，需查 MTF`);
    if (cam.mount !== lens.mount && mounts(lens).includes(cam.mount)) warn.push(`訂購時指定 ${cam.mount} 接口版本`);
    if (lens.zoom && cam.pitch) {
      lens = zoomSetting(q, cam, lens);
      warn.push(`變焦設定約 ${f3g(lens.mag)}×，現場依實際視野微調`);
    }
  } else warn.push(`需另外選配 ${cam.mount} 接口鏡頭`);
  const optic = cam.field || cam.mount === "自動對焦" ? cam : lens || {};
  const [x, y, m, basis] = field(cam, optic, q.wd);
  const stats = {};
  let ext;
  if (lens && (ext = extension(lens, q.wd))) {
    stats.extension = ext[0];
    warn.push(`低於裸鏡最近對焦距離，依視野表加 ${g(ext[0])} mm 接圈，確認光量及機構干涉`);
  }
  let score = 1000;
  if (x) {
    let [low, high] = cam.field ? [0.9, 1.1] : [1, 1];
    if (cam.field) {
      const nearF = field(cam, optic, q.wd - q.depth / 2), farF = field(cam, optic, q.wd + q.depth / 2);
      low *= nearF[0] / x;
      high *= farF[0] / x;
    }
    if (x * low < w || (!line && y * low < h)) bad.push(`視野不足，至少需 ${fixed(w, 1)}` + (line ? "" : ` × ${fixed(h, 1)}`) + " mm");
    const res = Math.max(x / cam.x, line ? 0 : y / cam.y) * high;
    const pixels = div(q.defect, res);
    if (pixels + 1e-9 < q.px) bad.push(`最小特徵僅 ${fixed(pixels, 2)} px，需求 ${g(q.px)} px`);
    const ratio = q.ratio ?? 10.0;
    if (q.tol && res > q.tol / ratio) {
      warn.push(`未達公差帶 1/${g(ratio)} 的取樣目標，需驗證量測能力`);
      if (res * (q.subpix ?? 1) > q.tol / ratio) warn.push("計入次像素仍未達取樣目標");
    }
    const blur = q.motion_px ?? 1.0, spacing = Math.min(x / cam.x, !line ? y / cam.y : Infinity) * low;
    if ((q.speed * q.expo) / 1e6 > spacing * blur + 1e-12) bad.push(`估計位移超過 ${g(blur)} px，請縮短曝光或減速`);
    Object.assign(stats, { fov_x: x, fov_y: y, res, pixels, mag: m, exp_limit: q.speed ? (1e6 * spacing * blur) / q.speed : null });
    score = Math.abs(div(x, w) - 1) + (line ? 0 : Math.abs(div(y, h) - 1));
  } else {
    warn.push(basis);
    if (div(cam.x * q.defect, w) < q.px) bad.push("即使剛好覆蓋需求寬度，水平像素仍不足");
  }
  if (lens && lens.mp && !line && cam.x * cam.y > lens.mp * 1.05e6) warn.push("相機像素數高於鏡頭標稱級距，需查 MTF");
  if (m && lens && lens.fmin && cam.mount !== "自動對焦") {
    const [f, dof, airy] = chooseF(m, cam.pitch, q.coc ?? 2, q.wl ?? 550, q.depth);
    Object.assign(stats, { stop: f, dof, airy });
    if (!(lens.fmin <= f && f <= lens.fmax)) warn.push("建議光圈超出鏡頭範圍，需調整");
    if (dof < q.depth || airy > 3) bad.push("景深與繞射無法同時滿足估算門檻");
    else if (airy > 2) warn.push("繞射斑大於 2 px，請實測清晰度");
  } else if (q.depth) warn.push("工作距離範圍不等於景深，需測最高及最低工件");
  return { bad, warn, stats, basis, fit: score, lens: lens ? lens.model : "" };
}

export function assessOptics(q, cam, lenses) {
  const rank = (r) => [r.bad.length > 0, r.bad.length, Object.keys(r.stats).length === 0, r.warn.length, r.fit];
  let choices;
  if (q.lens) choices = [ITEMS[q.lens]];
  else if (cam.mount === "內建" || cam.mount === "自動對焦") choices = [null];
  else { choices = lenses.filter((l) => !lensChecks(cam, l, q.wd).length); if (!choices.length) choices = [null]; }
  return minBy(choices.map((l) => optical(q, cam, l)), rank);
}

export function assess(q, cam, lenses) {
  const optics = assessOptics(q, cam, lenses), hw = hardware(q, cam, optics);
  return { ...optics, ...hw, bad: [...optics.bad, ...hw.bad], warn: [...optics.warn, ...hw.warn] };
}

export function hardware(q, cam, optics) {
  const bad = [], warn = [], s = { ...optics.stats };
  const r = { bad, warn, stats: s, basis: optics.basis };
  const grp = cam.group, line = grp === "線掃相機", fh = grp === "FH 相機", pc = cam.doc === "SENTECH", code = q.task === CODE_TASK;
  let ctrl = {};
  if ((q.task === LINE_TASK && !line) || (line && q.task !== LINE_TASK)) bad.push("案件與掃描方式不同");
  if (grp === "讀碼器" && !code) bad.push("讀碼器不適用一般影像檢查");
  if (cam.kind === "文字辨識" && q.task !== "文字辨識") bad.push("文字辨識專用");
  if (cam.doc === "FQ2") {
    if (code && !["多碼讀取", "二維讀碼", "檢查＋讀碼"].includes(cam.kind)) bad.push("未支援所選讀碼功能");
    if (q.task === "文字辨識" && !["文字辨識", "檢查＋讀碼"].includes(cam.kind)) bad.push("需支援 OCR");
    if (q.io !== "不限" && cam.io !== q.io) bad.push("NPN／PNP 需求不符");
    if (q.task === "表面刮傷") warn.push("需打樣驗證演算法能否區分紋理與刮傷");
  }
  if (code) {
    if (pc) warn.push("PC 方案需另備相符的解碼軟體與授權");
    else if (cam.doc === "FHV7") r.basis += "。讀碼項目見 FHV7 p.28";
    if ((q.code === "Code 128" || q.code === "Code 39") && cam.kind === "二維讀碼") bad.push("二維讀碼器不支援一維碼");
    if (q.mark === "DPM" && cam.kind === "多碼讀取") warn.push("直接打標優先驗證 CR2 或 S4");
    if (q.mark === "DPM" && !["Data Matrix", "QR Code"].includes(q.code)) warn.push("須先核對直接打標的碼種支援");
    warn.push("需驗證靜區、對比、傾角與連續讀取率");
  }
  if (q.ai !== "不指定" && !fh) bad.push("指定 FH AI 工具需搭配 FH");
  if (q.controller && !fh) bad.push("指定 FH 控制器需搭配 FH 相機");
  if (fh) {
    const dual = Boolean(cam.dual_ms && Math.max(q.fps, q.peak ?? 0) * cam.single_ms > 1000), cables = q.count * (dual ? 2 : 1);
    let issues;
    [ctrl, issues] = controller(q, cam, cables);
    r.cables = cables;
    r.basis += `。FH p.28 採${dual ? "雙" : "單"}線高速模式，共需 ${cables} 埠，線長上限 5 m`;
    bad.push(...issues);
    warn.push("FH p.26 預定停產，確認庫存及替代型號");
    if (q.ai === "傷痕抽出") warn.push("FH-UMAI1 需 Ver.6.40 以上");
  }
  if (q.net !== "不限") {
    if (pc) warn.push(`PC 端另確認 ${q.net} 通訊實作`);
    else if (!((Object.keys(ctrl).length ? ctrl : cam).net || []).includes(q.net)) bad.push("未確認支援指定通訊，排除自動推薦");
  }
  const linkMode = q.bus?.startsWith("Camera Link ");
  if (q.bus !== "不限" && (linkMode ? "Camera Link" : q.bus) !== cam.bus) bad.push("取像介面不符");
  else if (linkMode) warn.unshift(`型錄僅標明 Camera Link，請核對相機與擷取卡是否支援 ${q.bus}（估算上限 ${C.interfaces[q.bus]} MB/s）`);
  if (q.global_only && cam.shutter === "捲簾") bad.push("快門不符");
  if (q.global_only && !cam.shutter && !line) warn.push("需核對快門種類");
  if ((q.color !== "不限" && cam.color !== q.color) || (q.task === "顏色辨識" && cam.color !== "彩色")) bad.push("色彩需求不符");
  let rate = Math.max(q.fps, q.peak ?? 0);
  if (line) {
    if (!s.res) warn.push("以目標寬度估算行頻，需確認鏡頭視野");
    const res = "res" in s ? s.res : need(q)[0] / cam.x;
    if (!q.speed) bad.push("需指定線掃移動速度");
    rate = div(q.speed, res);
    s.line_rate = rate / 1000;
    if (rate > cam.khz * 1000) bad.push(`所需 ${fixed(rate / 1000, 2)} kHz 超出 ${cam.khz} kHz`);
    warn.push("確認編碼器分頻、有效線長及行觸發");
  } else {
    if (!cam.fps) warn.push("缺少保證幀率，需實測處理時間");
    else if (rate > cam.fps) bad.push(`取像上限 ${g(cam.fps)} < ${g(rate)} fps`);
    if (q.peak && q.peak < q.fps) bad.push("連拍峰值不可低於平均需求");
  }
  const shots = line ? 1 : q.shots ?? 1;
  const budget = line ? (q.speed ? (1000 * q.height) / q.speed : 0) : q.fps ? (1000 * shots) / q.fps : 0;
  const lanes = q.parallel ?? 1, processing = (shots * q.proc) / lanes, wait = q.wait_ms ?? 0;
  Object.assign(s, { budget_ms: budget, process_ms: processing, wait_ms: wait });
  if (budget && processing + wait > budget + 1e-9) bad.push(`單路處理時間超過節拍，處理及等待 ${fixed(processing + wait, 2)} ms > ${fixed(budget, 2)} ms`);
  if (lanes > 1) warn.push("按理想並行吞吐量估算，請核對緩衝及單件延遲");
  if (q.count > 1 && processing * q.count + wait > budget) warn.push("多視點共用處理器可能超時，請核對並行能力");
  if (q.expo * rate > 1e6) bad.push("曝光時間超過取像週期");
  let cap;
  if (pc) {
    const mb = (cam.x * (cam.y ?? 1) * rate * q.bits) / 8e6;
    s.mb = mb;
    cap = { USB3: 400, GigE: 110, "Camera Link": 850 }[cam.bus];
    if (linkMode && cam.bus === "Camera Link") cap = C.interfaces[q.bus] ?? cap;
    if (mb > cap) bad.push(`每路 ${fixed(mb, 1)} MB/s 超過估計預算 ${cap} MB/s`);
    if (q.count > 1) warn.push(`共用主機需核對 ${fixed(mb * q.count, 1)} MB/s 總吞吐量`);
  }
  let capture = budget;
  if (!line) {
    const transferMs = pc ? div(cam.x * cam.y * q.bits / 8000, cap) : 0;
    capture = shots * (q.expo / 1000 + transferMs);
  }
  s.station_ms = (line || q.pipeline ? Math.max(capture, processing) : capture + processing) + wait;
  if (budget && s.station_ms > budget + 1e-9 && processing + wait <= budget) warn.push("估計整站耗時超過節拍，請複核傳輸重疊與等待時間");
  if (cam.lamp && !["多色", "白"].includes(cam.lamp) && q.task === "顏色辨識") bad.push("內建光色不適用彩色辨識");
  Object.assign(r, { model: cam.model, route: line ? "PC 線掃" : pc ? "PC 面掃" : cam.doc, controller: ctrl.model || "", source: cite(cam) });
  return r;
}

/** 比對型錄並排序。只比同一條選型路線的相機；models 可限定只評估部分型號。 */
export function evaluate(q, models = null) {
  const lenses = options(LENSES).map((k) => ITEMS[k]), family = routeFamily(q), out = [];
  for (const k of models === null ? cameras(family) : models) {
    const cam = ITEMS[k];
    if (familyOf(cam) !== family) continue;
    if (k !== q.camera) {
      if ((cam.group === "線掃相機") !== (q.task === LINE_TASK)) continue;
      if (cam.group === "讀碼器" && q.task !== CODE_TASK) continue;
    }
    out.push(assess(q, cam, lenses));
  }
  return sortBy(out, (r) => [q.camera ? r.model !== q.camera : false, r.bad.length > 0, r.bad.length, !r.stats.res, r.warn.length, r.fit, ITEMS[r.model].x, r.model]);
}

// 僅合併相同規格的別名，保留傳輸速率及 Camera Link 模式。
export function busOf(iface) {
  if (iface === "GigE Vision (1 Gbps)") return "GigE";
  if (iface === "USB3 Vision (5 Gbps)") return "USB3";
  return iface || "不限";
}
export const BUS_OPTIONS = [...new Set(["不限", "USB3", "GigE", "Camera Link", ...Object.keys(C.interfaces).map(busOf)])];

export function fromArea(base, linear = false) {
  const carry = { bus: busOf(base.interface), ...(base.wl ? { wl: base.wl } : {}), ...(base.k_coc ? { coc: base.k_coc } : {}) };
  const q = { ...DEFAULT, ...carry, wd: base.wd, margin: base.margin, defect: base.defect, px: base.ppd, depth: base.dof_req, speed: base.speed, bits: base.bits, proc: base.proc_ms };
  if (linear) Object.assign(q, { width: base.width, height: base.frame_len, task: LINE_TASK });
  else Object.assign(q, { width: base.obj_l, height: base.obj_w, motion_px: base.blur, ratio: base.ratio, subpix: base.subpix, wait_ms: base.move_ms, pipeline: base.pipeline, tol: base.tol, global_only: base.global_only, task: base.tol > 0 ? "尺寸量測" : "表面刮傷",
    fps: base.ppm / 60, expo: !base.speed ? base.exposure_static : q.expo });
  return q;
}

export const SPLIT_OVERLAP = 5.0;
export const FIXED_REASONS = ["快門不符", "色彩需求不符", "案件與掃描方式不同", "讀碼器不適用", "文字辨識專用", "未支援所選讀碼功能",
  "需支援 OCR", "NPN／PNP", "指定 FH", "未確認支援指定通訊", "取像介面不符", "內建光色不適用", "內建鏡頭無法換裝", "已含鏡頭模組", "控制器僅有",
  "FH p.27", "控制器不支援", "Lite 限"];
export const AREA_RATE_REASONS = ["取像上限", "單路處理時間超過節拍", "曝光時間超過取像週期", "每路 "];

export const verified = (r) => !r.bad.length && r.stats.pixels != null;

function candidates(q, results) {
  const fixedR = [...FIXED_REASONS, ...(q.task === LINE_TASK ? [] : AREA_RATE_REASONS)];
  return results.filter((r) => !r.bad.some((b) => fixedR.some((p) => b.startsWith(p)))).map((r) => r.model);
}

function canResolve(q, cam) {
  if (!(cam.field || cam.pitch)) return false;
  const [w, h] = need(q);
  const perPx = cam.group === "線掃相機" || !cam.y ? w / cam.x : Math.max(w / cam.x, h / cam.y);
  return div(q.defect, perPx) >= q.px;
}

function search(q, changes, models, keepWd = true) {
  const pool = models.filter((m) => canResolve({ ...q, ...changes }, ITEMS[m]));
  if (!pool.length) return [null, changes];
  const base = q.wd, step = Math.max(25, pyRound((base * 0.05) / 5) * 5);
  const steps = keepWd ? [0] : [];
  for (let d = step; d <= Math.trunc(base * 0.4); d += step) steps.push(d, -d);
  for (const d of steps) {
    const trial = { ...q, ...changes, wd: base + d };
    if (trial.wd <= 0) continue;
    const hit = evaluate(trial, pool).find(verified);
    if (hit) return [hit, d ? { ...changes, wd: base + d } : { ...changes }];
  }
  return [null, changes];
}

function describe(q, hit, changes, head) {
  const parts = [head];
  if ((changes.wd ?? q.wd) !== q.wd) parts.push(`工作距離改為 ${g(changes.wd)} mm`);
  const kit = hit.model + (hit.lens ? ` + ${hit.lens}` : "");
  return parts.filter(Boolean).join("，") + `：${kit}（瑕疵 ${fixed(hit.stats.pixels, 2)} px）`;
}

/** 沒有單台方案通過時，試算常見的調整，只回傳改了之後確實能通過的建議。 */
export function alternatives(q, results = null) {
  if (q.camera || q.task === CODE_TASK) return [];
  results = results === null ? evaluate(q) : results;
  if (results.some((r) => !r.bad.length)) return [];
  const models = candidates(q, results);
  if (!models.length) return [];
  const out = [];
  const add = (kind, hit, changes, head) => out.push({ kind, changes, model: hit.model, lens: hit.lens, text: describe(q, hit, changes, head) });
  let [hit, changes] = search(q, {}, models, false);
  if (hit) add("wd", hit, changes, "");
  const key = q.task === LINE_TASK || q.width >= q.height ? "width" : "height", side = key === "width" ? "寬" : "高";
  for (const n of [2, 3, 4]) {
    const part = pyRound((q[key] + (n - 1) * SPLIT_OVERLAP) / n, 1);
    [hit, changes] = search(q, { [key]: part, count: q.count * n }, models);
    if (hit) {
      const zone = `每區${side} ${g(part)} mm，含 ${g(SPLIT_OVERLAP)} mm 重疊`;
      add("split", hit, changes, q.count > 1 ? `每個視點分成 ${n} 區拼接（${zone}），${q.count} 個視點共 ${q.count * n} 台` : `分成 ${n} 區拼接（${zone}，共 ${n} 台）`);
      break;
    }
  }
  for (const ratio of [0.9, 0.8]) {
    const px = pyRound(q.px * ratio, 1);
    [hit, changes] = search(q, { px }, models);
    if (hit) { add("px", hit, changes, `瑕疵涵蓋放寬到 ${g(px)} px（原 ${g(q.px)} px，低對比瑕疵不建議）`); break; }
  }
  return out;
}

export function driverOptions(lamp) {
  const model = lamp.ctrl;
  return model.endsWith("-1CH") ? [model, model.replace("-1CH", "-2CH")] : [model];
}

export function lighting(q, r) {
  let prefs = TASKS[q.task];
  if (q.surface === "透明" && ![LINE_TASK, CODE_TASK, "顏色辨識"].includes(q.task)) prefs = ["背光", "條形"];
  else if (q.surface === "鏡面" && ![LINE_TASK, "尺寸量測"].includes(q.task)) prefs = ["同軸", "半球漫射", "低角度"];
  if (q.surface === "曲面" && ![LINE_TASK, "尺寸量測"].includes(q.task)) prefs = ["半球漫射", "環形"];
  const kind = q.light_type === "自動" ? prefs[0] : q.light_type, color = q.light_color !== "自動" ? q.light_color : "白";
  const [w, h] = need(q), lamps = options(["光源"]).map((k) => ITEMS[k]);
  const target = (l) => (l.kind === "條形" || l.kind === "線光" ? w : Math.max(w, h));
  const lamp = ITEMS[q.light] || minBy(lamps, (l) => [l.kind !== kind, l.color !== color, l.size < target(l), Math.abs(l.size - target(l))]);
  const driver = ITEMS[q.driver || lamp.ctrl];
  const bad = [], warn = [];
  if (!driverOptions(lamp).includes(driver.model)) bad.push("調光器不在此光源已核對的配對清單");
  if (driver.channels && driver.watts / driver.channels < lamp.watts) bad.push("單路功率不足");
  if (lamp.size < target(lamp)) warn.push("光源名目尺寸偏小，需確認均勻照射範圍");
  if (lamp.kind !== kind || lamp.color !== color) warn.push("光源種類或光色與預選不同");
  if (q.clearance && lamp.size > q.clearance) bad.push("光源名目尺寸超出安裝空間");
  if (lamp.kind !== "背光" && q.light_height >= q.wd) warn.push("光源高度達鏡頭位置，請核對空間干涉");
  if (q.task === "顏色辨識" && lamp.color !== "白") warn.push("需驗證光譜與顏色重現");
  if (ITEMS[r.model].lamp || ITEMS[r.model].doc === "FQ2") warn.push("確認內建光是否足夠，外部光源為選配");
  return { light: lamp.model, driver: driver.model, bad, warn, prefs: [...prefs] };
}

export function plan(q, r) {
  const light = lighting(q, r);
  return { ...r, light: light.light, driver: light.driver, prefs: light.prefs, bad: [...r.bad, ...light.bad], warn: [...r.warn, ...light.warn] };
}
