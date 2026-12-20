// AI 視覺評估（對應 Python views/eval_ai.py）
import { h } from "../core/dom.js";
import { S as SS } from "../core/session.js";
import { fmtNum } from "../core/py.js";
import { AI_DEFAULTS, evaluateAI } from "../eval/evaluate_3d_ai.js";
import { AI_HARDWARE, AI_MODELS, AI_TASKS } from "../eval/specs_3d_ai.js";
import { findOut } from "../ui/evalkit.js";
import { cols } from "../ui/form.js";
import { card, evalPage } from "./eval_page.js";

const d = AI_DEFAULTS;
const TASK_OPTS = { "自動建議": "auto", ...Object.fromEntries(Object.entries(AI_TASKS).map(([k, v]) => [v.name, k])) };
const DEF = { ...d, task_lab: "自動建議", hw: Object.keys(AI_HARDWARE)[1], model: Object.keys(AI_MODELS)[1] };
const KEYS = Object.keys(d).filter((k) => !["task", "task_choice"].includes(k));
const base = (S) => ({ ...Object.fromEntries(KEYS.map((k) => [k, S[k]])), task: TASK_OPTS[S.task_lab], model_in: +S.model_in, conf: +S.conf,
  overlap: Math.min(S.overlap, S.model_in - 1) });

export function render(app) {
  const S = SS.page("eai", DEF);
  evalPage(app, {
    S, crumb: "案件評估 › AI 視覺", title: "🤖 AI 視覺評估",
    desc: "依產線條件評估任務型式、資料收集、標註工時、切圖、推論硬體與驗收樣本數。推論時間為粗估，請以實測為準。",
    tabNames: ["📝 需求輸入", "🖼️ 流程示意", "📊 詳細結果", "🧠 任務比較", "📄 匯出報告"],
    defaultChoice: (auto) => auto.chosen,
    inputs: (F, S) => {
      const ovBox = h("div");
      const drawOv = () => { S.overlap = Math.min(S.overlap, S.model_in - 1); ovBox.replaceChildren(F.int("overlap", "切圖重疊（px）", { min: 0, max: S.model_in - 1, help: "需小於模型輸入尺寸" })); };
      const mIn = F.select("model_in", "模型輸入尺寸（px）", [224, 256, 512, 640, 1024, 1280]);
      mIn.addEventListener("change", drawOv); drawOv();
      return h("div.stack", {},
        h("div.grid2.gap-m", {},
          card("① 瑕疵與資料", cols(F.int("n_cls", "瑕疵類別數", { min: 1, max: 50 }), F.num("rate_pct", "不良率（%）", { fmt: "%.4f", min: 0.0001, max: 100 })),
            cols(F.int("daily", "日產量（pcs）", { min: 1 }), F.int("ng_have", "現有 NG 影像（張）", { min: 0 })), F.toggle("need_size", "需要量測瑕疵大小／面積")),
          card("② 影像", cols(F.int("img_w", "影像寬（px）", { min: 64 }), F.int("img_h", "影像高（px）", { min: 64 })),
            cols(F.num("defect_px", "最小瑕疵在原圖（px）", { min: 0.5 }), mIn),
            cols(F.num("roi_pct", "需檢查區域佔畫面（%）", { min: 1, max: 100, help: "先定位工件只切有工件的區域，可減少切圖數" }), ovBox))),
        h("div.grid2.gap-m", {},
          card("③ 產能與硬體", cols(F.num("ppm", "產能（pcs/min）", { min: 0.1 }), F.int("img_per_part", "每件影像數", { min: 1, max: 100 })),
            cols(F.select("hw", "推論硬體", Object.keys(AI_HARDWARE)), F.select("model", "模型規模", Object.keys(AI_MODELS))),
            F.num("infer_ms", "實測單張推論時間（ms，0 = 用算力估算）", { min: 0 })),
          card("④ 驗收規格與人力", cols(F.num("escape_pct", "漏檢率上限（%）", { min: 0.001, max: 50, fmt: "%.3f" }), F.num("overkill_pct", "過殺率上限（%）", { fmt: "%.3f", min: 0.001, max: 50 })),
            cols(F.select("conf", "驗收信心水準（%）", [90.0, 95.0, 99.0], { fmt: (x) => x.toFixed(1) }), F.select("task_lab", "任務型式", Object.keys(TASK_OPTS))),
            cols(F.int("people", "標註人數", { min: 1, max: 50 }), F.num("hours_day", "每人每日標註時數", { min: 0.5, max: 12 })))));
    },
    evaluate: (S, choice) => evaluateAI({ ...base(S), task_choice: choice }),
    candKey: "任務", candLabel: "採用任務",
    candCaption: "依「綜合判斷 → 問題項目數 → 標註工時」排序。各任務所需張數為起步經驗值。",
    figCaption: "依目前評估結果繪製，改輸入會即時更新。",
    reportName: "AI 視覺案件評估",
    kpis: (res) => {
      const x = res.extra, dd = findOut(res, "2.", "補足所需天數"), l = findOut(res, "3.", "標註工期"), u = findOut(res, "5.", "單一裝置使用率"), v = findOut(res, "6.", "自然累積所需天數");
      return [
        ["任務", res.chosen, AI_TASKS[x.task].out, findOut(res, "1.", "建議任務").status],
        ["資料收集", `${fmtNum(dd.value)} 天`, `需 NG ${x.ng_need} 張`, dd.status],
        ["標註", `${fmtNum(x.label_h)} 人時`, `約 ${fmtNum(l.value)} 天`, l.status],
        ["推論", `${fmtNum(x.t_part)} ms／件`, (x.resize_ok ? "整張縮放" : `切圖 ${x.tiles} 張`) + `｜${x.devices} 台`, u.status],
        ["驗收", `NG ${x.n_ng} 件`, `累積約 ${fmtNum(v.value)} 天`, v.status],
      ];
    },
  });
}
