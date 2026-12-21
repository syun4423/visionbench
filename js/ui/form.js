// 表單元件：對應 Streamlit 的 number_input／selectbox／toggle／radio／text_input。
// 值存在頁面自己的狀態物件（離開頁面再回來仍保留），輸入不合法時保留上次合法值並顯示提示。
import { h } from "../core/dom.js";

/**
 * makeForm(state, onChange)
 * 每個欄位都回傳 <label class="field">；改值後呼叫 onChange(key, value)。
 */
/** 說明圖示（同 Streamlit help= 的 ? 提示） */
export const helpIcon = (text) => (text ? h("span.help", { title: text, "aria-label": text, tabindex: "0", role: "img" }, "?") : null);
export const labelRow = (label, help) => h("span", {}, label, helpIcon(help));

/** 依 printf 格式（%.2f、%d）顯示數值；Streamlit 預設浮點 %.2f、整數 %d */
export function fmtValue(v, fmt) {
  if (v == null || Number.isNaN(v)) return "";
  const m = /%\.?(\d*)([fd])/.exec(fmt || "%.2f");
  if (!m || m[2] === "d") return String(Math.round(v));
  return Number(v).toFixed(m[1] === "" ? 6 : +m[1]);
}
const ICON_MINUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>';
const ICON_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';

/**
 * 數字欄位（同 st.number_input）：輸入框加 −／＋ 按鈕，依 fmt 顯示位數。
 * get()／set(x) 存取值；o：min、max、step、fmt、int、disabled、help。
 */
export function numberBox(label, get, set, o = {}) {
  const isInt = o.int || /%d/.test(o.fmt || "");
  const fmt = o.fmt || (isInt ? "%d" : "%.2f");
  const step = Number(o.step ?? (isInt ? 1 : 0.01));
  const err = h("small.err", { hidden: true });
  const input = h("input", { type: "text", inputmode: isInt ? "numeric" : "decimal", value: fmtValue(get(), fmt), disabled: o.disabled, "aria-label": label, autocomplete: "off" });
  const minus = h("button", { type: "button", tabindex: "-1", "aria-label": "減少", disabled: o.disabled }), plus = h("button", { type: "button", tabindex: "-1", "aria-label": "增加", disabled: o.disabled });
  minus.innerHTML = ICON_MINUS; plus.innerHTML = ICON_PLUS;
  const syncButtons = () => { const v = get(); minus.disabled = o.disabled || (o.min != null && v - step < o.min - 1e-12); plus.disabled = o.disabled || (o.max != null && v + step > o.max + 1e-12); };
  const check = (x, s) => {
    if (s === "" || !Number.isFinite(x)) return "請輸入數值";
    if (isInt && !Number.isInteger(x)) return "請輸入整數";
    if (o.min != null && x < o.min) return `不可小於 ${fmtValue(o.min, fmt)}`;
    if (o.max != null && x > o.max) return `不可大於 ${fmtValue(o.max, fmt)}`;
    return "";
  };
  const commit = (x) => { set(x); syncButtons(); };
  let bumping = false;
  input.addEventListener("input", () => {
    if (bumping) return;
    const s = input.value.trim().replace(/,/g, ""), x = Number(s), msg = check(x, s);
    err.textContent = msg; err.hidden = !msg; input.setAttribute("aria-invalid", msg ? "true" : "false");
    if (!msg) commit(x); else o.invalid?.(x);
  });
  // 失焦時還原為上次合法值；若剛才是無效輸入，要一併解除無效狀態並重新計算
  input.addEventListener("blur", () => {
    const wasInvalid = input.getAttribute("aria-invalid") === "true";
    err.hidden = true; input.setAttribute("aria-invalid", "false"); input.value = fmtValue(get(), fmt);
    if (wasInvalid) commit(get());
  });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter") input.blur(); });
  const bump = (dir) => {
    let x = Number(get()) + dir * step;
    const d = (String(step).split(".")[1] || "").length; x = Number(x.toFixed(Math.max(d, 6)));
    if (o.min != null) x = Math.max(o.min, x); if (o.max != null) x = Math.min(o.max, x);
    if (isInt) x = Math.round(x);
    input.value = fmtValue(x, fmt); err.hidden = true; input.setAttribute("aria-invalid", "false"); commit(x);
    // 讓外層聽 input 事件的換算文字（線速、像素尺寸等）一起更新
    bumping = true; input.dispatchEvent(new Event("input", { bubbles: true })); bumping = false;
  };
  minus.addEventListener("click", () => bump(-1)); plus.addEventListener("click", () => bump(1));
  syncButtons();
  input.refresh = () => { if (document.activeElement !== input) input.value = fmtValue(get(), fmt); syncButtons(); };
  const box = h("div.numbox", {}, input, minus, plus);
  const el = h("label.field", {}, o.labelEl || labelRow(label, o.help), box, err);
  el.input = input;
  return el;
}

