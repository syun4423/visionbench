// 打光選擇、架設示意與調光器檢查（對應 Python views/lighting.py）
import { h } from "../core/dom.js";
import { ITEMS, cite } from "../selection/catalog.js";
import { sourceNotes } from "../selection/bench.js";
import { overhead, side } from "../selection/drawing.js";
import { LINE_TASK, TASKS, driverOptions, lighting, options } from "../selection/engine.js";
import { bench, note, verdict } from "../ui/bench.js";
import { figure } from "../ui/common.js";

export function render(app) {
  bench(app, "lighting", "以工件與空間限制試排光源。側視圖與俯視圖可點擊放大，均勻度、反光及實際亮度需打樣確認。", (b) => {
    const q = b.q;
    const camBox = b.camera(), cam = b.cam;
    const form = h("div.fcols.n3", {},
      h("div", {}, camBox, b.lens(), b.num("wd", "工作距離 WD mm", 1, 5), b.num("width", "檢測寬度 mm", 0.001, 1, "%.3f"), b.num("height", "檢測高度／線掃長度 mm", 0.001, 1, "%.3f")),
      h("div", {}, b.pick("task", "檢測任務", Object.keys(TASKS).filter((k) => (k === LINE_TASK) === (cam.group === "線掃相機"))), b.pick("surface", "表面", ["反光金屬", "鏡面", "曲面", "霧面", "透明"]),
        b.pick("light_type", "打光方式", ["自動", ...new Set(options(["光源"]).map((k) => ITEMS[k].kind))]), b.pick("light_color", "光色", ["自動", "白", "紅", "綠", "藍", "紅外"]), b.num("margin", "定位餘量 %")),
      h("div", {}, b.pick("light", "指定光源", ["", ...options(["光源"])]), b.pick("driver", "指定調光器", ["", ...options(["調光器"])]), b.num("light_height", "光源距工件 mm", 1),
        b.num("clearance", "安裝上限 mm，0 為不限"), h("p.muted", {}, "指定型號優先。切回自動選擇可依打光方式重新配對。")));
    const update = () => {
      const r = b.result(), light = lighting(q, r), lamp = ITEMS[r.light];
      light.warn = [...light.warn, ...sourceNotes(r)];
      const out = [h("h3", {}, `${r.light}　＋　${r.driver}`),
        h("p.muted", {}, `${lamp.kind} · ${lamp.color}光 · ${lamp.size} mm · ${lamp.watts} W　／　${cite(lamp)}　／　可配調光器 ${driverOptions(lamp).join("、")}`),
        h("p.muted", {}, "建議試光順序　" + light.prefs.join(" → ")), verdict(light)];
      if (!r.stats.fov_x || b.optical().bad.length) out.push(note("光學條件待確認。缺少視野時以需求範圍繪圖。", "warn"));
      out.push(h("div.grid2", {}, figure(side(q, r)), figure(overhead(q, r))), b.actions(r, "hardware"));
      return out;
    };
    return [form, update];
  });
}
