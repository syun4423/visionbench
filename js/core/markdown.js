// 精簡 Markdown：教學內容只用到標題、段落、清單、表格、粗體與 $ 公式。
// 先把公式抽出成佔位符，再處理 Markdown，最後換回 KaTeX 節點；文字一律跳脫。
import { esc } from "./dom.js";
import { tex } from "./math.js";

function inline(s) {
  let t = esc(s);
  t = t.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<span data-math="${i}"></span>`);
}

const BLOCK = /^(#{1,6}\s|\||>|([-*]|\d+\.)\s)/;

export function markdown(src) {
  const maths = [];
  src = String(src || "").replace(/\$\$([^$]+)\$\$|\$([^$\n]+)\$/g, (_, d, i) => { maths.push([d ?? i, d != null]); return `\u0000${maths.length - 1}\u0000`; });
  const lines = src.split("\n"), html = [];
  let i = 0;
  while (i < lines.length) {
    const t = lines[i].trim();
    if (!t) { i++; continue; }
    let m;
    if ((m = t.match(/^(#{1,6})\s+(.*)$/))) { const n = Math.max(m[1].length, 3); html.push(`<h${n}>${inline(m[2])}</h${n}>`); i++; continue; }
    if (t.startsWith(">")) {
      const q = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) q.push(lines[i++].trim().replace(/^>\s?/, ""));
      html.push(`<blockquote><p>${q.map(inline).join("<br>")}</p></blockquote>`);
      continue;
    }
    if (t.startsWith("|")) {
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(lines[i++].trim());
      const cells = (r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const body = rows.filter((r) => !/^\|?(\s*:?-+:?\s*\|)+\s*:?-*:?\s*\|?$/.test(r));
      const [head, ...rest] = body;
      html.push("<table><thead><tr>" + cells(head).map((c) => `<th>${inline(c)}</th>`).join("") + "</tr></thead><tbody>" +
        rest.map((r) => "<tr>" + cells(r).map((c) => `<td>${inline(c)}</td>`).join("") + "</tr>").join("") + "</tbody></table>");
      continue;
    }
    if (/^([-*]|\d+\.)\s/.test(t)) {
      const ordered = /^\d+\./.test(t), items = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s/.test(lines[i])) {
        let item = lines[i++].trim().replace(/^([-*]|\d+\.)\s+/, "");
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*]|\d+\.)\s/.test(lines[i])) item += " " + lines[i++].trim();
        items.push(`<li>${inline(item)}</li>`);
      }
      html.push(`<${ordered ? "ol" : "ul"}>${items.join("")}</${ordered ? "ol" : "ul"}>`);
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !BLOCK.test(lines[i].trim())) para.push(lines[i++].trim());
    html.push(`<p>${para.map(inline).join("<br>")}</p>`);
  }
  const el = document.createElement("div");
  el.className = "md";
  el.innerHTML = html.join("");
  el.querySelectorAll("[data-math]").forEach((sp) => { const [s, d] = maths[+sp.dataset.math]; sp.replaceWith(tex(s, d)); });
  return el;
}
