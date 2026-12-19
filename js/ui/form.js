// 表單元件：對應 Streamlit 的 number_input／selectbox／toggle／radio／text_input。
// 值存在頁面自己的狀態物件（離開頁面再回來仍保留），輸入不合法時保留上次合法值並顯示提示。
import { h } from "../core/dom.js";

/**
 * makeForm(state, onChange)
 * 每個欄位都回傳 <label class="field">；改值後呼叫 onChange(key, value)。
 */
export function makeForm(state, onChange = () => {}) {
  const set = (k, v) => { state[k] = v; onChange(k, v); };
  const wrap = (label, input, help, err) => h("label.field", {}, h("span", {}, label), input, err || null, help ? h("small", {}, help) : null);

  function num(key, label, o = {}) {
    const isInt = o.int;
    const err = h("small.err", { hidden: true });
    const digits = o.digits ?? 6;
    const shown = (v) => (v == null || Number.isNaN(v) ? "" : isInt ? String(v) : String(+Number(v).toFixed(digits)));
    const input = h("input", { type: "number", inputmode: "decimal", value: shown(state[key]), step: o.step ?? (isInt ? 1 : "any"), min: o.min, max: o.max, disabled: o.disabled });
    input.addEventListener("input", () => {
      const s = input.value.trim(), x = Number(s);
      let msg = "";
      if (s === "" || !Number.isFinite(x)) msg = "請輸入數值";
      else if (isInt && !Number.isInteger(x)) msg = "請輸入整數";
      else if (o.min != null && x < o.min) msg = `不可小於 ${o.min}`;
      else if (o.max != null && x > o.max) msg = `不可大於 ${o.max}`;
      err.textContent = msg; err.hidden = !msg; input.setAttribute("aria-invalid", msg ? "true" : "false");
      if (!msg) set(key, x);
    });
    input.refresh = () => { input.value = shown(state[key]); };
    return wrap(label, input, o.help, err);
  }
  const int = (key, label, o = {}) => num(key, label, { ...o, int: true });

  /** options：字串陣列，或 [顯示文字, 值] 陣列 */
  function select(key, label, options, o = {}) {
    const opts = options.map((x) => (Array.isArray(x) ? x : [o.fmt ? o.fmt(x) : String(x), x]));
    const input = h("select", { disabled: o.disabled }, opts.map(([l, v], i) => h("option", { value: String(i), selected: v === state[key] }, l)));
    input.addEventListener("change", () => set(key, opts[+input.value][1]));
    return wrap(label, input, o.help);
  }

  function toggle(key, label, o = {}) {
    const input = h("input", { type: "checkbox", checked: Boolean(state[key]), disabled: o.disabled });
    input.addEventListener("change", () => set(key, input.checked));
    return h("label.toggle.field-toggle", { title: o.help || null }, input, label);
  }

  function radio(key, label, options, o = {}) {
    const name = "r" + Math.random().toString(36).slice(2);
    const box = h("div.radios", { role: "radiogroup", "aria-label": label }, options.map((x) => {
      const [l, v] = Array.isArray(x) ? x : [String(x), x];
      const input = h("input", { type: "radio", name, checked: v === state[key] });
      input.addEventListener("change", () => input.checked && set(key, v));
      return h("label", {}, input, l);
    }));
    return h("div.field", {}, h("span", {}, label), box, o.help ? h("small", {}, o.help) : null);
  }

  function text(key, label, o = {}) {
    const input = o.area ? h("textarea", { placeholder: o.placeholder || null }, state[key] ?? "") : h("input", { type: "text", value: state[key] ?? "", placeholder: o.placeholder || null });
    input.addEventListener("input", () => set(key, input.value));
    return wrap(label, input, o.help);
  }

  return { num, int, select, toggle, radio, text };
}

/** 兩欄（或多欄）欄位排列 */
export const cols = (...kids) => h(`div.fcols.n${kids.filter(Boolean).length}`, {}, kids);

/** 分頁：names 為分頁名稱，state[key] 記住目前分頁；draw(i) 回傳該分頁內容 */
export function tabs(names, state, key, draw) {
  const body = h("div");
  const bar = h("div.tabs", { role: "tablist" }, names.map((n, i) => h("button", {
    type: "button", role: "tab", "aria-selected": String(i === (state[key] || 0)),
    onclick: () => { state[key] = i; bar.querySelectorAll("button").forEach((b, j) => b.setAttribute("aria-selected", String(j === i))); body.replaceChildren(draw(i)); },
  }, n)));
  body.append(draw(state[key] || 0));
  const el = h("div", {}, bar, body);
  el.redraw = () => body.replaceChildren(draw(state[key] || 0));
  return el;
}

/** 資料表（對應 st.dataframe）：rows 為物件陣列 */
export function dataTable(rows, o = {}) {
  if (!rows.length) return h("p.muted", {}, "（無資料）");
  const keys = o.columns || Object.keys(rows[0]);
  return h("div.tablewrap.data", {}, h("table", {},
    h("thead", {}, h("tr", {}, keys.map((k) => h("th", {}, k)))),
    h("tbody", {}, rows.map((r, i) => h("tr", { class: o.highlight?.(r, i) ? "hl" : null, onclick: o.onRow ? () => o.onRow(r, i) : null }, keys.map((k) => h("td", {}, r[k] == null ? "" : o.cell ? o.cell(k, r[k]) : String(r[k]))))))));
}

/** 檔案下載（對應 st.download_button） */
export function download(label, filename, content, mime = "text/plain;charset=utf-8", primary = false) {
  return h(`button.btn${primary ? ".primary" : ""}`, {
    type: "button", onclick: () => {
      const url = URL.createObjectURL(new Blob([typeof content === "function" ? content() : content], { type: mime }));
      const a = h("a", { href: url, download: typeof filename === "function" ? filename() : filename });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  }, label);
}
