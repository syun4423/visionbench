// 影像辨識原理（對應 Python views/principles.py）：合成金屬蓋板，用 ROI 與灰階門檻找暗色刮傷。
import { h } from "../core/dom.js";
import { S } from "../core/session.js";
import { pyFormat } from "../core/py.js";
import { pageHeader } from "../ui/common.js";
import { dataTable } from "../ui/form.js";

const W = 320, H = 200;
const GRAY = (() => {
  const g = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const part = x >= 28 && x < 292 && y >= 22 && y < 178;
    let v = part ? 146 + Math.floor(x / 6) : 32;
    if (x > 80 && x < 238 && Math.abs(y - 62 - (x - 80) * 0.45) < 2) v = 74;
    g[y * W + x] = v;
  }
  return g;
})();
const inPart = (i) => { const x = i % W, y = (i / W) | 0; return x >= 28 && x < 292 && y >= 22 && y < 178; };

function canvas(fill, roi = false) {
  const c = h("canvas", { width: W, height: H, style: "width:100%;height:auto;image-rendering:pixelated;border-radius:6px" });
  const ctx = c.getContext("2d"), img = ctx.createImageData(W, H);
  for (let i = 0; i < W * H; i++) { const v = fill(i); img.data.set([v, v, v, 255], i * 4); }
  ctx.putImageData(img, 0, 0);
  if (roi) { ctx.strokeStyle = "#ffbd37"; ctx.lineWidth = 2; ctx.strokeRect(29, 23, 262, 154); }
  return c;
}

export function render(app) {
  const P = S.page("principles", { threshold: 105, limit: 400, roi: true });
  const out = h("div");
  const slider = (label, key, min, max, step, help) => {
    const v = h("b", {}, String(P[key]));
    const inp = h("input", { type: "range", min, max, step, value: P[key] });
    inp.addEventListener("input", () => { P[key] = +inp.value; v.textContent = inp.value; update(); });
    return h("label.field", { title: help || "" }, h("span", {}, label, "　", v), inp);
  };
  const roi = h("input", { type: "checkbox", checked: P.roi });
  roi.addEventListener("change", () => { P.roi = roi.checked; update(); });
  function update() {
    const mask = new Uint8Array(W * H);
    let area = 0;
    for (let i = 0; i < W * H; i++) if (GRAY[i] < P.threshold && (!P.roi || inPart(i))) { mask[i] = 1; area++; }
    const ng = area >= P.limit;
    out.replaceChildren(h("div.grid3", {}, [["① 原圖", canvas((i) => GRAY[i])], ["② 檢查範圍", canvas((i) => GRAY[i], P.roi)], ["③ 二值化", canvas((i) => mask[i] * 255)]]
      .map(([t, c]) => h("figure", { style: "margin:0" }, c, h("figcaption.muted", { style: "text-align:center" }, t)))),
      h(`div.note.${ng ? "err" : "ok"}`, {}, `${ng ? "NG" : "OK"}　白色像素總面積 ${pyFormat(area, ",")} px，達 ${pyFormat(P.limit, ",")} px 即判 NG。`));
  }
  update();
  app.replaceChildren(...pageHeader("學習中心", "影像辨識原理", "用合成的金屬蓋板試著找到暗色刮傷。先圈出檢查範圍，再用亮度找出可疑像素。"),
    h("div.grid3", {}, slider("灰階門檻", "threshold", 0, 255, 1, "0 是黑，255 是白。比門檻暗的像素會標為白色。"), slider("不良面積門檻（像素）", "limit", 10, 2000, 10),
      h("label.field-toggle", {}, roi, " 只檢查框內區域 ROI")),
    out,
    h("p", {}, h("b", {}, "試試看"), "　將灰階門檻降到 60，刮傷會消失。調回 105 並關閉 ROI，看看背景如何影響面積。"),
    h("p", {}, h("b", {}, "先打光，再設門檻"), "　金屬反光可能讓刮傷比背景亮。換個打光角度，用合格、不合格與允收邊界樣本試拍，再決定找亮點或暗點。"),
    dataTable([["量寬度與孔距", "找邊緣，再用校正結果換算長度"], ["定位零件", "形狀比對找基準，再移動檢查框"], ["分別量每塊污點", "Blob 把相連像素分組，逐塊計算面積"],
      ["讀取印刷內容", "OCR 辨識字元，條碼依碼制解碼"], ["外觀變化難以描述", "考慮 AI，用未參與訓練的樣本驗證漏檢與過殺"]].map(([a, b]) => ({ 檢測任務: a, 方法: b }))),
    h("p", {}, h("a", { href: "#/beginner" }, "回新手入門")), h("p", {}, h("a", { href: "#/portfolio" }, "認識代理產品")));
}
