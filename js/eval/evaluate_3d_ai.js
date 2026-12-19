// 3D 視覺與 AI 視覺案件評估（對應 Python mvtk/evaluate_3d_ai.py）
import { NG, OK, WARN, ValueError, div, fixed, out, pceil, plog, pyFormat, pyRound } from "../core/py.js";
import { triFactor, upperBound } from "../formulas/threed_ai.js";
import { section, worst } from "./evaluate.js";
import { AI_HARDWARE, AI_MODELS, AI_TASKS, SURFACES, TECH_3D } from "./specs_3d_ai.js";

export const ICON = { ok: "✅", warn: "⚠️", ng: "❌" };
const RANK = { ok: 0, warn: 1, ng: 2 };
const g = (x) => pyFormat(x, "g");
const r1 = (x) => Number(fixed(x, 1));
const cmpTuple = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0; };
const stableSort = (arr, key) => arr.map((x, i) => [x, i]).sort((a, b) => cmpTuple(key(a[0]), key(b[0])) || a[1] - b[1]).map(([x]) => x);

// ===================================================================== 3D
export const MOTIONS = ["輸送中連續移動", "可停止拍照", "靜止（固定工站）"];
export const THREE_D_DEFAULTS = { purpose: "高度／段差量測", size_x: 150.0, size_y: 200.0, z_range: 20.0, z_tol: 0.1, z_res_req: 0.0, xy_res: 0.1,
  motion: "輸送中連續移動", speed: 200.0, cycle_ms: 1500.0, surface: "一般漫射面（塑膠、紙箱、陶瓷）", tech_choice: "" };
export const THREE_D_LABELS = { purpose: ["檢測目的", ""], size_x: ["檢測寬度 X", "mm"], size_y: ["檢測長度 Y", "mm"], z_range: ["高度範圍", "mm"],
  z_tol: ["高度公差帶", "mm"], z_res_req: ["指定 Z 解析度", "µm"], xy_res: ["需求 XY 點距", "mm"], motion: ["工件狀態", ""],
  speed: ["移動速度", "mm/s"], cycle_ms: ["節拍時間", "ms"], surface: ["表面材質", ""], tech_choice: ["指定技術", ""] };
const SURF_ST = {
  laser: { diffuse: [OK, ""], shiny: [WARN, "亮面需調整角度或用反射型架設"], dark: [OK, "提高曝光即可"], clear: [NG, "雷射穿透／多重反射"] },
  sl: { diffuse: [OK, ""], shiny: [WARN, "反光飽和，需多曝光 HDR"], dark: [OK, ""], clear: [NG, "條紋穿透無法解碼"] },
  stereo: { diffuse: [OK, ""], shiny: [WARN, "反光區域缺點多"], dark: [OK, ""], clear: [NG, "無法匹配"] },
  tof: { diffuse: [OK, ""], shiny: [WARN, "多路徑／飽和誤差"], dark: [WARN, "回波弱、雜訊大"], clear: [NG, "不適用"] },
};
export const zNeedUm = (inp) => (inp.z_tol > 0 ? (inp.z_tol * 1000) / 10 : inp.z_res_req);