/**
 * makeForm(state, onChange)
 * 每個欄位都回傳 <label class="field">；改值後呼叫 onChange(key, value)。
 */
export function makeForm(state, onChange = () => {}) {
  const set = (k, v) => { state[k] = v; onChange(k, v); };
  const wrap = (label, input, help, err) => h("label.field", {}, labelRow(label, help), input, err || null);

  function num(key, label, o = {}) {
    const el = numberBox(label, () => state[key], (x) => set(key, x), o);
    el.input.refresh = el.input.refresh.bind(el.input);
    return el;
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
    return h("label.toggle.field-toggle", {}, input, label, helpIcon(o.help));
  }

  function radio(key, label, options, o = {}) {
    const name = "r" + Math.random().toString(36).slice(2);
    const box = h("div.radios", { role: "radiogroup", "aria-label": label }, options.map((x) => {
      const [l, v] = Array.isArray(x) ? x : [String(x), x];
      const input = h("input", { type: "radio", name, checked: v === state[key] });
      input.addEventListener("change", () => input.checked && set(key, v));
      return h("label", {}, input, l);
    }));
    return h("div.field", {}, labelRow(label, o.help), box);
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

/** st.multiselect：已選項目顯示為標籤，下拉選單加入其他選項 */
export function multiSelect(label, options, selected, onChange, o = {}) {
  const fmt = o.fmt || String;
  const chips = selected.map((v) => h("span.chip", {}, fmt(v), h("button", { type: "button", "aria-label": "移除 " + fmt(v), onclick: () => onChange(selected.filter((x) => x !== v)) }, "×")));
  const rest = options.filter((v) => !selected.includes(v));
  const sel = h("select", { "aria-label": label, disabled: !rest.length || null }, h("option", { value: "" }, rest.length ? (o.placeholder || "Choose options") : "已全部選取"), rest.map((v, i) => h("option", { value: String(i) }, fmt(v))));
  sel.addEventListener("change", () => { if (sel.value !== "") onChange([...selected, rest[+sel.value]]); });
  return h("div.field", {}, labelRow(label, o.help), h("div.multiselect", {}, chips, sel));
}

/** st.table：含列索引的靜態表格。rows 為陣列的陣列 */
export function staticTable(columns, rows) {
  return h("div.tablewrap.static", {}, h("table", {}, h("thead", {}, h("tr", {}, h("th"), columns.map((c) => h("th", {}, c)))),
    h("tbody", {}, rows.map((r, i) => h("tr", {}, h("th", {}, String(i)), r.map((v) => h("td", {}, v == null ? "" : String(v))))))));
}

/** st.slider：數值顯示在滑塊上方，放開滑塊時才回呼（與 Streamlit 相同） */
export function slider(label, { min, max, step = 1, value, fmt = String, help }, onChange) {
  const inp = h("input.st-range", { type: "range", min, max, step, value, "aria-label": label });
  const bubble = h("span.st-thumbval");
  const wrap = h("div.st-slider", {}, bubble, inp, h("div.st-ticks", {}, h("span", {}, fmt(min)), h("span", {}, fmt(max))));
  const pos = () => { const p = (+inp.value - min) / (max - min || 1); wrap.style.setProperty("--p", p * 100 + "%"); wrap.style.setProperty("--f", String(p)); bubble.textContent = fmt(+inp.value); };
  inp.addEventListener("input", pos);
  inp.addEventListener("change", () => onChange(+inp.value));
  pos();
  return h("div.field.stslider", {}, labelRow(label, help), wrap);
}
