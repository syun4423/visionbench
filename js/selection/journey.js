// 需求、推薦和手選設備共用的交接規則（對應 Python mvtk/selection/journey.py）
import { S, go } from "../core/session.js";
import { ITEMS } from "./catalog.js";
import { DEFAULT, LINE_TASK, PIN, evaluate, plan } from "./engine.js";
import { PLATFORMS } from "./guide.js";
import { taskForCamera } from "./workspace.js";
import { checked } from "./bench.js";
import { equipment, versions } from "./projects.js";

export const fromQuick = (i, wd, exposure, task) => ({ ...DEFAULT, name: "實務速算", task, width: i.width, height: i.height,
  motion_px: i.motion_px, subpix: i.subpixel || 1.0, shots: i.shots, position: i.position,
  margin: i.margin, defect: i.defect, px: i.defect_px, wd, depth: i.height_var, speed: i.speed, fps: (i.ppm * i.shots) / 60,
  proc: i.process_ms / i.shots, expo: exposure * 1000, tol: 2 * i.tolerance });

export const brandOf = (model) => (ITEMS[model].group === "讀碼器" ? "FQ-CR" : ITEMS[model].doc);

/** 每個品牌取最佳一案：[[brand, q, plan], ...] */
export function candidates(base) {
  const seen = new Set(), out = [];
  for (const family of Object.keys(PLATFORMS)) {
    if (family === "套裝視覺" && base.task === LINE_TASK) continue;
    const q = { ...base, family, camera: "", lens: "", controller: "", light: "", driver: "", bus: family === "工業相機" && base.bus !== "FH" ? (base.bus || "不限") : "不限" };
    for (const result of evaluate(q)) {
      if (result.bad.includes("取像介面不符")) continue;
      const brand = brandOf(result.model);
      if (seen.has(brand)) continue;
      seen.add(brand);
      out.push([brand, q, plan(q, result)]);
    }
  }
  return out;
}

export function startGuide(brand, selected, q = null, selectedRows = []) {
  const family = brand === "SENTECH" ? "工業相機" : "套裝視覺";
  const platform = Object.keys(PLATFORMS[family]).find((k) => k.startsWith(brand + " "));
  const steps = PLATFORMS[family][platform]();
  const picks = {};
  for (const [model, qty] of Object.entries(selected))
    for (const st of steps) if (model && model in st.pool()) { (picks[st.title] ||= {})[model] = qty; break; }
  let extras = [];
  if (q) {
    const included = new Set(Object.values(picks).flatMap((x) => Object.keys(x)));
    extras = selectedRows.filter((r) => !included.has(r["型號"]));
  }
  S.set("guide_seed", [platform, picks, q, extras]);
  go(family === "工業相機" ? "guide_pc" : "guide_kit");
}

export function guideRequest(base, family, steps, picks) {
  const q = { ...base, family, camera: "", controller: "", light: "", driver: "", lens: "" };
  for (const st of steps) {
    const ch = picks[st.title] || {};
    if (!Object.keys(ch).length || !st.role) continue;
    if (Object.keys(ch).length !== 1) return null;
    const [m, count] = Object.entries(ch)[0];
    if (PIN[ITEMS[m].group] !== st.role) return null;
    if (st.role === "camera") {
      if (count > 64) return null;
      taskForCamera(q, m);
      q.count = count;
    } else q[st.role] = m;
  }
  return q.camera ? q : null;
}

export const ROLE_NAMES = { model: "主體", lens: "鏡頭", controller: "控制器", light: "光源", driver: "調光器" };

/** 說明這份清單為什麼只能存成未驗算 */
export function unverifiedReason(q, base, r = null, models = new Set()) {
  if (!q) return "主設備無法自動驗算：同一步選了多個型號、型號未建規格，或台數超過 64";
  if (!base) return "沒有帶入案件需求，只能列設備清單；要試算請從案件選型或方案評估帶入";
  if (q.task !== base.task) return `所選設備適用「${q.task}」，與原案「${base.task}」不同`;
  const gaps = [];
  for (const [k, label] of Object.entries(ROLE_NAMES)) {
    if (r && r[k] && !models.has(r[k])) {
      const picked = [...models].filter((m) => ITEMS[m]?.group === ITEMS[r[k]].group).sort().join("、");
      gaps.push(`驗算用的${label}是 ${r[k]}，` + (picked ? `清單選的是 ${picked}` : `清單沒有選${label}`));
    }
  }
  return gaps.length ? gaps.join("；") + "。請改選相同型號，或把清單帶入方案評估重新驗算" : "";
}

export function guideDraft(q, rows, issues, base, why = "") {
  let r = null;
  const models = new Set(rows.map((v) => v["型號"]));
  if (q && base && q.task === base.task && !why) {
    r = checked(q, evaluate(q, [q.camera])[0]);
    const counts = Object.fromEntries(rows.map((v) => [v["型號"], v["數量"]]));
    for (const expected of equipment(q, r)) {
      const m = expected["型號"];
      if (m in counts && counts[m] < expected["數量"]) issues = [...issues, `${m} 數量不足，建議至少 ${expected["數量"]}`];
    }
    if (["model", "lens", "controller", "light", "driver"].every((k) => !r[k] || models.has(r[k]))) {
      r.warn = [...r.warn, ...issues];
      return { q, r, bom: rows, tests: [], note: "", versions: versions() };
    }
  }
  why = why || unverifiedReason(q, base, r, models);
  r = { model: q ? q.camera : "", route: "清單草稿", lens: "", controller: "", light: "", driver: "", stats: {}, warn: why ? [why, ...issues] : issues, bad: [], unverified: true, why };
  if (!base) q = { ...(q || DEFAULT), name: "手選設備清單" };
  return { q: q || { ...DEFAULT, name: "手選設備清單", task: "待確認" }, r, bom: rows, tests: [], note: "", versions: versions() };
}
