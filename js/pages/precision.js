import {mount} from "../learn/precision.js";
import {h} from "../core/dom.js";
import {pageHeader} from "../ui/common.js";

export function lab(mode, emit) {
  const box=h("div");
  mount(box.attachShadow({mode:"open"}),mode,emit);
  return box;
}
export function render(app){
  app.replaceChildren(...pageHeader("學習中心 › 檢測精度與評估","檢測精度與評估",
    "從客戶圖面決定取樣，再用實測讀值驗證。此處為練習區，正式數據請到專案管理的測試紀錄。"),lab("learn"));
}
