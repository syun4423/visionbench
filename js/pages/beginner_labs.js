// 新手入門的章內練習（對應 Python mvtk/beginner_labs.py）。讀取評估結果，練習不寫入正式案件。
import { h } from "../core/dom.js";
import { pyFormat } from "../core/py.js";
import { S } from "../core/session.js";
import LEARN from "../data/learn.js";
import { ITEMS } from "../selection/catalog.js";
import { checked } from "../selection/bench.js";
import { driverOptions, evaluate } from "../selection/engine.js";
import { equipment } from "../selection/projects.js";
import { figure, section } from "../ui/common.js";
import { download, slider as stSlider, staticTable as table } from "../ui/form.js";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const g = (x) => pyFormat(x, "g");
const comma = (x) => pyFormat(x, ",.0f");

const svgBox = (body, height) => figure(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 ${height}">${body}</svg>`);
const label = (x, y, t) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="17" fill="#233444">${esc(t)}</text>`;

export function flow(steps, focus = null) {
  const w = 750 / steps.length;
  const parts = steps.map((t, i) => {
    const x = 5 + i * w;
    return `<rect x="${x + 9}" y="10" width="${w - 18}" height="52" rx="8" fill="${focus === i ? "#ffdda0" : "#e2f2ef"}" stroke="#36645f"/>` +
      label(x + w / 2, 42, t) + (i ? label(x, 42, "→") : "");
  });
  return svgBox(parts.join(""), 72);
}

// ── 小元件（對應 st.slider／selectbox／radio／toggle／checkbox／multiselect）
function slider(P, key, lab, min, max, def, step = 1) {
  P[key] ??= def;
  return stSlider(lab, { min, max, step, value: P[key] }, (v) => { P[key] = v; P._redraw(); });
}
function select(P, key, lab, options) {
  if (!options.includes(P[key])) P[key] = options[0];
  const s = h("select", {}, options.map((o) => h("option", { selected: o === P[key] }, o)));
  s.addEventListener("change", () => { P[key] = s.value; P._redraw(); });
  return h("label.field", {}, h("span", {}, lab), s);
}
function radio(P, key, lab, options) {
  if (!options.includes(P[key])) P[key] = options[0];
  const name = "lab" + key;
  return h("div.field", {}, h("span", {}, lab), h("div.radios", { role: "radiogroup" }, options.map((o) => {
    const r = h("input", { type: "radio", name, checked: o === P[key] });
    r.addEventListener("change", () => { P[key] = o; P._redraw(); });
    return h("label", {}, r, o);
  })));
}
function toggle(P, key, lab, def, cls = "label.toggle.field-toggle") {
  P[key] ??= def;
  const c = h("input", { type: "checkbox", checked: P[key] });
  c.addEventListener("change", () => { P[key] = c.checked; P._redraw(); });
  return h(cls, {}, c, lab);
}
const check = (P, key, lab) => toggle(P, key, lab, false, "label.check");
function multi(P, key, lab, options) {
  P[key] ??= [];
  return h("div.field", {}, h("span", {}, lab), h("div.radios", {}, options.map((o) => {
    const c = h("input", { type: "checkbox", checked: P[key].includes(o) });
    c.addEventListener("change", () => { P[key] = c.checked ? [...P[key], o] : P[key].filter((x) => x !== o); P._redraw(); });
    return h("label.check", {}, c, o);
  })));
}
const p = (...kids) => h("p", {}, ...kids);
const b = (t) => h("b", {}, t);
const cap = (t) => h("p.muted", {}, t);
const cols = (...kids) => h(`div.fcols.n${kids.length}`, {}, kids);

