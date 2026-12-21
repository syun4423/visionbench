// 2D 線掃描評估（對應 Python views/line_eval.py）
import { h } from "../core/dom.js";
import { S as SS } from "../core/session.js";
import { fixed, fmtNum } from "../core/py.js";
import C from "../data/constants.js";
import { LINE_DEFAULTS, evaluateLine } from "../eval/evaluate.js";
import { findOut, findSec, outText } from "../ui/evalkit.js";
import { cols, numberBox } from "../ui/form.js";
import { fromExisting } from "../selection/workspace.js";
import { card, evalPage } from "./eval_page.js";

const WL = Object.keys(C.wavelengths), IFS = Object.keys(C.interfaces), d = LINE_DEFAULTS;
const DEF = { ...d, wl_name: WL[2], unit: "m/min", use_enc: false, ppr: 2500, mult: 4, dia: d.enc_dia };
function base(S) {
  const b = {};
  for (const k of Object.keys(d)) b[k] = S[k];
  return { ...b, wl: C.wavelengths[S.wl_name], bits: +S.bits,
    enc_ppr: S.use_enc ? S.ppr : 0, enc_mult: S.use_enc ? +S.mult : 4, enc_dia: S.use_enc ? S.dia : d.enc_dia };
}

export function render(app) {
  const S = SS.page("line", DEF);
  // 舊工作階段有兩個速度欄位，只採用上次畫面所選的單位。
  if ("sp_mmin" in S || "sp_mms" in S) {
    S.speed = S.unit === "m/min" ? S.sp_mmin * 1000 / 60 : S.sp_mms;
    delete S.sp_mmin;
    delete S.sp_mms;
  }
  evalPage(app, {
    S, crumb: "案件評估 › 線掃描", title: "📏 線掃描相機評估",
    desc: "適用卷材、薄膜、玻璃、鋼板等連續移動物體。在「需求輸入」填寫條件，上方摘要即時更新。",
    tabNames: ["📝 需求輸入", "🖼️ 架設示意", "📊 詳細結果", "🎥 候選相機", "📄 匯出報告"],
    inputs: (F, S, refresh) => {
      const speedBox = h("div"), encBox = h("div");
      const drawSpeed = () => {
        const conv = h("p.muted");
        // 永遠以 mm/s 儲存。單位切換只改顯示，避免反覆換算累積誤差。
        const perMinute = S.unit === "m/min";
        const show = () => {
          const mmin = S.speed * 0.06;
          conv.textContent = perMinute ? `換算：${fixed(S.speed, 1)} mm/s` : `換算：${fixed(mmin, 6).replace(/(\.\d{2}.*?)0+$/, "$1")} m/min`;
        };
        const inp = numberBox(`線速（${S.unit}）`, () => perMinute ? S.speed * 0.06 : S.speed,
          (v) => { S.speed = perMinute ? v * 1000 / 60 : v; show(); refresh(); },
          { min: perMinute ? 0.006 : 0.1, fmt: perMinute ? "%.6f" : "%.2f" });
        show();
        speedBox.replaceChildren(inp, conv);
      };
      const drawEnc = () => encBox.replaceChildren(S.use_enc ? h("div.fcols.n3", {}, F.int("ppr", "編碼器 PPR", { min: 1 }), F.select("mult", "倍頻", [1, 2, 4]), F.num("dia", "滾輪直徑（mm）", { min: 1 })) : "");
      const unit = F.radio("unit", "速度單位", ["m/min", "mm/s"]);
      unit.addEventListener("change", drawSpeed);
      const enc = F.toggle("use_enc", "計算編碼器分頻");
      enc.addEventListener("change", drawEnc);
      drawSpeed(); drawEnc();
      return h("div.stack", {},
        h("div.grid2.gap-m", {},
          card("① 檢測需求", cols(F.num("width", "檢測寬度（mm）", { min: 1 }), F.num("margin", "寬度餘量（%）", { min: 0, max: 100,
            help: "材料蛇行、邊緣檢測。線掃只需預留寬度方向（長度方向連續取像），所以通常 3～5%，比面掃的定位餘量（約 15%）小。" })),
          cols(F.num("defect", "最小瑕疵（mm）", { min: 0.001, fmt: "%.4f" }), F.num("ppd", "瑕疵涵蓋像素（px）", { min: 1, max: 50, step: 0.5 }))),
          card("② 速度", unit, speedBox)),
        h("div.grid2.gap-m", {},
          card("③ 光學條件", cols(F.num("wd", "工作距離 WD（mm）", { min: 1 }), F.num("dof_req", "需求景深／材料跳動（mm）", { min: 0 })),
            cols(F.num("overlap", "相機間重疊（mm）", { min: 0 }), F.num("k_coc", "容許模糊（px）", { min: 0.5, max: 5, step: 0.5 })), F.select("wl_name", "光源波長", WL)),
          card("④ 系統條件", cols(F.select("interface", "相機介面", IFS), F.select("bits", "位元深度", [8, 10, 12, 24])),
            cols(F.num("frame_len", "每幀處理長度（mm）", { min: 1 }), F.num("proc_ms", "每幀處理時間（ms）", { min: 0 })))),
        card("⑤ 編碼器（選填）", enc, encBox));
    },
    evaluate: (S, choice) => evaluateLine({ ...base(S), sensor_choice: choice }),
    candKey: "相機", candLabel: "採用相機",
    candCaption: "排除不可行者後，依「相機台數少 → 行頻使用率低」排序。行頻為典型值，實際以相機型錄為準。",
    figCaption: "依目前評估結果繪製（示意，非等比例），改輸入或改選相機會即時更新。",
    reportName: "線掃描檢測案件評估",
    reportExtra: (S) => h("div.note", {}, h("button.btn.primary", { onclick: () => fromExisting(base(S), true) }, "帶入公司產品選型"), " ",
      h("span.muted", {}, "帶入單站工件與取像條件，重新比對實際型號。多機分區請以各站有效範圍輸入。")),
    kpis: (res) => {
      const n = findOut(res, "2.", "相機數量"), rx = findOut(res, "2.", "橫向解析度"), along = findOut(res, "2.", "縱向解析度"), rate = findOut(res, "2.", "所需行頻");
      const lens = findOut(res, "3.", "建議標準焦距") || findOut(res, "3.", "鏡頭類型建議"), lensWd = findOut(res, "3.", "對應工作距離");
      const exp = findOut(res, "5.", "最大曝光時間"), bw = findOut(res, "6.", "每台所需頻寬"), pu = findOut(res, "6.", "處理時間使用率");
      return [
        ["線掃相機", res.chosen.split("（")[0], `${n.value} 台｜${fmtNum(rx.value)} µm/px`, n.status],
        ["行頻", `${fmtNum(rate.value)} kHz`, `縱向 ${fmtNum(along.value)} µm/px`, along.status],
        ["鏡頭", outText(lens), lensWd ? `WD ≈ ${fmtNum(lensWd.value)} mm` : lens.note, findSec(res, "3.").status],
        ["曝光", `≤ ${fmtNum(exp.value)} µs`, exp.note, exp.status],
        ["頻寬／處理", `${fmtNum(bw.value)} MB/s`, `處理使用率 ${fmtNum(pu.value)}%`, findSec(res, "6.").status],
      ];
    },
  });
}