function plan3d(t, inp) {
  const width = inp.size_x * 1.1;
  let n = Math.max(1, pceil(div(width, t.fov_max)));
  if (inp.xy_res > 0) n = Math.max(n, pceil(div(width, inp.xy_res * t.points_x)));
  let per = Math.max(width / n, t.fov_min);
  if (t.key === "stereo" || t.key === "tof") per = Math.max(per, n > 1 ? (inp.size_y * 1.1) / Math.max(n, 1) : inp.size_y * 1.1, t.fov_min);
  const spacing = per / t.points_x, zEst = Math.max(per * t.z_factor * 1000, t.z_floor_um), need = zNeedUm(inp);
  const stZ = !need || zEst <= need ? OK : zEst <= need * 2 ? WARN : NG;
  const stXy = !inp.xy_res || spacing <= inp.xy_res * 1.0001 ? OK : spacing <= inp.xy_res * 2 ? WARN : NG;
  const moving = inp.motion === MOTIONS[0];
  let stM, noteM;
  if (t.motion === "scan") [stM, noteM] = inp.motion !== MOTIONS[2] ? [OK, "利用輸送移動掃描"] : [WARN, "靜止工件需加掃描移動軸"];
  else if (t.motion === "static") [stM, noteM] = moving ? [NG, "多張取像期間工件須靜止，需停線"] : [OK, "停止後取像"];
  else [stM, noteM] = [OK, "單張取像，可拍移動物"];
  const zCap = per * (t.key === "laser" ? 0.6 : t.key === "sl" ? 0.5 : 1.0);
  const stR = zCap >= inp.z_range ? OK : zCap >= inp.z_range * 0.7 ? WARN : NG;
  const sk = SURFACES[inp.surface];
  if (!sk) throw new Error("KeyError: " + inp.surface);
  const [stS, noteS] = SURF_ST[t.key][sk];
  let rate, acq;
  if (t.key === "laser") {
    const v = inp.motion !== MOTIONS[2] && inp.speed > 0 ? inp.speed : 100.0, yPitch = inp.xy_res > 0 ? inp.xy_res : spacing;
    rate = div(v, yPitch); acq = (inp.size_y / v) * 1000;
  } else { rate = 0; acq = t.acq_ms * (t.key === "sl" ? n : 1); }
  const proc = t.key === "laser" || t.key === "sl" ? 150 : 80, total = acq + proc;
  let stT = total <= inp.cycle_ms * 0.8 ? OK : total <= inp.cycle_ms ? WARN : NG;
  if (t.key === "laser" && rate > 10000) stT = worst([stT, NG]);
  else if (t.key === "laser" && rate > 4000) stT = worst([stT, WARN]);
  const sts = [stZ, stXy, stM, stR, stS, stT], st = worst(sts);
  return { t, n, per, spacing, z_est: zEst, z_cap: zCap, rate, acq, proc, total, st_z: stZ, st_xy: stXy, st_m: stM, note_m: noteM,
    st_r: stR, st_s: stS, note_s: noteS, st_t: stT, st, score: [RANK[st], sts.reduce((a, s) => a + RANK[s], 0), n] };
}