// ── 合成灰階圖
const W = 320, HH = 200;
function sample(threshold, roi = true, scratch = true, bright = false, levels = null) {
  const gray = new Uint8Array(W * HH), mask = new Uint8Array(W * HH);
  let outside = 0, area = 0;
  for (let y = 0; y < HH; y++) for (let x = 0; x < W; x++) {
    const part = x >= 28 && x < 292 && y >= 22 && y < 178;
    const [surface, mark] = levels || [146 + Math.floor(x / 6), 74];
    let v = part ? surface : 32;
    if (scratch && x > 80 && x < 238 && Math.abs(y - 62 - (x - 80) * 0.45) < 2) v = mark;
    v &= 255;
    const i = y * W + x;
    gray[i] = v;
    let m = bright ? v > threshold : v < threshold;
    if (roi) m = m && part;
    if (m) { mask[i] = 1; area++; if (!part) outside++; }
  }
  return { gray, mask, outside, area };
}
function image(pixels, caption, rect = null, scale = 1) {
  const c = h("canvas", { width: W, height: HH });
  const ctx = c.getContext("2d"), img = ctx.createImageData(W, HH);
  for (let i = 0; i < pixels.length; i++) { const v = pixels[i] * scale; img.data.set([v, v, v, 255], i * 4); }
  ctx.putImageData(img, 0, 0);
  if (rect) { ctx.strokeStyle = "#ffbd37"; ctx.lineWidth = 2; ctx.strokeRect(rect[0] + 0.5, rect[1] + 0.5, rect[2] - rect[0], rect[3] - rect[1]); }
  return h("figure.st-image", {}, c, h("figcaption", {}, caption));
}

// ── 各章練習
const FAULTS = {
  "到位卻沒有新照片": [0, "看感測器指示燈與觸發計數。手動取像正常時，查觸發線、極性及延遲。"],
  "有影像但完全黑": [1, "固定一件蓋板，開連續光確認亮度，再看頻閃脈衝有沒有落在曝光期間。"],
  "整張影像失焦": [2, "停止輸送，確認物距和對焦環，再比較中心與四角。"],
  "畫面清楚卻把治具判成瑕疵": [3, "疊上檢查框，核對定位偏移和灰階門檻。"],
  "畫面 NG 卻沒剔除": [4, "核對結果編號、PLC 收到的訊號、剔除延遲與工件位置。"],
};
function system(P) {
  const sel = select(P, "fault", "選一種現場異常，找出先查的位置", Object.keys(FAULTS));
  const [i, hint] = FAULTS[P.fault];
  return [sel, flow(["感測器觸發", "光源同步", "鏡頭與相機", "影像處理", "PLC 剔除"], i), p(b("先查橙色區段"), "　" + hint)];
}

function judgement(P) {
  const ctl = cols(slider(P, "gray", "灰階門檻", 0, 255, 105), slider(P, "limit", "判 NG 的白點數下限", 10, 2000, 400, 10),
    h("div", {}, toggle(P, "roi", "只檢查框內 ROI", true), toggle(P, "mark", "加入刮傷", true)));
  const t = P.gray, roi = P.roi, scratch = P.mark;
  const { gray, mask, outside, area } = sample(t, roi, scratch);
  const imgs = cols(image(gray, "① 原圖（灰階）"), image(gray, roi ? "② 黃框內" : "② 全畫面", roi ? [28, 22, 291, 177] : null), image(mask, `③ 灰階小於 ${t} 的點`, null, 255));
  const reject = area >= P.limit;
  const result = (reject ? "NG" : "OK") + (reject === scratch ? "，判定相符" : reject ? "，誤殺良品" : "，漏掉刮傷");
  return [ctl, imgs, p(b(result), `　工件 ${comma(area - outside)} 點 ＋ 背景 ${comma(outside)} 點 ＝ ${comma(area)} 點，達 ${comma(P.limit)} 點判 NG。`),
    cap("合成圖只練習判定，未按實物比例繪製。刮傷灰階 74、背景 32。試著先降到 60，再回到 105，關掉刮傷和 ROI。"),
    table(["任務", "方法", "怎麼做"], [["量蓋板寬", "邊緣檢測", "找左右亮度突變的位置，校正後換算 mm"], ["蓋板歪斜", "形狀比對", "先找定位孔，再讓 ROI 跟著移動與旋轉"],
      ["逐塊找污點", "Blob", "把相連白點分組，檢查最大一塊"], ["讀印刷批號", "OCR", "辨識字元，再核對格式與內容"], ["解 Data Matrix", "讀碼", "依碼制解碼，核對序號"],
      ["髮絲紋混入刮傷", "AI", "收集跨批次樣本，留獨立測試集驗證"]])];
}

