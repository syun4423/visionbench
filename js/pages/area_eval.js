// 2D 面掃描評估（對應 Python views/area_eval.py）
import { CASE_TITLE } from "../learn/beginner.js";
import { h } from "../core/dom.js";
import { S as SS } from "../core/session.js";
import { fixed, fmtNum } from "../core/py.js";
import C from "../data/constants.js";
import { AREA_DEFAULTS, evaluateArea } from "../eval/evaluate.js";
import { findOut, findSec, outText } from "../ui/evalkit.js";
import { cols } from "../ui/form.js";
import { fromExisting } from "../selection/workspace.js";
import { card, evalPage } from "./eval_page.js";

const WL = Object.keys(C.wavelengths), IFS = Object.keys(C.interfaces);
const DEF = { ...AREA_DEFAULTS, wl_name: WL[2] };
const base = (S) => { const b = {}; for (const k of Object.keys(AREA_DEFAULTS)) b[k] = S[k]; b.wl = C.wavelengths[S.wl_name]; b.bits = +S.bits; return b; };

export function render(app, params = {}) {
  if (params.case === "beginner") {
    SS.clearPage("area");
    SS.set("area_case", true);
    history.replaceState(null, "", "#/area_eval");
  }
  let S = SS.page("area", DEF);
  if (SS.get("area_case") && !S._case) {
    return import("../learn/beginner.js").then((m) => { Object.assign(S, m.CASE_INPUT, { _case: true }); render(app); });
  }
  evalPage(app, {
    S, crumb: "案件評估 › 面掃描", title: "📷 面掃描相機評估",
    desc: "在「需求輸入」填寫客戶條件，上方摘要即時更新；切換分頁查看詳細結果、候選相機與匯出報告。",
    tabNames: ["📝 需求輸入", "🖼️ 架設示意", "📊 詳細結果", "🎥 候選相機", "📄 匯出報告"],
    banner: () => (SS.get("area_case") ? h("div.note.flex", {}, h("span", {}, `已帶入新手入門的範例案件「${CASE_TITLE}」，可直接修改任何欄位。`),
      h("button.btn", { onclick: () => { SS.del("area_case"); SS.clearPage("area"); render(app); } }, "清除範例")) : ""),
    inputs: (F, S, refresh) => {
      const conv = h("p.muted");
      const showConv = () => { conv.textContent = `換算：速度 ${fixed((S.speed * 60) / 1000, 2)} m/min　｜　節拍 ${fixed(60000 / S.ppm, 0)} ms/件`; };
      showConv();
      const G = { ...F };
      for (const k of ["num", "int", "select", "toggle"]) G[k] = (...a) => { const el = F[k](...a); el.addEventListener("input", showConv); el.addEventListener("change", showConv); return el; };
      return h("div.stack", {},
        h("div.grid2.gap-m", {},
          card("① 工件與瑕疵", cols(G.num("obj_l", "工件長（mm）", { min: 0.1 }), G.num("obj_w", "工件寬（mm）", { min: 0.1 })),
            cols(G.num("margin", "定位餘量（%）", { min: 0, max: 200, help: "工件位置偏差、治具公差，常用 10~20%" }), G.num("overlap", "多相機重疊（mm）", { min: 0 })),
            cols(G.num("defect", "最小瑕疵（mm）", { min: 0.0001, fmt: "%.4f" }), G.num("ppd", "瑕疵涵蓋像素（px）", { min: 1, max: 50, step: 0.5, help: "一般 3~4 px；低對比或要分類 ≥ 5 px" }))),
          card("② 尺寸量測（非量測案件公差填 0）", G.num("tol", "量測公差帶（mm）", { min: 0, fmt: "%.4f", help: "例如 ±0.05 mm 則填 0.1；填 0 代表只做外觀檢查" }),
            cols(G.num("ratio", "量測能力比 n:1", { min: 1, max: 50, step: 1 }), G.num("subpix", "次像素係數", { min: 0.05, max: 1, step: 0.05, help: "不計次像素填 1。僅依已知工具規格或同條件打樣填較小值，不代表實測誤差。" })))),
        h("div.grid2.gap-m", {},
          card("③ 光學條件", cols(G.num("wd", "工作距離 WD（mm）", { min: 1 }), G.num("dof_req", "需求景深／高低差（mm）", { min: 0 })),
            cols(G.num("k_coc", "容許模糊（px）", { min: 0.5, max: 5, step: 0.5 }), G.select("wl_name", "光源波長", WL))),
          card("④ 動態與產能", cols(G.num("speed", "移動速度（mm/s，0 = 靜止）", { min: 0 }), G.num("blur", "容許動態模糊（px）", { min: 0.1, max: 10, step: 0.1 })),
            cols(G.num("exposure_static", "靜止時曝光（µs）", { min: 1 }), G.num("ppm", "需求產能（pcs/min）", { min: 0.1 })), conv)),
        card("⑤ 系統條件",
          h("div.fcols.n4", {}, G.select("interface", "相機介面", IFS), G.select("bits", "位元深度", [8, 10, 12, 24], { fmt: (x) => `${x} bit` + (x === 24 ? "（RGB）" : "") }),
            G.num("proc_ms", "每張處理時間（ms）", { min: 0 }), G.num("move_ms", "每件機構時間（ms）", { min: 0 })),
          cols(G.toggle("pipeline", "管線化處理（取像與處理並行）"), G.toggle("global_only", "只考慮全域快門相機"))));
    },
    evaluate: (S, choice) => evaluateArea({ ...base(S), sensor_choice: choice }),
    candKey: "相機", candLabel: "採用相機",
    candCaption: "依「相機台數少 → 像素數少」排序，第一名為自動推薦。可改選其他相機，摘要與結果會跟著更新。",
    figCaption: "依目前評估結果繪製（示意，非等比例），改輸入或改選相機會即時更新。",
    reportName: "面掃描檢測案件評估",
    reportExtra: (S) => h("div.note", {}, h("button.btn.primary", { onclick: () => fromExisting(base(S)) }, "帶入公司產品選型"), " ",
      h("span.muted", {}, "帶入單站工件與取像條件，重新比對實際型號。多機分區請以各站有效範圍輸入。")),
    kpis: (res) => {
      const camN = findOut(res, "2.", "相機數量"), rAct = findOut(res, "2.", "實際像素解析度");
      const lens = findOut(res, "3.", "建議標準焦距") || findOut(res, "3.", "鏡頭類型建議"), lensWd = findOut(res, "3.", "對應工作距離");
      const ap = findOut(res, "4.", "建議光圈"), dof = findOut(res, "4.", "此光圈景深");
      const exp = findOut(res, "5.", "最大曝光時間") || findOut(res, "5.", "取像方式");
      const cyc = findOut(res, "6.", "估算 Cycle time"), takt = findOut(res, "6.", "需求節拍");
      const chosen = res.chosen;
      return [
        ["相機", `${(chosen.split("（")[1] || "").replace(/）+$/, "")} · ${chosen.split(/\s+/)[0]}`, `${String(camN.value).split("=").pop().trim()} 台｜${fmtNum(rAct.value)} µm/px`, camN.status],
        ["鏡頭", outText(lens), lensWd ? `WD ≈ ${fmtNum(lensWd.value)} mm` : lens.note, findSec(res, "3.").status],
        ["光圈／景深", outText(ap), `景深 ${fmtNum(dof.value)} mm`, findSec(res, "4.").status],
        ["曝光", outText(exp), exp.note, exp.status],
        ["節拍", `${fmtNum(cyc.value)} ms`, `需求 ${fmtNum(takt.value)} ms`, findSec(res, "6.").status],
      ];
    },
  });
}
