// 產品名稱、常用別稱及數值條件比對（對應 Python mvtk/selection/product_search.py）
import { specs } from "./catalog.js";
import { brief, section } from "./finder.js";

export const compact = (s) => s.normalize("NFKC").toLowerCase().replace(/[\s/_‐‑–—-]+/g, "").replace(/電纜/g, "線").replace(/線材/g, "線");
const ALIASES = { "主機": "控制器 host", "I/O 線與端子": "IO線 輸入輸出線", "AI USB 與授權": "AI USB 授權 軟體 選購", "相機線": "camera cable", "相機": "攝影機", "照明模組": "光源", "網路線": "Ethernet" };

export function matches(v, query) {
  if (!query.trim()) return true;
  const category = section(v);
  const s = compact([v.model, v.doc, category, brief(v), ALIASES[category] || "", ...Object.values(specs(v))].join(" "));
  let q = query.normalize("NFKC").toLowerCase();
  q = q.replace(/(\d)\s+(m|公尺|米)(?=\s|$)/g, "$1$2");
  for (const word of q.split(/\s+/).filter(Boolean)) {
    const length = word.match(/^(\d+(?:\.\d+)?)(?:m|米|公尺)$/);
    if (length) { if (v.length !== parseFloat(length[1])) return false; }
    else if (!s.includes(compact(word))) return false;
  }
  return true;
}