function needs(P) {
  const r = radio(P, "axis", "客戶說「0.1 mm」指什麼？", ["寬度", "長度", "還沒說清楚"]);
  const fig = svgBox('<rect x="90" y="14" width="580" height="140" rx="14" fill="#dce7eb"/><rect x="180" y="72" width="350" height="19" rx="9" fill="#48606c"/>' +
    '<path d="M180 48v15m0-7h350m0-8v15M551 72h20m-10 0v19m-10 0h20" stroke="#b45021" stroke-width="2"/>' +
    label(355, 40, "長度 2 mm") + label(609, 88, "寬 0.08 mm") + label(380, 137, "同一條刮傷（示意）"), 166);
  const say = { 寬度: "0.08 < 0.1 mm，依寬度判 OK。後續案例採寬度規格。", 長度: "2 ≥ 0.1 mm，依長度判 NG。還要問最細可能多寬，才能估算看不看得到。",
    還沒說清楚: "先請客戶在樣品上標示量測方向和臨界值，暫不判定。" }[P.axis];
  const items = ["不同批次良品", "典型不良品", "剛好允收與剛好拒收的樣本"];
  const m = multi(P, "samples", "已取得哪些樣本？", items);
  const missing = items.filter((v) => !P.samples.includes(v));
  return [r, fig, p(say), m, p(missing.length ? "還要索取 " + missing.join("、") : "三類都已取得。拍照編號，請客戶簽認每件的結果及判定依據。")];
}

const ROUTES = {
  單片蓋板刮傷: ["面掃取像", "找亮暗差異", "固定視野，試拍四角和不同方向刮傷。"],
  連續金屬捲料: ["線掃逐行成像", "逐段找缺陷", "用編碼器同步走料。速度改變時要保持行距穩定。"],
  量蓋板段差: ["3D 高度圖", "比對基準面", "先建立基準面，再量兩區高度差，驗證反光和遮蔽處。"],
  讀追溯碼: ["讀碼器取像", "依碼制解碼", "確認最小碼元、安靜區與刻印對比，再測移動讀取率。"],
};
function choose(P) {
  const sel = select(P, "task", "改變客戶任務", Object.keys(ROUTES));
  const [source, method, hint] = ROUTES[P.task];
  const ai = check(P, "ai", "另有難用規則描述的外觀缺陷");
  const out = [sel, ai, flow([P.task, source, method, P.ai ? "另測 AI 外觀" : "核對允收規格"]), p(hint)];
  if (P.ai) out.push(p("另留能看清外觀的影像，按批次分開訓練與驗證，比較規則和 AI 的漏檢及誤殺。高度及碼值仍要獨立核對。"));
  return out;
}

const MODES = { 低角度光: [42, 210], 同軸光: [210, 68], 圓頂光: [158, 150], 背光: [28, 28] };
function light(P) {
  const sel = select(P, "light", "換一種打光方式", Object.keys(MODES));
  const sign = radio(P, "sign", "固定灰階門檻 120", ["找亮點", "找暗點"]);
  const [bg, scr] = MODES[P.light], bright = P.sign === "找亮點";
  const { gray, mask, area } = sample(120, true, true, bright, [bg, scr]);
  const msg = area === 621 ? "只挑出刮傷。" : area ? "連表面也入選了，換方向或門檻。" : "沒有選到刮傷，先確認對比和亮暗方向。";
  return [cols(h("div", {}, sel, image(gray, `工件灰階 ${bg}，刮傷 ${scr}`)), h("div", {}, sign, image(mask, "框內挑出的像素", null, 255))),
    p(b(`灰階差 ${Math.abs(bg - scr)}`), "　" + msg), cap("合成亮度示例。試換同軸光並改找暗點。背光下這塊不透光蓋板只剩輪廓，表面刮傷沒有對比。")];
}

