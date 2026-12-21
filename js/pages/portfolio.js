// 代理產品介紹（對應 Python views/portfolio.py）
import { h } from "../core/dom.js";
import { msym, pageHeader } from "../ui/common.js";

const LINES = [
  ["SENTECH 工業相機", "需要 PC 自行開發、面掃或連續線掃。確認快門、介面、頻寬與擷取卡。", "cameras"],
  ["OMRON FH", "多視點集中處理。核對控制器埠數、相機線、處理能力及授權。", "fh"],
  ["OMRON FHV7", "在相機端處理。分清 C 接口、自動對焦與照明模組版本。", "fhv7"],
  ["OMRON FQ2", "單站感測與判斷。依功能、視野、安裝距離及 I/O 選型。", "fq2"],
  ["OMRON FQ-CR", "以讀碼為主。索取碼種、模組尺寸、印刷或刻印樣本。", "readers"],
  ["Computar／VST", "核對接口、像圈、工作距離與視野，試拍確認四角畫質。", "lenses"],
  ["3AM", "外形先試背光，刮傷可試低角度光。核對電壓、負載和調光器。", "lights"],
];

export function render(app) {
  app.replaceChildren(...pageHeader("學習中心", "代理產品介紹", "先問客戶要看什麼、現場能否使用電腦、需要幾個視點，再選產品路線。"),
    h("div.note", {}, "單件外觀可先試面掃，連續捲料可評估線掃，量高度先看 3D。AI 是分析方法，可搭配不同影像來源。"),
    ...LINES.map(([t, d, r]) => h("div.card", { style: "margin:8px 0;display:grid;grid-template-columns:3fr 1fr;gap:1rem;align-items:center" }, h("div", {}, h("b", {}, t), "　", d), h("a.pagelink", { href: "#/" + r }, msym("arrow_forward"), "產品選型"))),
    h("a.pagelink", { href: "#/wizard" }, "以客戶需求比較方案"));
}
