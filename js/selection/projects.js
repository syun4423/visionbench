// 本機案件快照、成本和報告（對應 Python mvtk/selection/projects.py）。
// 網頁版沒有後端：案件版本存在使用者自己瀏覽器的 localStorage，可匯出／匯入 JSON 檔。
import { pyFormat, pyRepr } from "../core/py.js";
import { ITEMS, DOCS, cite } from "./catalog.js";
import { CAM_GROUPS, CODE_TASK, LICENSE, LINE_TASK } from "./engine.js";
import { overhead, side } from "./drawing.js";
import { ZOOM_HTML } from "../ui/evalkit.js";
import { builtinLight } from "./guide.js";

export const COLUMNS = ["品項", "型號", "數量", "單位成本", "單位報價", "庫存", "交期", "內部備註"];
export const TESTS = ["日期", "樣品／批次", "條件", "良品數", "過殺", "不良數", "漏檢", "耗時 ms", "結論"];
export const PUBLIC = ["品項", "型號", "數量"];
export const STATS = { fov_x: "水平視野 mm", fov_y: "垂直視野 mm", res: "物方 mm/px", pixels: "特徵 px", mag: "倍率 ×", exp_limit: "容許拖影曝光上限 µs",
  budget_ms: "每件或每幀預算 ms", station_ms: "單視點整站估算 ms", wait_ms: "通訊與機構等待 ms", process_ms: "平均處理負載 ms",
  stop: "建議 F 值", dof: "景深 mm", airy: "繞射斑 px", mb: "每路 MB/s", line_rate: "行頻 kHz", extension: "接圈 mm" };

// ── 本機儲存
const KEY = "visionbench.revisions", FAV = "visionbench.favorites";
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const now = () => { const d = new Date(), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };

/** [[id, saved, title], ...]，新的在前 */
export const history = () => read(KEY, []).map((r) => [r.id, r.saved, r.title]).reverse();
export function save(data) {
  const rows = read(KEY, []), id = (rows.at(-1)?.id || 0) + 1;
  rows.push({ id, saved: now(), title: data.q.name, data: JSON.parse(JSON.stringify(data)) });
  write(KEY, rows);
  return id;
}
export const load = (id) => JSON.parse(JSON.stringify(read(KEY, []).find((r) => r.id === id).data));
export function remove(id) { write(KEY, read(KEY, []).filter((r) => r.id !== id)); }
export function favorite(model, keep) {
  const s = new Set(read(FAV, []));
  if (keep) s.add(model); else s.delete(model);
  write(FAV, [...s]);
}
export const favorites = () => new Set(read(FAV, []));
/** 匯出全部案件版本與收藏（備份或換電腦用） */
export const exportAll = () => JSON.stringify({ app: "VisionBench", version: 1, revisions: read(KEY, []), favorites: read(FAV, []) }, null, 1);
/** 匯入備份：案件版本重新編號後接在現有版本後面，收藏合併 */
export function importAll(textData) {
  const d = JSON.parse(textData);
  if (!d || d.app !== "VisionBench" || !Array.isArray(d.revisions)) throw new Error("不是 VisionBench 匯出的備份檔");
  const rows = read(KEY, []);
  let id = rows.at(-1)?.id || 0;
  for (const r of d.revisions) if (r && r.data && r.data.q) rows.push({ id: ++id, saved: String(r.saved || now()), title: String(r.title || r.data.q.name), data: r.data });
  write(KEY, rows);
  write(FAV, [...new Set([...read(FAV, []), ...(d.favorites || [])])]);
  return d.revisions.length;
}

// ── 設備清單
export const row = (label, model, qty, note = "") => Object.fromEntries(COLUMNS.map((k, i) => [k, [label, model, qty, null, null, null, "", note][i]]));
const g = (x) => pyFormat(x, "g");