function takt(P, n) {
  const ctl = h("div.fcols.n3", {}, slider(P, "ppm", "每分鐘件數", 30, 300, 60, 10), slider(P, "shots", "每件拍幾張", 1, 5, 1), slider(P, "proc", "單張處理（ms）", 10, 500, 150, 10),
    slider(P, "io", "每件通訊（ms）", 0, 100, 20, 5), slider(P, "wait", "每件機構等待（ms）", 0, 500, 80, 10));
  const { ppm, shots, proc, io, wait } = P;
  const parts = { 曝光: (shots * n.t_max) / 1000, 傳輸: shots * n.transfer, 處理: shots * proc, 通訊: io, 機構: wait };
  const total = Object.values(parts).reduce((a, v) => a + v, 0), target = 60000 / ppm, spare = target - total, scale = 700 / Math.max(total, target);
  let x = 30, body = label(380, 23, `每件可用 ${pyFormat(target, ".1f")} ms（紅線）　循序耗時 ${pyFormat(total, ".1f")} ms`);
  const colors = ["#cc9754", "#60a3cf", "#459d87", "#ae85ce", "#e29070"];
  Object.entries(parts).forEach(([name, v], i) => {
    body += `<rect x="${x}" y="40" height="32" width="${v * scale}" fill="${colors[i]}"/><rect x="${10 + i * 150}" y="94" width="12" height="12" fill="${colors[i]}"/>` + label(85 + i * 150, 106, `${name} ${pyFormat(v, ".2f")}`);
    x += v * scale;
  });
  const biggest = Object.entries(parts).reduce((a, e) => (e[1] > a[1] ? e : a))[0];
  return [ctl, svgBox(body + `<path d="M${30 + target * scale} 31v50" stroke="#b52329" stroke-width="3"/>`, 122),
    p(b(`${spare >= 0 ? "剩餘" : "超出"} ${pyFormat(Math.abs(spare), ".1f")} ms`), `　最大耗時是${biggest}。` + (spare > 0 ? "先測最慢一件。" : "試減少張數或縮短最大耗時，再檢查有沒有漏掉必要視點。")),
    cap("各色為每件累計毫秒，極短曝光在圖中可能細到看不見。試改成每分鐘 120 件、拍 3 張，觀察是否超過紅線。")];
}

const PRODUCTS = {
  "PC 自訂刮傷演算法": ["SENTECH", "工業電腦", "現場已有 PC，需保留原圖。核對快門、傳輸頻寬與 SDK。"],
  多面同時檢查: ["多台相容相機", "OMRON FH", "集中維護多個視點。核對控制器埠數、授權和同時觸發負載。"],
  "機上處理、需換鏡頭": ["FHV7 適用鏡頭", "OMRON FHV7", "先查 C 接口版本與照明配置，核對安裝深度和支援的工具。"],
  單站有無檢查: ["單件到位", "OMRON FQ2", "先查視野、距離和 I/O。若要多視點集中管理，再比較 FH。"],
  只讀追溯碼: ["碼面照明", "OMRON FQ-CR", "核對碼種、碼元大小和工作距離。印刷文字另查 OCR。"],
};
function products(P) {
  const sel = select(P, "product", "現場最主要的需求", Object.keys(PRODUCTS));
  const [source, device, why] = PRODUCTS[P.product];
  return [sel, flow([source, device, "PLC 接收結果"], 1), p(b(`${source} → ${device}`), "　" + why),
    table(["情境", "優先評估", "查型錄時先確認"], Object.entries(PRODUCTS).map(([name, [src, dev, note]]) => [name, dev === "工業電腦" ? src : dev, note]))];
}

function scenarios() {
  const c = LEARN.catalog, choices = { "原條件，單台": c.q };
  for (const alt of c.alternatives) choices[alt.text] = { ...c.q, ...alt.changes };
  return choices;
}
const candidates = (q) => evaluate(q).map((row) => checked(q, row));
const bomRows = (q, r) => equipment(q, r).map((x) => [x["品項"], x["型號"], x["數量"]]);

