// 案件評估頁共用骨架：上方摘要即時更新；分頁為需求輸入、示意圖、詳細結果、候選比較、匯出報告。
import { h } from "../core/dom.js";
import { ValueError } from "../core/py.js";
import { figure, pageHeader } from "../ui/common.js";
import { EVAL_FIGS, candCell, renderSections, renderSummary, reportTab } from "../ui/evalkit.js";
import { dataTable, makeForm, tabs } from "../ui/form.js";

/**
 * cfg = { crumb, title, desc, S, tabNames:[輸入, 圖, 結果, 候選, 報告], inputs(F, S) → 節點,
 *         evaluate(S, choice) → res, candKey（候選表欄名）, choiceKey（res.inputs 中的指定欄）, candCaption, candLabel,
 *         kpis(res, S) → [...], figCaption, reportName, reportExtra(S) → 節點 | null, defaultChoice(auto) }
 */
export function evalPage(app, cfg) {
  const { S } = cfg;
  S.report ??= {};
  const summary = h("div");
  let auto = null, res = null, error = "";

  function compute() {
    error = "";
    try {
      auto = cfg.evaluate(S, "");
      const labels = auto.candidates.map((c) => c[cfg.candKey]);
      if (!labels.includes(S.sel)) S.sel = cfg.defaultChoice ? cfg.defaultChoice(auto) : labels[0];
      res = cfg.evaluate(S, S.sel || "");
    } catch (e) {
      if (!(e instanceof ValueError)) console.error(e);
      error = e instanceof ValueError ? e.message : "輸入值不合理（" + e.message + "）";
      auto = res = null;
    }
  }
  function drawSummary() {
    summary.replaceChildren(error ? h("div.note.err", {}, `無法評估：${error}`) : renderSummary(res, cfg.kpis(res, S)));
  }
  const F = makeForm(S, () => { compute(); drawSummary(); });
  const inputPane = cfg.inputs(F, S, () => { compute(); drawSummary(); });

  function pane(i) {
    if (i === 0) return inputPane;
    if (error || !res) return h("div.note.err", {}, `無法評估：${error}`);
    if (i === 1) return h("div", {}, h("p.muted", {}, cfg.figCaption),
      h("div.grid2.gap-m", {}, EVAL_FIGS[res.kind].map((fn) => h("div.card", {}, figure(fn(res.extra))))));
    if (i === 2) return renderSections(res);
    if (i === 3) {
      const labels = auto.candidates.map((c) => c[cfg.candKey]);
      const G = makeForm(S, () => { compute(); drawSummary(); body.redraw(); });
      return h("div", {}, h("p.muted", {}, cfg.candCaption), G.select("sel", cfg.candLabel, labels),
        dataTable(auto.candidates, { cell: candCell, highlight: (r) => r[cfg.candKey] === S.sel }));
    }
    return reportTab(res, S.report, cfg.reportName, cfg.reportExtra ? cfg.reportExtra(S, res) : null);
  }

  compute();
  drawSummary();
  const body = tabs(cfg.tabNames, S, "tab", pane);
  app.replaceChildren(...pageHeader(cfg.crumb, cfg.title, cfg.desc), cfg.banner ? cfg.banner() : "", summary, body);
}

export const card = (title, ...kids) => h("div.card", {}, h("div.section", {}, title), ...kids);
