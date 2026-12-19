// 跨頁共用狀態（對應 Streamlit session_state）。存在記憶體並同步到 sessionStorage，重新整理頁面也保留。
const KEY = "vb.session";
let data = {};
try { data = JSON.parse(sessionStorage.getItem(KEY) || "{}"); } catch { data = {}; }
let timer = null;
const save = () => { clearTimeout(timer); timer = setTimeout(() => { try { sessionStorage.setItem(KEY, JSON.stringify(data)); } catch { /* 容量不足時只留在記憶體 */ } }, 200); };

/** S.get(k, 預設)、S.set(k, v)、S.page(名稱) 取得某頁的狀態物件（會自動存檔） */
export const S = {
  get: (k, d) => (k in data ? data[k] : d),
  set: (k, v) => { data[k] = v; save(); return v; },
  del: (k) => { delete data[k]; save(); },
  has: (k) => k in data,
  setdefault: (k, d) => (k in data ? data[k] : S.set(k, d)),
  page(name, defaults = {}) {
    const obj = data["page." + name] || (data["page." + name] = structuredClone(defaults));
    for (const [k, v] of Object.entries(defaults)) if (!(k in obj)) obj[k] = structuredClone(v);
    return new Proxy(obj, { set(t, k, v) { t[k] = v; save(); return true; }, deleteProperty(t, k) { delete t[k]; save(); return true; } });
  },
  clearPage: (name) => { delete data["page." + name]; save(); },
  save,
};

/** 站內跳頁（對應 st.switch_page） */
export function go(key, params = {}) {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v != null && v !== "")).toString();
  const target = `#/${key}${q ? "?" + q : ""}`;
  if (location.hash === target) window.dispatchEvent(new HashChangeEvent("hashchange"));
  else location.hash = target;
}