function report(P) {
  const options = scenarios(), names = Object.keys(options);
  const out = [select(P, "plan", "比較型錄條件（獨立於上方的變更練習）", names), radio(P, "lamp", "試拍光源", ["自動", "低角度", "同軸", "半球漫射"])];
  const q = { ...options[P.plan], light_type: P.lamp };
  out.push(flow([`${q.count} 台相機`, `每區 ${g(q.width)} mm`, `WD ${g(q.wd)} mm`, `至少 ${g(q.px)} px`]));
  if (q.count > 1) out.push(p("重疊區要用同一條刮傷跨縫試拍，檢查漏判與重複計數。先確認機架能否調到新距離。"));
  if (q.px < options[names[0]].px) out.push(h("div.note.warn", {}, "這組放寬了像素要求，需客戶同意並用邊界樣本重驗。"));
  let rows = candidates(q);
  if (!rows.length) { out.push(h("div.note.warn", {}, "目前型錄沒有候選。")); return out; }
  const mk = "model." + names.indexOf(P.plan);
  out.push(select(P, mk, "選一台與前兩名比較", rows.map((r) => r.model)));
  let chosen = rows.find((r) => r.model === P[mk]);
  const lamp = ITEMS[chosen.light], drivers = driverOptions(lamp).filter((d) => d in ITEMS), dk = "driver." + lamp.model;
  out.push(select(P, dk, "配對調光器（每支光源用一通道）", drivers));
  if (P[dk] !== chosen.driver) { q.driver = P[dk]; rows = candidates(q); chosen = rows.find((r) => r.model === P[mk]); }
  const channels = ITEMS[P[dk]].channels ?? 1;
  out.push(p(b(`${lamp.kind}光源 ${lamp.model}`), `　每台相機配一支，${q.count} 支光源用 ${channels} 通道調光器需 ${Math.floor((q.count + channels - 1) / channels)} 台。換光後重新試拍，核對每路功率與亮暗方向。`));
  const compare = rows.slice(0, 2).concat(rows.slice(0, 2).includes(chosen) ? [] : [chosen]);
  out.push(table(["型號", "鏡頭", "刮傷涵蓋 px", "初篩或淘汰原因"], compare.map((r) => [r.model, r.lens || "待選",
    r.stats.pixels != null ? String(Math.round(r.stats.pixels * 100) / 100) : "—", r.bad.join("、") || "通過初篩"])));
  if (chosen.bad.length) out.push(p(b("暫不列入 BOM"), "　" + chosen.bad.join("、") + "。試切換條件或另一型號，核對快門和像素。"));
  else {
    out.push(p(b("選配明細"), "　依台數核對鏡頭、傳輸線和照明。"), table(["品項", "型號", "數量"], bomRows(q, chosen)),
      h("button.btn", { type: "button", onclick: () => { P.draft = [P.plan, q, chosen]; P._redraw(); } }, "將這組練習 BOM 帶到第 12 章"));
  }
  if (chosen.warn.length) out.push(cap("需核對　" + chosen.warn.join("、")));
  if (P.draft) out.push(p(`第 12 章目前採用 `, b(P.draft[2].model), `、${P.draft[2].light}、${P.draft[2].driver}。${P.draft[0]}。再次按下帶入才會替換。`));
  return out;
}

