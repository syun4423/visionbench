// 單項試算共用的檢查與跨頁操作（對應 Python mvtk/selection/bench.py 的非畫面部分）
import { S, go } from "../core/session.js";
import { ITEMS, sourceStatus } from "./catalog.js";
import { evaluate, plan } from "./engine.js";
import { snapshot } from "./projects.js";
import { request } from "./workspace.js";

export const NETWORKS = ["不限", "EtherNet/IP", "TCP", "PROFINET", "EtherCAT"];
export const OUTPUTS = ["不限", "NPN", "PNP"];

export function sourceNotes(r) {
  const docs = [...new Set(["model", "lens", "light", "driver", "controller"].filter((k) => r[k]).map((k) => ITEMS[r[k]].doc))].sort();
  return docs.map((d) => [d, sourceStatus(d)]).filter(([, st]) => st !== "版本相符").map(([d, st]) => `${d} · ${st}`);
}
export function checked(q, r) {
  const result = plan(q, r);
  result.warn = [...result.warn, ...sourceNotes(result)];
  return result;
}
export function currentProject() { const q = request(); return snapshot(q, checked(q, evaluate(q)[0])); }

/** 加入多方案比較（最多四案）；回傳錯誤訊息或 null */
export function addComparison(c) {
  const tray = S.setdefault("mv_plans", []);
  if (!tray.some((x) => JSON.stringify(x) === JSON.stringify(c))) {
    if (tray.length >= 4) return "比較區已有四案，請先到「多方案比較」移除其中一案。";
    tray.push(JSON.parse(JSON.stringify(c)));
    S.set("mv_plans", tray);
  }
  S.set("mv_open_compare", true);
  go("compare");
  return null;
}
