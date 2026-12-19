// FQ-CR 和 FQ2-S4 專用讀碼初選（對應 Python views/barcode.py）
import { h } from "../core/dom.js";
import { ITEMS } from "../selection/catalog.js";
import { NETWORKS, OUTPUTS, checked } from "../selection/bench.js";
import { evaluate } from "../selection/engine.js";
import { READER_KINDS } from "../selection/workspace.js";
import { bench, metrics, verdict } from "../ui/bench.js";
import { dataTable } from "../ui/form.js";
import { pyFormat } from "../core/py.js";

export function render(app) {
  bench(app, "barcode", "FQ-CR 與 FQ2-S4 初選。請將靜區計入外框，模組寬度填最窄條或最小單元的實際尺寸。", (b) => {
    const q = b.q, F = b.form;
    const readers = Object.keys(ITEMS).filter((m) => READER_KINDS.includes(ITEMS[m].kind));
    const form = h("div", {}, h("div.fcols.n3", {},
      h("div", {}, b.pick("camera", "指定讀碼器", ["", ...readers]), b.pick("code", "碼種", ["Data Matrix", "QR Code", "Code 128", "Code 39"]), b.pick("mark", "標記方式", ["印刷", "DPM"]),
        b.pick("io", "FQ2 輸出", OUTPUTS), b.pick("net", "PLC 通訊", NETWORKS)),
      h("div", {}, b.region(true)), h("div", {}, b.acquisition(), b.num("fps", "需求 fps", 0.01))),
      h("details", {}, h("summary", {}, "案件名稱與其他條件"), h("div.fcols.n3", {}, F.text("name", "案件名稱"), b.num("proc", "每張處理時間 ms", 0, 0.5), F.int("count", "視點台數", { min: 1, max: 64 }))));
    const update = () => {
      const results = evaluate(q).filter((r) => readers.includes(r.model));
      const r = results[0], cam = ITEMS[r.model];
      const full = checked(q, r);
      const out = [h("h3", {}, `${r.model}　·　${cam.kind}　／　${cam.io}`), h("p.muted", {}, r.source + "　·　" + r.basis), metrics(r, ["fov_x", "fov_y", "pixels", "exp_limit"]), verdict(r),
        h("p.muted", {}, "像素門檻由使用者設定。讀取率與 DPM 反光需以實際樣品測試。F430 型錄受密碼保護，暫未納入自動選型。"),
        h("details", {}, h("summary", {}, `檢視 ${results.length} 款候選機型`), dataTable(results.map((v) => ({ 型號: v.model, 功能: ITEMS[v.model].kind, 輸出: ITEMS[v.model].io,
          "每模組 px": v.stats.pixels != null ? pyFormat(v.stats.pixels, ".4g") : "", 限制: v.bad.join(" ／ ") || "待打樣", 待確認: v.warn.join(" ／ ") }))))];
      if (JSON.stringify(full.bad) !== JSON.stringify(r.bad) || JSON.stringify(full.warn) !== JSON.stringify(r.warn))
        out.push(h("details", { open: full.bad.length > r.bad.length || null }, h("summary", {}, "外部打光與型錄檢查"), verdict({ bad: full.bad.slice(r.bad.length), warn: full.warn.slice(r.warn.length) })));
      out.push(b.actions(full));
      return out;
    };
    return [form, update];
  });
}