function acceptance(P) {
  const out = [];
  let draft = P.draft;
  if (!draft) {
    for (const [name, q] of Object.entries(scenarios())) {
      const cand = candidates(q).find((r) => !r.bad.length);
      if (cand) { draft = [name, q, cand]; break; }
    }
  }
  if (draft) {
    const [name, q, r] = draft, rows = bomRows(q, r);
    out.push(p(b(P.draft ? "第 11 章帶入" : "示範組合，尚未自行帶入"), "　" + name), table(["品項", "型號", "數量"], rows),
      download("下載練習 BOM（CSV）", "VisionBench_練習BOM.csv", () => "\ufeff" + [["品項", "型號", "數量"], ...rows].map((x) => x.map((v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v)).join(",")).join("\n") + "\n", "text/csv"),
      cap("初篩待核對　" + (r.warn.length ? r.warn : ["實物試拍與交期"]).join("、")));
  } else out.push(h("div.note.info", {}, "型錄尚無通過初篩的示範組合，可先練習試拍紀錄。"));
  out.push(p(b("模擬獨立試拍"), "　抽取 100 件良品、20 件不良品。本練習假設允許誤殺率 ≤ 2%，本批漏檢 0 件。"),
    cols(slider(P, "over", "100 件良品中判 NG", 0, 100, 2), slider(P, "miss", "20 件不良品中判 OK", 0, 20, 1)));
  const { over, miss } = P;
  out.push(flow(["良品 100 件", `正確放行 ${100 - over}`, `誤殺 ${over} 件`, `誤殺率 ${pyFormat(over / 100, ".1%")}`], 2),
    flow(["不良品 20 件", `正確攔截 ${20 - miss}`, `漏檢 ${miss} 件`, `漏檢率 ${pyFormat(miss / 20, ".1%")}`], 2));
  const checks = ["業務核對 BOM 數量、線長、電源、支架、授權與交期", "FAE 留存原圖、光源角度、工作距離、曝光和程式版本，測高低點及滿載節拍", "客戶確認邊界樣本、抽樣方式、允收率與異常處置"];
  out.push(...checks.map((v, i) => check(P, "check" + i, v)));
  const pending = checks.filter((_, i) => !P["check" + i]);
  if (miss || over > 2) out.push(p(b("未達練習標準"), "　分開回查誤殺與漏檢原圖，檢查光照、定位及門檻。調整後換新批次複測。"));
  else if (pending.length || !draft) out.push(p(b("本批數字達標"), `　還有 ${pending.length} 項分工待確認。` + (draft ? "" : "缺少初篩組合。")));
  else out.push(h("div.note.ok", {}, "練習完成。實案仍須附上逐件紀錄、異常影像及雙方簽核。"));
  return out;
}

export const APPLICATIONS = {
  system: "SENTECH 搭配 PC 時，分開核對相機收圖數、PC 判定數與 PLC 收件數，找出掉件位置。",
  judgement: "用 OMRON FH 評估蓋板時，先讓定位工具帶動檢查框，再用面積工具比對良品與邊界樣本。",
  needs: "詢問 FQ2 單站檢查時，請客戶連同樣品提供可安裝距離、偏位範圍和 PLC 訊號規格。",
  choose: "單片與捲料可分別查 SENTECH 面掃和線掃。只讀碼時先以原件試 OMRON FQ-CR。量高度另驗證 3D 精度。",
  light: "用 3AM 低角度光從不同方向試照，再與同軸光比較。記錄高度、亮度與曝光，核對調光器負載。",
  resolution: "查 SENTECH 時先核對水平及垂直像素，再查全域快門。總畫素相同的相機，短邊可能拍不夠。",
  lens: "查 Computar 或 VST 的視野表，核對接口、像圈、最近對焦距離和實際機構空間，再拍中心與四角。",
  dof: "用 SENTECH 配 3AM 照明，分別在最高、最低位置拍靜止樣本，再開輸送帶測拖影。頻閃前核對控制器脈寬及負載。",
  takt: "評估 OMRON FH 多視點時，量從觸發到 PLC 確認結果的時間。把機構復位另列，已包含的通訊時間只算一次。",
  products: "外接鏡頭時再查 Computar／VST 的像圈與工作距離。選 3AM 時核對照射範圍、電壓和控制器電流。",
  report: "SENTECH 相機和 VST 鏡頭須成對檢查。先看硬性淘汰原因，通過後再核對光源、線材、主機及跨區同步。",
  acceptance: "拿 SENTECH 實機和選定鏡頭、光源試拍，記錄型號與設定。分區方案另存跨縫照片和兩台相機的觸發時間。",
};
const LABS = { system, judgement, needs, choose, light, products, report, acceptance };

/** 章內練習卡。P 為練習狀態（含 _redraw），n 為範例案件數字。 */
export function lessonLab(key, n, P) {
  const box = h("div.card.lab");
  const draw = () => {
    const kids = [];
    if (key in LABS || key === "takt") kids.push(section("🎚️ 動手試試"), ...(key === "takt" ? takt(P, n) : LABS[key](P)));
    kids.push(h("p", {}, h("b", {}, "代理產品應用"), "　" + APPLICATIONS[key]));
    box.replaceChildren(...kids);
    S.save();
  };
  P._redraw = draw;
  draw();
  return box;
}
