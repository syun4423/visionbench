import {mount} from "../learn/precision.js";
import {h} from "../core/dom.js";
import {pageHeader} from "../ui/common.js";

export function lab(mode, emit) {
  // In a shadow tree, relative URLs in inherited CSS tokens can resolve against index.html.
  // Resolve these two assets relative to this module, including on a Pages subpath.
  if (!document.getElementById("precision-materials")) {
    const art = new URL("../../assets/vb/", import.meta.url).href;
    document.head.append(h("style", {id:"precision-materials"}, `
      html[data-vb-theme] .precision-host {--vb-fibres:image-set(url("${art}paper.png") 2x)}
      html[data-vb-theme=notebook] .precision-host {--vb-edge:url("${art}edge@2x.png") 26 / 8px / 1px stretch}
    `));
  }
  const box=h("div.precision-host");
  mount(box.attachShadow({mode:"open"}),mode,emit);
  return box;
}
export function render(app){
  app.replaceChildren(...pageHeader("學習中心 › 檢測精度與評估","檢測精度與評估",
    "先看懂「準」和「穩」的差別，再選一種檢測試算。這裡可以放心練習，正式數據請存到「專案管理 → 測試紀錄」。"),lab("learn"));
}
