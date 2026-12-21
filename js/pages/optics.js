// 設備直選與光學驗算（對應 Python views/optics.py）
import { h } from "../core/dom.js";
import { S } from "../core/session.js";
import { pyFormat } from "../core/py.js";
import { ITEMS, cite } from "../selection/catalog.js";
import { sourceNotes } from "../selection/bench.js";
import { overhead } from "../selection/drawing.js";
import { LENSES, lensChecks, magWarn, mounts, options } from "../selection/engine.js";
import { bench, metrics, verdict } from "../ui/bench.js";
import { figure } from "../ui/common.js";
import { dataTable } from "../ui/form.js";

const g = (x) => pyFormat(x, "g");
export function render(app) {
  bench(app, "optics", "直接選相機與鏡頭，檢查接口、像圈、工作距離、取樣與景深。鏡頭庫為兩條路線共用：Computar（PDF 型錄）與 VST（官網規格）。留空鏡頭可自動配對。", (b) => {
    const q = b.q;
    const camBox = b.camera(), cam = b.cam;
    const form = h("div.fcols.n3", {},
      h("div", {}, camBox, b.lens(), b.num("tol", "公差帶 mm，0 為不限", 0, 0.01, "%.4f"), h("p.muted", {}, `${cam.mount} 接口　·　${cite(cam)}`),
        cam.pitch ? h("p.muted", {}, `有效感測對角／線長 ${pyFormat((Math.hypot(cam.x, cam.y || 0) * cam.pitch) / 1000, ".3f")} mm`) : null),
      h("div", {}, b.region()), h("div", {}, b.acquisition()));
    const V = S.page("optics.lib", { brand: "全部", kind: "全部", only: true });
    const update = () => {
      const r = b.optical(), lens = ITEMS[r.lens];
      const out = [h("h3", {}, cam.model + "　×　" + (r.lens || (["內建", "自動對焦"].includes(cam.mount) ? "內建鏡組" : "待選配")))];
      if (lens) out.push(h("p.muted", {}, mounts(lens).join("／") + " 接口　·　" + (lens.circle ? `像圈 ${g(lens.circle)} mm` : "像圈未標示") + (lens.px ? `　·　對應像素 ${g(lens.px)} µm` : "") + `　·　${cite(lens)}`));
      r.warn = [...r.warn, ...sourceNotes({ model: q.camera, lens: r.lens })];
      out.push(metrics(r, cam.group !== "線掃相機" ? ["fov_x", "fov_y", "pixels", "res", "dof"] : ["fov_x", "pixels", "res", "dof"]),
        h("div.grid2", {}, h("div", {}, verdict(r), h("p.muted", {}, r.basis), metrics(r, ["stop", "airy", "exp_limit"])), figure(overhead(q, r))));
      if (!["內建", "自動對焦"].includes(cam.mount)) {
        const lib = h("details", {}, h("summary", {}, "共用鏡頭庫的接口、像圈與對焦限制（Computar、VST）"));
        const segs = (key, vals) => h("div.seg", {}, vals.map((v) => h("button" + (V[key] === v ? ".on" : ""), { type: "button", onclick: () => { V[key] = v; lib.open = true; drawLib(); } }, v)));
        const only = h("input", { type: "checkbox", checked: V.only });
        only.addEventListener("change", () => { V.only = only.checked; drawLib(); });
        const body = h("div");
        const drawLib = () => {
          const rows = [];
          for (const k of options(LENSES)) {
            const v = ITEMS[k];
            if (!["全部", v.doc].includes(V.brand) || !["全部", v.group].includes(V.kind)) continue;
            const issues = lensChecks(cam, v, q.wd), mw = magWarn(v, q.wd);
            if (V.only && issues.length) continue;
            rows.push({ 鏡頭: k, 品牌: v.doc, 類型: v.group, 接口: mounts(v).join("／"), "像圈 mm": v.circle ?? "", "焦距／倍率": v.focal ? `f ${g(v.focal)}` : v.mag ? `${g(v.mag)}×` : v.zoom ? "變焦" : "—",
              "WD mm": v.fixedwd ? `${g(v.fixedwd)}（指定）` : v.minwd && v.maxwd ? `${g(v.minwd)}–${g(v.maxwd)}` : v.minwd ? `≥ ${g(v.minwd)}` : v.maxwd ? `≤ ${g(v.maxwd)}` : v.wdrange ? `${g(Math.min(...v.wdrange))}–${g(Math.max(...v.wdrange))}（倍率對應）` : "—", 初檢: issues.join(" ／ ") || (mw ? "待確認：" + mw : "可進一步驗算視野") });
          }
          body.replaceChildren(h("div.filterbar", {}, segs("brand", ["全部", "Computar", "VST"]), segs("kind", ["全部", ...LENSES]), h("label.toggle", {}, only, "只看可直接進一步驗算")),
            h("p.muted", {}, `共 ${rows.length} 顆。遠心與固定倍率鏡頭需 WD 與指定值相同；VST 像圈依官網標示的最大感測器尺寸換算。`), dataTable(rows));
        };
        drawLib();
        lib.append(body);
        out.push(lib);
      }
      out.push(b.actions(b.result(), "lighting"));
      return out;
    };
    return [form, update];
  });
}