export function evaluate3d(input) {
  const inp = { ...THREE_D_DEFAULTS, ...input };
  const plans = stableSort(TECH_3D.map((t) => plan3d(t, inp)), (p) => p.score);
  let chosen = plans[0];
  if (inp.tech_choice) chosen = plans.find((p) => p.t.name === inp.tech_choice) || chosen;
  const candidates = plans.map((p) => ({ "技術": p.t.name, "台數": p.n, "單台 X 視野 mm": pyRound(p.per), "點距 µm": r1(p.spacing * 1000),
    "估計 Z 精度 µm": r1(p.z_est), "Z 精度": ICON[p.st_z], "工件狀態": ICON[p.st_m], "材質": ICON[p.st_s], "節拍": ICON[p.st_t], "綜合": ICON[p.st] }));
  const t = chosen.t, c = chosen, need = zNeedUm(inp);
  const secs = [
    section("1. 需求整理", [out("檢測範圍", `${g(inp.size_x)} × ${g(inp.size_y)} mm`, ""),
      out("高度範圍", inp.z_range, "mm", null, "含工件高低差、擺放誤差、振動"),
      out("需求 Z 解析度", need ? need : "未指定", need ? "µm" : "", null, inp.z_tol > 0 ? "公差帶 ÷ 10（10:1 規則）" : ""),
      out("需求 XY 點距", inp.xy_res ? inp.xy_res * 1000 : "未指定", inp.xy_res ? "µm" : ""), out("工件狀態", inp.motion, "")], ["z_repeat_tol"]),
    section("2. 技術選擇", [out("建議技術", t.name, "", c.st), out("原理", t.principle, ""), out("典型用途", t.uses, ""),
      out("感測器台數", c.n, "台", c.n === 1 ? OK : WARN, c.n === 1 ? "" : "多台需座標校正與資料拼接")], []),
  ];
  const resItems = [out("單台 X 視野", c.per, "mm"), out("X 點距", c.spacing * 1000, "µm", c.st_xy, c.st_xy === OK ? "" : "點距不足：增加台數或改用較小視野機種")];
  if (t.key === "laser") {
    const yPitch = inp.xy_res > 0 ? inp.xy_res : c.spacing, zPx = c.spacing / triFactor(30, "std");
    resItems.push(out("Y 點距（移動方向）", yPitch * 1000, "µm", null, "由輪廓頻率控制"), out("三角量測每像素高度（θ=30°）", zPx * 1000, "µm/px"),
      out("理論 Z 解析度（次像素 1/4）", zPx * 250, "µm"));
  }
  resItems.push(out("估計 Z 重複性", c.z_est, "µm", c.st_z, c.st_z === OK ? "經驗估算，需以樣品實測" : "精度不足：縮小單台視野（增加台數）或改用更高精度技術"));
  secs.push(section("3. 解析度與精度", resItems, ["tri_z_res", "fov_angle", "stereo_depth"]));
  const occ = t.key === "laser" || t.key === "sl" ? inp.z_range * Math.tan((30 * Math.PI) / 180) : 0;
  const rng = [out("單台可量測高度範圍（估）", c.z_cap, "mm", c.st_r, c.st_r === OK ? "" : "高度範圍不足：加大視野機種或調整安裝距離")];
  if (occ) rng.push(out("最大段差處遮蔽長度（θ=30°）", occ, "mm", occ > 1 ? WARN : OK, "段差旁會有無資料區，必要時用雙相機／雙雷射"));
  secs.push(section("4. 量測範圍與遮蔽", rng, ["tri_z_range", "occlusion"]));
  const tm = [out("工件狀態相容性", c.note_m, "", c.st_m)];
  if (t.key === "laser") {
    const stRate = c.rate <= 4000 ? OK : c.rate <= 10000 ? WARN : NG;
    tm.push(out("所需輪廓頻率", c.rate, "Hz", stRate, { ok: "一般機種可達", warn: "需縮小 ROI 的高速機種", ng: "超出典型上限：降速或放寬 Y 點距" }[stRate]),
      out("掃描一件時間", c.acq, "ms"));
  } else tm.push(out("取像時間（估）", c.acq, "ms"));
  tm.push(out("處理時間（估）", c.proc, "ms"), out("合計 vs 節拍", `${fixed(c.total, 0)} / ${g(inp.cycle_ms)} ms`, "", c.st_t));
  secs.push(section("5. 動態與節拍", tm, ["profile_rate", "sl_patterns"]));
  let pts;
  if (t.key === "laser") { const yPitch = inp.xy_res > 0 ? inp.xy_res : c.spacing; pts = t.points_x * c.n * pceil(div(inp.size_y, yPitch)); }
  else pts = t.points_x * pyRound(t.points_x * 0.8) * c.n;
  const mb = (pts * 12) / 1e6;
  secs.push(section("6. 資料量", [out("每件點數", pts, "點"), out("每件點雲（XYZ float32）", mb, "MB"),
    out("改用深度圖（uint16）", (pts * 2) / 1e6, "MB", null, "只做高度檢測時建議輸出深度圖"), out("資料速率", div(mb, inp.cycle_ms / 1000), "MB/s")], ["pointcloud_size"]));
  secs.push(section("7. 材質與風險", [out("表面材質", inp.surface, "", c.st_s, c.note_s), out("打樣重點", "用客戶實際工件確認缺點率、重複性（重複 30 次）", "")], []));
  const extra = { tech: t.key, tech_name: t.name, n: c.n, per: c.per, size_x: inp.size_x, size_y: inp.size_y, z_range: inp.z_range, spacing: c.spacing,
    z_est: c.z_est, speed: inp.speed, motion: inp.motion, rate: c.rate, occ, z_cap: c.z_cap };
  return { kind: "3d", inputs: inp, input_labels: THREE_D_LABELS, candidates, chosen: t.name, sections: secs, extra };
}

