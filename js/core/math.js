// KaTeX 由 CDN 以 defer 載入；尚未載入時先顯示原始 LaTeX，載入後自動補上。
const pending = new Set();

export function tex(src, display = false) {
  const el = document.createElement(display ? "div" : "span");
  el.className = display ? "tex tex-d" : "tex";
  el.dataset.tex = src;
  el.textContent = display ? src : `$${src}$`;
  draw(el);
  return el;
}

function draw(el) {
  if (window.katex) {
    try { window.katex.render(el.dataset.tex, el, { displayMode: el.classList.contains("tex-d"), throwOnError: false, output: "html" }); }
    catch { /* 保留原始文字 */ }
  } else pending.add(el);
}

window.addEventListener("load", () => { for (const el of pending) draw(el); pending.clear(); });

/** 把含 $...$／$$...$$ 的純文字切成文字與公式節點 */
export function withMath(text) {
  const out = [], re = /\$\$([^$]+)\$\$|\$([^$\n]+)\$/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(document.createTextNode(text.slice(last, m.index)));
    out.push(tex(m[1] ?? m[2], m[1] != null));
    last = re.lastIndex;
  }
  if (last < text.length) out.push(document.createTextNode(text.slice(last)));
  return out;
}