export function equipment(q, r) {
  const n = q.count, cam = ITEMS[r.model];
  const rows = [row(cam.group, r.model, n, cite(cam))];
  const add = (label, model, qty = n, note = "") => rows.push(row(label, model, qty, [model in ITEMS ? cite(ITEMS[model]) : "", note].filter(Boolean).join(" · ")));
  if (r.lens) {
    add("鏡頭", r.lens);
    if (r.stats.extension) add("接圈", `C-Mount ${g(r.stats.extension)} mm`, n, "依 Computar 視野表，確認料號");
  } else if (!["內建", "自動對焦"].includes(cam.mount)) add("鏡頭", "待選 " + cam.mount);
  if (r.controller) {
    add("控制器", r.controller, 1, "預定停產，確認供貨");
    add("相機線", "FZ-VS3 2M", r.cables, "FH p.28、30 高速模式");
    if (q.ai in LICENSE) add("授權", LICENSE[q.ai], 1);
  }
  if (cam.doc === "SENTECH") {
    const bus = cam.bus;
    add("資料線", { USB3: "CAB-USB3-02", GigE: "CAB-GE-02-RBH", "Camera Link": "MDR 線材待確認" }[bus]);
    add("觸發線", "依 I/O 接頭確認");
    if (bus === "Camera Link") add("擷取卡", "確認通道與頻寬");
    add("工業電腦", "待確認主機與通訊", 1);
    if (q.task === CODE_TASK) add("讀碼軟體", "確認碼種及授權", 1);
  }
  if (cam.doc === "FQ2" || cam.doc === "FHV7") {
    const fq = cam.doc === "FQ2";
    add("網路線", fq ? "FQ-WN002" : "FHV-VNB 2M");
    add("I/O 線", fq ? "FQ-WD002" : "FHV-VDB 2M");
  }
  const opt = builtinLight(cam, {}) ? "選配" : "";
  add(opt + "光源", r.light);
  const channels = ITEMS[r.driver].channels ?? 1;
  add(opt + "調光器", r.driver, Math.ceil(n / channels), "每支光源使用一通道");
  return rows;
}

export const versions = () => Object.fromEntries(Object.entries(DOCS).map(([k, v]) => [k, v.sha]));
export const snapshot = (q, r) => ({ q: { ...q }, r, bom: equipment(q, r), tests: [], note: "", versions: versions() });

/** 十進位加總（避免浮點誤差）；任一列缺值或數量為 0 時回傳 null */
export function total(rows, key) {
  if (!rows.length || rows.some((r) => r[key] == null || r[key] === "" || !r["數量"])) return null;
  let scale = 0;
  for (const r of rows) scale = Math.max(scale, (String(r[key]).split(".")[1] || "").length);
  const f = 10 ** scale;
  const sum = rows.reduce((a, r) => a + BigInt(Math.round(Number(r[key]) * f)) * BigInt(parseInt(r["數量"], 10)), 0n);
  if (!scale) return String(sum);
  const neg = sum < 0n, s = (neg ? -sum : sum).toString().padStart(scale + 1, "0");
  return (neg ? "-" : "") + s.slice(0, -scale) + "." + s.slice(-scale);
}