// ===================================================================== AI
export const AI_DEFAULTS = { task: "auto", n_cls: 4, rate_pct: 0.5, daily: 20000, ng_have: 100, need_size: false, img_w: 5472, img_h: 3648, defect_px: 12.0,
  model_in: 640, overlap: 64, roi_pct: 100.0, ppm: 60.0, img_per_part: 2, hw: "入門 GPU（約 100 TOPS）", model: "中型模型（約 28 GFLOPs）", infer_ms: 0.0,
  escape_pct: 0.5, overkill_pct: 2.0, conf: 95.0, people: 2, hours_day: 6.0, task_choice: "" };
export const AI_LABELS = { task: ["任務型式", ""], n_cls: ["瑕疵類別數", "類"], rate_pct: ["不良率", "%"], daily: ["日產量", "pcs"], ng_have: ["現有 NG 影像", "張"],
  need_size: ["需量測瑕疵大小", ""], img_w: ["影像寬", "px"], img_h: ["影像高", "px"], defect_px: ["最小瑕疵（原圖）", "px"], model_in: ["模型輸入", "px"],
  overlap: ["切圖重疊", "px"], roi_pct: ["檢查區域比例", "%"], ppm: ["產能", "pcs/min"], img_per_part: ["每件影像數", "張"], hw: ["推論硬體", ""],
  model: ["模型規模", ""], infer_ms: ["實測推論時間", "ms"], escape_pct: ["漏檢率上限", "%"], overkill_pct: ["過殺率上限", "%"], conf: ["驗收信心水準", "%"],
  people: ["標註人數", "人"], hours_day: ["每日標註時數", "h"], task_choice: ["指定任務", ""] };

const zeroFailN = (p, conf) => pceil(div(plog(1 - conf), plog(1 - p)));

function aiPlan(key, inp) {
  const t = AI_TASKS[key], ngNeed = t.need_ng ? t.per_cls * inp.n_cls : 30, ngShort = Math.max(0, ngNeed - inp.ng_have);
  const days = inp.rate_pct > 0 && inp.daily > 0 ? ngShort / ((inp.daily * inp.rate_pct) / 100) : Infinity;
  const okNeed = key === "ano" ? 500 : ngNeed * 3, nLabel = ngNeed + (key === "cls" ? okNeed : 0) + (key === "ano" ? okNeed : 0);
  const labelH = (nLabel * t.label_s * t.objs * 1.2) / 3600;
  const stD = days <= 14 ? OK : days <= 60 ? WARN : NG, stSize = !inp.need_size || key === "seg" ? OK : key === "det" ? WARN : NG;
  const scale = div(inp.model_in, Math.max(inp.img_w, inp.img_h));
  let stFit = OK, noteFit = "";
  if (key === "ano" && inp.n_cls > 1) [stFit, noteFit] = [WARN, `無法區分 ${inp.n_cls} 種瑕疵類別，只能判斷異常與否`];
  else if (key === "cls" && div(inp.defect_px, Math.max(inp.img_w, inp.img_h)) < 0.05) [stFit, noteFit] = [WARN, "瑕疵佔畫面比例小，整張分類容易失準，建議偵測或先裁 ROI"];
  const st = worst([stD, stSize, stFit]);
  return { key, t, ng_need: ngNeed, ng_short: ngShort, days, ok_need: okNeed, n_label: nLabel, label_h: labelH, st_d: stD, st_size: stSize,
    st_fit: stFit, note_fit: noteFit, st, score: [RANK[st], RANK[stD] + RANK[stSize] + RANK[stFit], labelH], scale };
}

