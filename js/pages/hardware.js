// 單獨檢查主機、控制器、介面與節拍（對應 Python views/hardware.py）
import { h } from "../core/dom.js";
import { pyFormat } from "../core/py.js";
import { ITEMS, cite } from "../selection/catalog.js";
import { NETWORKS, OUTPUTS, sourceNotes } from "../selection/bench.js";
import { LICENSE, hardware, options } from "../selection/engine.js";
import { bench, verdict } from "../ui/bench.js";

const kpi = (k, v) => h("div.metric", {}, h("span", {}, k), h("b", {}, String(v)));
export function render(app) {
  bench(app, "hardware", "比對取像介面、PLC、I/O、控制器埠數與節拍。頻寬按原始像素估算，實機仍須確認線材、主機和通訊設定。", (b) => {
    const q = b.q, F = b.form;
    const camBox = b.camera(), cam = b.cam;
    const line = cam.group === "線掃相機";
    const form = h("div.fcols.n3", {},
      h("div", {}, camBox, b.pick("controller", "指定 FH 控制器", ["", ...options(["控制器"])]), b.pick("ai", "指定 FH AI 功能", ["不指定", "精細比對", "傷痕抽出", "缺陷學習"]),
        F.int("count", "視點台數", { min: 1, max: 64 }), F.toggle("global_only", "排除已知捲簾快門")),
      h("div", {}, b.pick("bus", "取像介面", ["不限", "USB3", "GigE", "Camera Link", "FH"]), b.pick("net", "PLC 通訊", NETWORKS), b.pick("io", "FQ2 輸出", OUTPUTS),
        b.pick("bits", "每像素傳輸位元數", [...new Set([8, 10, 12, 16, 24, 32, q.bits])].sort((a, c) => a - c))),
      h("div", {}, ...(line ? [b.num("speed", "移動速度 mm/s", 0, 10), b.num("width", "檢測寬度 mm", 0.001), b.lens(), b.num("wd", "工作距離 WD mm", 1, 5)]
        : [b.num("fps", "需求 fps", 0.01), b.num("proc", "每張處理時間 ms", 0, 0.5)]), b.num("expo", "預計曝光 µs", 0.01, 10)));
    const update = () => {
      const r = hardware(q, cam, b.optical());
      const ctrl = ITEMS[r.controller];
      const out = [h("h3", {}, r.route + "　·　" + r.model + (ctrl ? "　＋　" + r.controller : "")),
        h("p.muted", {}, [cite(cam), cam.bus, cam.io, ctrl ? cite(ctrl) : null, ctrl ? LICENSE[q.ai] : null].filter(Boolean).join("　／　"))];
      const s = r.stats, k = [];
      k.push("line_rate" in s ? kpi("需求行頻", `${pyFormat(s.line_rate, ".2f")} kHz`) : kpi("取像週期", `${pyFormat(1000 / q.fps, ".2f")} ms`));
      if ("mb" in s) k.push(kpi("每路 MB/s", pyFormat(s.mb, ".2f")), kpi("合計 MB/s", pyFormat(s.mb * q.count, ".2f")));
      else k.push(kpi(ctrl ? "控制器使用埠數" : "視點台數", ctrl ? `${r.cables} / ${ctrl.ports}` : q.count), kpi("型錄幀率 fps", cam.fps || "待實測"));
      out.push(h("div.metrics", {}, k));
      if (!("mb" in s)) out.push(h("p.muted", {}, "已建檔通訊　" + (((ctrl || cam).net || []).join("、") || "待確認")));
      if (ctrl || "line_rate" in s) out.push(h("p.muted", {}, r.basis));
      r.warn = [...r.warn, ...sourceNotes(r)];
      out.push(verdict(r), b.actions(b.result(), "optics"));
      return out;
    };
    return [form, update];
  });
}