export function csvFile(rows) {
  const safe = (v) => (typeof v === "string" && /^\s*[=+\-@]/.test(v) ? "'" + v : v);
  const cell = (v) => { const s = v == null ? "" : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "\ufeff" + [COLUMNS, ...rows.map((r) => COLUMNS.map((k) => safe(r[k])))].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/** 由原評估重建應配數量，彙總拆行採購的相同型號。 */
export function shortages(c) {
  const r = c.r;
  if (r.unverified || !(r.model in ITEMS)) return [];
  if (!(r.driver in ITEMS)) return ["調光器規格待複核"];
  const have = {}, add = (m, n) => { have[m] = (have[m] || 0) + n; };
  for (const item of c.bom) add(item["型號"], item["數量"] || 0);
  for (const [model, count] of Object.entries(c.provided || {})) if (model !== r.model) add(model, count);
  const missing = [];
  for (const item of equipment(c.q, r)) {
    const model = item["型號"];
    if (item["品項"].startsWith("選配") && !have[r.light] && !have[r.driver]) continue;
    if ((have[model] || 0) < item["數量"]) missing.push(`${item["品項"]} ${model} 數量不足，需 ${item["數量"]}，現有 ${have[model] || 0}`);
  }
  return missing;
}

export function checklistOnly(c) {
  const r = c.r;
  if (r.unverified || shortages(c).length) return true;
  const cams = c.bom.filter((v) => CAM_GROUPS.includes(ITEMS[v["型號"]]?.group));
  if (cams.length !== 1 || cams[0]["數量"] !== c.q.count) return true;
  return cams[0]["型號"] !== r.model;
}

const escH = (v) => (v == null ? "—" : String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;"));
const figureButton = (s, cls) => `<button type="button" class="${cls} mv-zoomable" aria-label="放大圖解" aria-haspopup="dialog" title="點擊放大">${s}</button>`;
const ymd = () => now().slice(0, 10);

export function report(c, internal = false) {
  const { q, r, bom: rows } = c;
  const table = (keys, values) => `<table><thead><tr>${keys.map((k) => `<th>${escH(k)}</th>`).join("")}</tr></thead><tbody>` +
    values.map((rw) => "<tr>" + keys.map((k) => `<td>${escH(rw[k])}</td>`).join("") + "</tr>").join("") + "</tbody></table>";
  const mode = internal ? "工程內部版" : "客戶提案版";
  const parts = [`<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${escH(q.name)} · ${mode} · VisionBench</title><style>
    body{font:15px/1.65 system-ui;color:#172c46;margin:3% auto;padding:16px;max-width:1080px}
    header{border-top:6px solid #16689c;padding:18px 0}h1{margin:4px 0}
    h2{font-size:19px;border-bottom:1px solid #cbd5e1;break-after:avoid}
    th,td{text-align:left;padding:7px;border-bottom:1px solid #dbe5ef;overflow-wrap:anywhere}
    th{background:#eef5fa}table{width:100%;border-collapse:collapse;font-size:13px}
    tr{break-inside:avoid}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;break-inside:avoid}
    .pair button{border:1px solid #dae3ec;border-radius:8px}p{white-space:pre-line}
    @media screen and (max-width:640px){.pair{grid-template-columns:1fr}}
    </style>${ZOOM_HTML}</head><body><header>VisionBench　／　${mode}　 ·　${ymd()}
    <h1>${escH(q.name)}</h1>${escH(q.customer)}　·　${escH(q.task)}　·　${escH(r.route)}</header>`];
  if (internal && c.sampling_plan) parts.push("<h2>取樣初評快照 · 獨立試算</h2><p>"+escH(c.sampling_plan)+"</p>");
  if (internal && Array.isArray(c.validation) && c.validation.length) {
    parts.push("<h2>精度驗證 · 僅列本批</h2>");
    for (const entry of c.validation) parts.push("<p>"+["day","type","batch","condition","criteria","summary","verdict"].map(k=>escH(entry[k])).join("<br>")+"</p>");
  }
  if (q.other_tasks?.length) parts.push("<p>另需獨立驗證，不含於本案初篩　" + escH(q.other_tasks.join("、")) + "</p>");
  if (c.provided && Object.keys(c.provided).length) {
    parts.push("<h2>客戶自備配件（不計入採購數量與報價）</h2>");
    parts.push(table(["型號", "數量"], Object.entries(c.provided).map(([m, n]) => ({ 型號: m, 數量: n }))));
  }
  if (internal && c.supply) parts.push("<p>採購分工　" + escH(c.supply) + "</p>");
  if (checklistOnly(c)) {
    for (const issue of shortages(c)) parts.push("<p>" + escH(issue) + "</p>");
    parts.push("<h2>設備清單 · 尚未驗算</h2><p>未確認相容性，請依實際設備重新評估。</p>", table(internal ? COLUMNS : PUBLIC, rows));
    if (internal) {
      parts.push("<h2>複核項目</h2><p>" + escH(r.warn.join(" ／ ")) + "</p>");
      parts.push("<h2>實測紀錄</h2>" + table(TESTS, c.tests) + "<p>" + escH(c.note) + "</p>");
    }
    return parts.join("") + "</body></html>";
  }
  // 這些欄位在 Python 是 float（80.0 印成「80.0」）
  const f = (v) => (typeof v === "number" ? pyRepr(v) : v);
  const details = [["定位誤差 ±mm", "position" in q ? f(q.position) : 0], ["工件 mm", `${f(q.width)} × ${f(q.height)}`], ["定位餘量", `${f(q.margin)}%`], ["WD / 高度變化 mm", `${f(q.wd)} / ${f(q.depth)}`],
    ["特徵 mm / 取樣 px", `${f(q.defect)} / ${f(q.px)}`], ["移速 mm/s", f(q.speed)], ["曝光 µs", f(q.expo)],
    ["容許拖影 px", f(q.motion_px ?? 1)], ["全公差帶 mm", f(q.tol ?? 0)], ["取樣比及次像素係數", `${pyFormat(q.ratio ?? 10, "g")} 比 1 ／ ${pyFormat(q.subpix ?? 1, "g")}`],
    ["處理時間 ms／張或幀", f(q.proc)], ["並行路數", q.parallel ?? 1], ["每件張數", q.task !== LINE_TASK ? q.shots ?? 1 : "逐幀"], ["連拍峰值 fps", q.peak ? f(q.peak) : "未指定"],
    ["台數", q.count], ["通訊", q.net], ["材質", q.surface],
    ["光源高度 mm", f(q.light_height)], ["FH AI", q.ai]];
  if (q.task === CODE_TASK) details.push(["碼種", q.code], ["標記", q.mark]);
  if (q.task !== LINE_TASK) details.push(["需求 fps", f(q.fps)]);
  parts.push("<h2>需求與估算</h2>");
  parts.push("<p>整站時間為單視點估算。線掃以幀長和移速換算週期。面掃計入曝光及已知 PC 傳輸時間，實際讀出、緩衝及控制器延遲需量測。</p>");
  for (const [key, k] of Object.entries(STATS)) if (r.stats[key] != null) details.push([k, pyFormat(r.stats[key], ".4g")]);
  parts.push(table(["項目", "數值"], details.map(([k, v]) => ({ 項目: k, 數值: v }))));
  parts.push("<div class='pair'>" + figureButton(side(q, r), "fig") + figureButton(overhead(q, r), "fig") + "</div>");
  parts.push("<h2>選型依據與限制</h2><p>" + escH(r.source) + "　" + escH(r.basis) + "</p>");
  parts.push("<p>" + escH(r.bad.length ? "規格不符，僅供檢討" : "初選，需以實際工件驗證") + "</p>");
  for (const msg of [...r.bad, ...r.warn]) parts.push("<div>• " + escH(msg) + "</div>");
  parts.push("<h2>設備清單</h2>" + table(internal ? COLUMNS : PUBLIC, rows));
  if (internal) {
    parts.push(`<p>成本 ${escH(total(rows, "單位成本"))}　報價 ${escH(total(rows, "單位報價"))}　預算 ${escH(f(q.budget))} TWD</p>`);
    parts.push("<h2>實測紀錄</h2>" + table(TESTS, c.tests) + "<p>" + escH(c.note) + "</p>");
    parts.push("<h2>資料版本</h2>" + Object.entries(c.versions).map(([k, v]) => `<div>${escH(k)}　${escH(String(v).slice(0, 16))}</div>`).join(""));
  }
  parts.push("<p>光源為試打建議。取像規格不代表整站節拍，需驗證光學、演算法與通訊。</p></body></html>");
  return parts.join("");
}