export function evaluateAI(input) {
  const inp = { ...AI_DEFAULTS, ...input };
  if (inp.model_in <= 0 || inp.overlap < 0) throw new ValueError("模型輸入尺寸需 > 0、切圖重疊需 ≥ 0");
  if (inp.overlap >= inp.model_in) throw new ValueError(`切圖重疊（${inp.overlap} px）需小於模型輸入尺寸（${inp.model_in} px）`);
  const plans = stableSort(Object.keys(AI_TASKS).map((k) => aiPlan(k, inp)), (p) => p.score);
  const byKey = Object.fromEntries(plans.map((p) => [p.key, p]));
  let chosen = inp.task !== "auto" ? byKey[inp.task] : plans[0];
  if (inp.task_choice) chosen = plans.find((p) => p.t.name === inp.task_choice) || chosen;
  const candidates = plans.map((p) => ({ "任務": p.t.name, "輸出": p.t.out, "需 NG 影像": p.ng_need,
    "收集天數": p.ng_short === 0 ? "—" : p.days !== Infinity ? r1(p.days) : "∞", "標註工時 h": r1(p.label_h), "適合情境": p.t.fit,
    "資料": ICON[p.st_d], "任務限制": ICON[p.st_fit], "大小量測": ICON[p.st_size], "綜合": ICON[p.st] }));
  const c = chosen, t = chosen.t, secs = [];
  secs.push(section("1. 任務型式", [out("建議任務", t.name, "", c.st), out("輸出內容", t.out, ""), out("適合情境", t.fit, ""),
    out("任務限制", c.note_fit || "無", "", c.st_fit),
    out("瑕疵大小量測", c.key === "seg" ? "可" : c.key === "det" ? "僅框大小（粗估）" : "不可", "", c.st_size, c.st_size === OK ? "" : "需量測大小建議改用分割，或 AI 定位後以傳統演算法量測")], ["ai_samples"]));
  secs.push(section("2. 資料收集", [out("需要 NG 影像", c.ng_need, "張", null, c.key === "ano" ? "異常偵測的 NG 僅用於驗證" : `${inp.n_cls} 類 × ${t.per_cls} 張`),
    out("尚缺 NG 影像", c.ng_short, "張"),
    out("補足所需天數", c.ng_short ? c.days : 0, "天", c.st_d, { ok: "", warn: "收集期偏長：先以現有資料訓練＋增強，上線後持續回訓", ng: "NG 太少：建議異常偵測或人工製作瑕疵" }[c.st_d]),
    out("建議 OK 影像", c.ok_need, "張"), out("每天產生 NG 件數（估）", (inp.daily * inp.rate_pct) / 100, "件")], ["ai_samples", "ai_split"]));
  const daysLabel = c.label_h / Math.max(inp.people * inp.hours_day, 0.1), stL = daysLabel <= 10 ? OK : daysLabel <= 30 ? WARN : NG;
  secs.push(section("3. 標註工時", [out("需標註影像", c.n_label, "張"), out("標註工時（含 20% 複查）", c.label_h, "人時"),
    out("標註工期", daysLabel, "天", stL, `${inp.people} 人 × ${g(inp.hours_day)} h/天`)], ["ai_label_cost"]));
  const after = inp.defect_px * c.scale, minPx = t.min_px, resizeOk = after >= minPx;
  let tiles, nx, ny;
  if (resizeOk) [tiles, nx, ny] = [1, 1, 1];
  else {
    const step = inp.model_in - inp.overlap;
    nx = inp.img_w <= inp.model_in ? 1 : pceil((inp.img_w - inp.overlap) / step);
    ny = inp.img_h <= inp.model_in ? 1 : pceil((inp.img_h - inp.overlap) / step);
    tiles = Math.max(1, pceil((nx * ny * inp.roi_pct) / 100));
  }
  secs.push(section("4. 影像解析度與切圖", [out("直接縮放後瑕疵大小", after, "px", resizeOk ? OK : WARN, `${t.name}建議 ≥ ${minPx} px` + (resizeOk ? "" : "，已改用原解析度切圖")),
    out("推論方式", resizeOk ? "整張縮放" : `切圖 ${nx} × ${ny}（ROI ${g(inp.roi_pct)}% → ${tiles} 張）`, ""),
    out("每件需推論張數", tiles * inp.img_per_part, "張")], ["ai_resize", "ai_tiles"]));
  const [gflops] = AI_MODELS[inp.model], tops = AI_HARDWARE[inp.hw];
  const est = (gflops / (tops * 1000 * 0.3)) * 1000 + 3.0, tTile = inp.infer_ms > 0 ? inp.infer_ms : est;
  const nInf = tiles * inp.img_per_part, tPart = nInf * tTile + 15 * inp.img_per_part, takt = inp.ppm > 0 ? 60000 / inp.ppm : Infinity;
  const u = tPart / takt, stU = u <= 0.7 ? OK : u <= 1 ? WARN : NG, devices = Math.max(1, pceil(u / 0.7));
  secs.push(section("5. 推論效能與硬體", [out("單張推論時間", tTile, "ms", null, inp.infer_ms > 0 ? "實測值" : "依算力粗估（效率 30%），請以實測為準"),
    out("每件處理時間", tPart, "ms"), out("節拍時間", takt, "ms"),
    out("單一裝置使用率", u * 100, "%", stU, { ok: "", warn: "接近上限，尖峰可能延遲", ng: "跟不上產能：加裝置、量化加速、減少切圖" }[stU]),
    out("建議推論裝置數", devices, "台", null, `${inp.hw}／${inp.model}`)], ["ai_throughput", "ai_compute"]));
  const cf = inp.conf / 100, nNg = zeroFailN(inp.escape_pct / 100, cf), nOk = zeroFailN(inp.overkill_pct / 100, cf);
  const ngDays = inp.rate_pct > 0 ? div(nNg, (inp.daily * inp.rate_pct) / 100) : Infinity, stV = ngDays <= 30 ? OK : ngDays <= 90 ? WARN : NG;
  secs.push(section("6. 驗收樣本數", [out("驗證漏檢率所需 NG（零漏檢）", nNg, "件", null, `${g(inp.conf)}% 信心證明漏檢率 ≤ ${g(inp.escape_pct)}%`),
    out("自然累積所需天數", ngDays, "天", stV, { ok: "", warn: "累積期長：與客戶約定分階段驗收", ng: "難以達成：放寬規格或以人工製作 NG 驗證" }[stV]),
    out("驗證過殺率所需 OK（零過殺）", nOk, "件", null, `過殺率 ≤ ${g(inp.overkill_pct)}%；允許少量過殺時需更多樣本`),
    out("例：測 NG 中漏 1 件的上限", upperBound(1, nNg, cf) * 100, "%", null, `測 ${nNg} 件漏 1 件，${g(inp.conf)}% 信心上限`)], ["ai_validation_n", "ai_metrics"]));
  secs.push(section("7. 風險與建議", [out("影像穩定度", "光源、定位、對焦要先穩定，AI 不能取代好的取像", ""),
    out("資料代表性", "訓練／測試資料需涵蓋不同批次、日期、機台", ""), out("維運", "上線後監控過殺／漏殺，定期回訓（模型漂移）", "", WARN, "報價應包含回訓與維運人力")], []));
  const extra = { task: c.key, task_name: t.name, ng_need: c.ng_need, ng_have: inp.ng_have, ok_need: c.ok_need, img_w: inp.img_w, img_h: inp.img_h,
    model_in: inp.model_in, defect_px: inp.defect_px, after, nx, ny, tiles, t_tile: tTile, t_part: tPart, takt, devices, n_ng: nNg, days: c.days,
    label_h: c.label_h, resize_ok: resizeOk };
  return { kind: "ai", inputs: inp, input_labels: AI_LABELS, candidates, chosen: t.name, sections: secs, extra };
}
