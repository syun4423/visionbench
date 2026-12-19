// 跨頁保留選型條件（對應 Python mvtk/selection/workspace.py 與 navigation.py 的跳頁函式）
import { S, go } from "../core/session.js";
import { ITEMS } from "./catalog.js";
import { CODE_TASK, DEFAULT, LINE_TASK, PIN, familyOf, fromArea, routeFamily } from "./engine.js";

export const READER_KINDS = ["多碼讀取", "二維讀碼", "檢查＋讀碼"];
export const evaluation = (family) => (family === "套裝視覺" ? "selection_kit" : "selection_pc");
export function productRoute(item) {
  if (item.group === "讀碼器") return "readers";
  return { SENTECH: "cameras", Computar: "lenses", VST: "lenses", "3AM": "lights", FH: "fh", FHV7: "fhv7", FQ2: "fq2" }[item.doc];
}

export const request = () => S.setdefault("mv_case", { ...DEFAULT });
export function stage(q, jump = true) {
  S.set("mv_case", { ...q });
  S.set("mv_rev", S.get("mv_rev", 0) + 1);
  if (jump) go(evaluation(routeFamily(q)));
}

export function switchFamily(q, family) {
  q = { ...q, family };
  if (q.camera && familyOf(ITEMS[q.camera]) !== family) Object.assign(q, { camera: "", lens: "" });
  if (family === "工業相機") { Object.assign(q, { controller: "", ai: "不指定", io: "不限" }); if (q.bus === "FH") q.bus = "不限"; }
  else q.bus = "不限";
  return q;
}

export function taskForCamera(q, model) {
  const cam = ITEMS[model];
  q.camera = model;
  q.family = familyOf(cam);
  if (cam.group === "線掃相機") q.task = LINE_TASK;
  else if (cam.group === "讀碼器") q.task = CODE_TASK;
  else if (cam.kind === "文字辨識") q.task = "文字辨識";
  else if (q.task === LINE_TASK) q.task = "表面刮傷";
  if (cam.doc !== "FH") Object.assign(q, { controller: "", ai: "不指定" });
  if (cam.mount === "內建" || cam.mount === "自動對焦") q.lens = "";
}

export function useItem(model) {
  const item = ITEMS[model], q = { ...request() }, key = PIN[item.group];
  q[key] = model;
  if (key === "camera") taskForCamera(q, model);
  if (key === "light") Object.assign(q, { driver: "", light_type: item.kind, light_color: item.color });
  if (key === "controller") { q.family = "套裝視覺"; if (q.camera && ITEMS[q.camera].doc !== "FH") q.camera = ""; }
  stage(q);
}

export const fromExisting = (base, linear = false) => stage(fromArea(base, linear));

export function openItem(model) { S.set("mv_target", model); go(productRoute(ITEMS[model])); }
export function changeProject(c) { S.set("mv_project", c); S.set("mv_edit", S.get("mv_edit", 0) + 1); go("projects"); }

export function readerRequest(base) {
  let q = { ...base, task: CODE_TASK, controller: "", ai: "不指定", bus: "不限", family: "套裝視覺" };
  if (base.task !== CODE_TASK) {
    q = { ...DEFAULT, ...Object.fromEntries(["name", "customer", "budget", "count"].map((k) => [k, base[k]])), task: CODE_TASK, family: "套裝視覺" };
    Object.assign(q, { name: base.name === DEFAULT.name ? "條碼讀取試算" : base.name, width: 20.0, height: 15.0, defect: 0.25, px: 3.0, wd: 120.0, depth: 2.0,
      speed: 0.0, fps: 5.0, global_only: false, net: "不限", io: "不限", color: "不限", light: "", driver: "", light_type: "自動" });
  }
  if (!READER_KINDS.includes(ITEMS[q.camera]?.kind)) Object.assign(q, { camera: "", lens: "" });
  Object.assign(q, { lens: "", tol: 0.0, color: "不限", global_only: false });
  return q;
}

export function startTool(tool, model = null, base = null) {
  const q = { ...(base || request()) };
  if (model) {
    const item = ITEMS[model], pin = PIN[item.group];
    if (pin === "camera") taskForCamera(q, model);
    else if (pin === "controller") {
      if (ITEMS[q.camera]?.doc !== "FH") q.camera = model.startsWith("FH-L") ? "FH-SMX" : "FH-SMX05";
      Object.assign(q, { controller: model, family: "套裝視覺" });
    } else if (pin === "light") Object.assign(q, { light: model, driver: "", light_type: item.kind, light_color: item.color });
    else q[pin] = model;
  }
  S.set("work." + tool, q);
  S.set("work.rev", S.get("work.rev", 0) + 1);
  go(tool);
}
export function startReader(model) {
  const q = { ...S.get("work.barcode", readerRequest(request())) , camera: model, lens: "" };
  startTool("barcode", null, q);
}

export const pinned = (c) => ({ ...DEFAULT, ...c.q, camera: c.r.model, ...Object.fromEntries(["lens", "controller", "light", "driver"].map((k) => [k, c.r[k]])) });
export function loadProject(c) {
  S.set("mv_saved", structuredClone(c));
  S.set("mv_project", c);
  S.set("mv_edit", S.get("mv_edit", 0) + 1);
}
export const pending = () => Boolean(S.get("mv_project") && JSON.stringify(S.get("mv_project")) !== JSON.stringify(S.get("mv_saved")));
