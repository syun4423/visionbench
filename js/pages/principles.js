// 影像辨識原理（對應 Python views/principles.py）：十二章互動實驗，調整參數後觀察三張圖與量測結果。
import { h } from "../core/dom.js";
import { S } from "../core/session.js";
import LESSONS from "../data/lessons.js";
import * as lab from "../learn/vision_lab.js";
import { msym, pageHeader, section } from "../ui/common.js";
import { slider } from "../ui/form.js";

/** 控制項預設值：選單取第一項、開關取本身、滑桿取第三個參數 */
const defaultOf = ([, a, , c]) => (Array.isArray(a) ? a[0] : typeof a === "boolean" ? a : c);

export function render(app) {
  const P = S.page("principles", { current: 0, values: {} });
  const draw = () => render(app);
  const index = P.current, lesson = LESSONS[index];
  const defaults = lesson.controls.map(defaultOf);
  const values = (P.values[index] ||= defaults.slice());
  const set = (i, v) => { values[i] = v; P.values = { ...P.values, [index]: values }; draw(); };
  const preset = (vals) => { P.values = { ...P.values, [index]: vals.slice() }; draw(); };

  const out = [...pageHeader("學習中心", "影像辨識原理", "互動實驗室　選一個主題，調整參數，觀察三張圖和量測結果。使用合成樣本，不影響正式案件。")];
  out.push(h("div.pills", {}, LESSONS.map((l, i) => h("button.pill-btn" + (i === index ? ".on" : ""), { type: "button", onclick: () => { P.current = i; draw(); } }, `${i + 1}. ${l.title}`))));
  out.push(section(`第 ${index + 1} 章　${lesson.title}`), h("p", {}, lesson.concept));

  // 三個控制項（選單、開關或滑桿；滑桿放開時才重新計算，與 Streamlit 相同）
  out.push(h("div.fcols.n3", {}, lesson.controls.map(([label, a, b], i) => {
    if (Array.isArray(a)) {
      const s = h("select", {}, a.map((o) => h("option", { selected: o === values[i] }, o)));
      s.addEventListener("change", () => set(i, s.value));
      return h("label.field", {}, h("span", {}, label), s);
    }
    if (typeof a === "boolean") {
      const c = h("input", { type: "checkbox", checked: values[i] });
      c.addEventListener("change", () => set(i, c.checked));
      return h("div.field", {}, h("label.toggle.field-toggle", {}, c, label));
    }
    return slider(label, { min: a, max: b, value: values[i] }, (v) => set(i, v));
  })));

  const [images, result] = lab[lesson.run](...values);
  out.push(h("div.fcols.n3", {}, images.map((im, i) => h("figure.st-image", {}, lab.toCanvas(im), h("figcaption", {}, `${"①②③"[i]} ${lesson.captions[i]}`)))));
  out.push(h("div.note.info", {}, result));
  out.push(h("p", {}, h("b", {}, "試試看"), "　" + lesson.exercise));
  out.push(h("div.fcols.n2", {}, h("div", {}, h("button.btn", { type: "button", onclick: () => preset(lesson.challenge) }, "套用挑戰條件")),
    h("div", {}, h("button.btn", { type: "button", onclick: () => preset(defaults) }, "重設本章"))));
  out.push(h("p", {}, h("b", {}, "讀懂結果"), "　" + lesson.explain));
  out.push(h("div.card", {}, h("p", {}, h("b", {}, "代理產品應用"), "　" + lesson.product), h("a.pagelink", { href: "#/" + lesson.route }, msym("arrow_forward"), "查看對應產品")));
  out.push(h("a.pagelink", { href: "#/beginner" }, "回新手入門"), h("a.pagelink", { href: "#/portfolio" }, "認識代理產品"));
  app.replaceChildren(...out);
}
