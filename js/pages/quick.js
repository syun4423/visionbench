// 實務速算（對應 Python views/quick.py）：左邊 6 組條件，右邊 10 個步驟即時更新。
import { esc, h } from "../core/dom.js";
import { S as SS, go } from "../core/session.js";
import { ValueError, pyFormat } from "../core/py.js";
import { FOCALS, FORMATS, NG, OK, SENSORS, WARN, run, verdict } from "../quick/quick.js";
import { LINE_TASK, TASKS } from "../selection/engine.js";
import { fromQuick } from "../selection/journey.js";
import { stage, switchFamily } from "../selection/workspace.js";
import { pageHeader } from "../ui/common.js";
import { cols, makeForm } from "../ui/form.js";

const MARK = { ok: "✓", warn: "!", ng: "✕" }, WORD = { ok: "可行", warn: "注意", ng: "不行" };
const num = (x, d = 2) => (d ? pyFormat(x, `,.${d}f`).replace(/0+$/, "").replace(/\.$/, "") : pyFormat(x, ",.0f"));
const pair = (v, d = 1) => `${num(v[0], d)} × ${num(v[1], d)}`;
const g = (x) => pyFormat(x, "g");

function card(no, title, status, body, note = "", o = {}) {
  const tag = status ? `<span class='qk-badge qk-${status}'>${MARK[status]} ${WORD[status]}</span>` : "";
  return `<section class='qk-card qk-s-${status || "info"}${o.wide ? " qk-wide" : ""}${o.third ? " qk-third" : ""}'>` +
    `<header><span class='qk-no'>${no}</span><h4>${esc(title)}</h4><span class='qk-tools'>${o.help || ""}${tag}</span></header>` +
    `<div class='qk-body'>${body}</div>` + (note ? `<p class='qk-note'>${note}</p>` : "") + "</section>";
}

const DEFINE = {
  "視野怎麼算？": ["視野 FOV（Field of View）", "相機一張影像實際拍到的物體範圍，寬 × 高，單位 mm。這裡算的是「需要的視野」：要涵蓋工件，再加上工件位置變動的最小範圍。"],
  "需要像素怎麼算？": ["需要像素（解析度）", "感測器在水平、垂直方向各至少要有幾個像素點（px），取樣特徵才能在影像上佔到設定的像素數。用來挑相機。"],
  "物方解析度和步驟 2 有什麼不同？": ["物方解析度（不等於量測準確度）", "影像上一個像素對應到物體上的實際長度，單位 µm/px 或 mm/px。數字越小，看得越細。"],
  "簡化版和完整版差在哪？": ["焦距 f", "鏡頭的光學焦距，單位 mm。在同一個工作距離下，焦距越長，視野越小、放大越多。這一步算出要拍到需要的視野，理論上該用幾 mm 的鏡頭。"],
  "為什麼取短一點的焦距？": ["市售焦距、工作距離 WD、實際視野", "市售焦距是買得到的鏡頭規格；工作距離 WD 是鏡頭到工件的距離（mm）；實際視野是換成市售焦距後，相機真正拍到的範圍。"],
  "像圈要看什麼？": ["像圈（鏡頭格式）", "鏡頭在感測器位置能清楚成像的圓形範圍直徑，單位 mm。型錄上常以 1/2″、2/3″、1″ 等「鏡頭格式」標示。"],
  "什麼時候需要接圈？": ["倍率 m、最近對焦距離、接圈", "倍率 m＝影像在感測器上的大小 ÷ 物體實際大小。最近對焦距離（MOD）是鏡頭不加接圈能對到焦的最短距離（看型錄），決定鏡頭自己能到的最大倍率；接圈是墊在鏡頭與相機之間的空心金屬環，讓鏡頭能對焦得更近。"],
  "景深怎麼看？": ["景深 DOF（Depth of Field）", "工件沿鏡頭方向前後移動時，影像仍然清楚（模糊不超過容許值）的距離範圍，單位 mm。"],
  "曝光上限怎麼來？": ["曝光時間上限", "曝光時間是感測器收光的時間，單位 µs。上限是工件在移動中拍照時，拖影不超過容許像素的最長曝光時間。"],
  "節拍怎麼算？": ["產線節拍（Takt Time）", "產線每一件工件允許花的時間，單位 ms；這一步拿它和視覺系統每一件預估需要的時間（取像 ＋ 處理）比較。"],
  "10:1 法則是什麼？": ["量測解析度（10:1 法則）", "選型時的取樣目標。10:1 初估以全公差帶除以 10 為取樣目標，準確度仍須實測。"],
  "線掃行頻怎麼算？": ["行頻（Line Rate）", "線掃描相機每秒能拍幾行影像，單位 kHz（千行／秒）。行頻不夠時，影像在移動方向會被拉長或漏拍。"],
};
function tip(title, body) {
  const [term, meaning] = DEFINE[title];
  return `<span class='qk-tip' tabindex='0' role='button' aria-label='說明：${esc(title)}'><i>?</i>` +
    `<span class='qk-pop' role='tooltip'><strong>${esc(title)}</strong>` +
    `<span class='qk-pop-def'><span>定義</span><b>${term}</b>：${meaning}</span>${body}<em>點空白處關閉</em></span></span>`;
}
const line = (label, formula, value) => `<div class='qk-line'><span class='qk-l'>${label}</span><code>${formula}</code><b>${value}</b></div>`;

const DEF = { w: 80.0, h: 60.0, pos: 2.0, margin: 10.0, defect: 0.1, dpx: 3.0, sensor: "自動（最小夠用）", ph: 2448, pv: 2048, pitch: 3.45, wd: 300.0,
  f: "自動（依完整式）", adjust: true, mod: 0.0, fnum: 4.0, blur: 2.0, hv: 1.0, speed: 200.0, motion: 1.0, ppm: 60.0, shots: 1, fps: 30.0, proc: 200.0,
  exp: 0.0, measure: false, line: false, tol: 0.05, sub: 0.0, task: null, dist: null, actual: 0.0 };

function inputsOf(S) {
  const custom = S.sensor === "自訂";
  return { width: S.w, height: S.h, position: S.pos, margin: S.margin, defect: S.defect, defect_px: S.dpx, sensor: S.sensor.startsWith("自動") ? "" : S.sensor,
    px_h: custom ? S.ph : 0, px_v: custom ? S.pv : 0, pitch: custom ? S.pitch : 0.0, wd: S.wd, focal: typeof S.f === "string" ? 0 : S.f, fnum: S.fnum,
    blur_px: S.blur, height_var: S.hv, speed: S.speed, motion_px: S.motion, ppm: S.ppm, shots: S.shots, fps: S.fps, process_ms: S.proc,
    tolerance: S.measure ? S.tol : 0.0, subpixel: S.measure ? S.sub : 0.0, line_scan: S.line, adjust_wd: S.adjust, mod: S.mod, exposure_ms: S.exp };
}

function results(s, inputs) {
  const v = verdict(s), fo = s.fov.fov, px = s.pixels, fb = s.focal, ch = s.choose;
  const summary = `<div class='qk-summary qk-s-${v}'><div class='qk-verdict'><span>${MARK[v]}</span>${WORD[v]}</div>` +
    `<dl><div><dt>相機</dt><dd>${esc(px.sensor.split(" · ")[0])} · ${pair(px.px, 0)}</dd></div>` +
    `<div><dt>鏡頭</dt><dd>${ch.focal} mm @ WD ${num(ch.wd)}</dd></div>` +
    `<div><dt>物方解析度</dt><dd>${num(ch.res * 1000, 1)} µm/px</dd></div>` +
    `<div><dt>景深</dt><dd>${num(s.dof.dof, 2)} mm</dd></div>` +
    `<div><dt>曝光上限</dt><dd>${!inputs.speed ? "不限" : num(s.exposure.us, 2) + " µs"}</dd></div>` +
    `<div><dt>節拍餘裕</dt><dd>${num(s.takt.spare)} ms</dd></div></dl></div>`;
  const cards = [];
  const base = [inputs.width + 2 * inputs.position, inputs.height + 2 * inputs.position];
  const extra = fo.map((f, k) => (f - base[k]) / 2);
  cards.push(card("1", "視野 FOV", null, line("需要視野", "(工件 + 2 × 來料偏移) × (1 + 餘量)", `${pair(fo)} mm`), "", { third: true, help: tip("視野怎麼算？", `
<p><b>為什麼是 2 × 來料偏移</b>：工件可能往左偏、也可能往右偏，兩邊都要留，所以乘 2（上下同理）。</p>
<p><b>為什麼還要乘 (1 + 餘量)</b>：2 × 來料偏移只算到工件「平移」到最偏的位置，這時工件邊緣剛好貼著畫面邊界。餘量補的是來料偏移以外、同樣會讓工件跑出畫面或拍不好的因素：</p>
<ul><li><b>工件旋轉</b>：歪 θ 度，外框變成 寬 × cosθ + 高 × sinθ（80 × 60 歪 2° 約多 2 mm）</li>
<li><b>工件尺寸公差</b>、<b>相機支架安裝偏差</b></li>
<li><b>WD 變化</b>：工件或治具高度改變，視野跟著等比例縮放</li>
<li><b>畫面邊緣</b>：四角有暗角、畸變，找邊工具也要看到邊外一點背景</li></ul>
<p class='qk-pop-calc'>目前：只補來料偏移 ${pair(base)} mm → 加 ${num(inputs.margin, 1)}% 後 ${pair(fo)} mm，每邊多約 ${pair(extra)} mm</p>
<table><tr><th>定位方式</th><th>一般餘量</th></tr>
<tr><td>精密治具、定位銷</td><td>5–10%</td></tr>
<tr><td>治具或靠邊，有間隙</td><td>10–15%</td></tr>
<tr><td>輸送帶、導板</td><td>15–25%</td></tr>
<tr><td>散料、任意擺放</td><td>25–50%</td></tr></table>
<p>量測案偏小（解析度優先），有無、讀碼可以偏大。已經把旋轉和安裝偏差算進「來料偏移」的話，餘量填 0，不要重複加。餘量加 10%，解析度也差 10%。</p>`) }));
  const need = px.need, needPx = px.need_px;
  cards.push(card("2", "需要像素", px.status,
    line("需要至少", "視野 ÷ 取樣特徵 × 佔幾像素（進位）", `${pair(needPx, 0)} px`) + line("選用", esc(px.sensor) + (!inputs.sensor ? "（自動）" : ""), `${pair(px.px, 0)} px`),
    px.enough ? "" : px.any_fits ? "目前選的相機像素不夠，請改選較高像素（或改回自動）。" : "代表感測器清單裡都不夠，請分區拼接或放寬瑕疵像素。",
    { third: true, help: tip("需要像素怎麼算？", `
<p><b>視野 ÷ 取樣特徵</b>＝視野裡排得下幾個特徵；只佔 1 像素的瑕疵可能剛好落在兩個像素中間而被稀釋，所以再 <b>× 佔幾像素</b>。水平、垂直各算一次，兩軸都要夠。</p>
<p class='qk-pop-calc'>水平 ${num(fo[0], 1)} ÷ ${num(inputs.defect, 3)} × ${num(inputs.defect_px, 1)} = ${num(need[0], 2)} → 至少 ${num(needPx[0], 0)} px<br>
垂直 ${num(fo[1], 1)} ÷ ${num(inputs.defect, 3)} × ${num(inputs.defect_px, 1)} = ${num(need[1], 2)} → 至少 ${num(needPx[1], 0)} px</p>
<p>像素只能整數，算出來有小數就<b>無條件進位</b>（2448.3 要 2449 px）。</p>
<table><tr><th>情況</th><th>佔幾像素</th></tr>
<tr><td>對比高、只判有無</td><td>2</td></tr><tr><td>一般外觀瑕疵</td><td>3</td></tr>
<tr><td>對比低、要分辨形狀或種類</td><td>4 以上</td></tr></table>
<p>等同先定物方取樣間距（${num(inputs.defect, 3)} ÷ ${num(inputs.defect_px, 1)} = ${num((inputs.defect / inputs.defect_px) * 1000, 1)} µm/px）再除出像素。自動選相機時挑兩軸都夠的最小代表感測器。</p>`) }));
  cards.push(card("3", "物方解析度", s.res.status,
    line("每像素", "實際視野 ÷ 像素數（取較粗的軸）", `${num(ch.res * 1000, 1)} µm/px`) + line("取樣特徵佔", "取樣特徵 ÷ 物方解析度", `${num(s.res.defect_px, 2)} px`),
    `需要至少 ${num(inputs.defect_px, 1)} px。物方解析度用步驟 5 選定鏡頭後的實際視野計算。`, { third: true, help: tip("物方解析度和步驟 2 有什麼不同？", `
<p>同一條關係 <b>物方解析度 = 視野 ÷ 像素數</b>，方向相反：步驟 2 用「需要的視野」推像素來挑相機；這裡用<b>選完鏡頭後的實際視野</b>和<b>相機實際像素</b>回頭驗收。</p>
<p class='qk-pop-calc'>水平 ${num(ch.real[0], 1)} ÷ ${num(px.px[0], 0)} = ${num((ch.real[0] / px.px[0]) * 1000, 1)} µm<br>
垂直 ${num(ch.real[1], 1)} ÷ ${num(px.px[1], 0)} = ${num((ch.real[1] / px.px[1]) * 1000, 1)} µm → 取較粗的 ${num(ch.res * 1000, 1)} µm/px</p>
<p><b>取較粗的軸</b>：瑕疵可能出現在任何方向，以比較差的那一軸為準。</p>
<p><b>取樣特徵 ÷ 物方解析度</b>＝特徵實際佔幾像素，要不小於你設定的 ${num(inputs.defect_px, 1)} px。</p>
<p>兩者會不同的原因：市售焦距只能取短的（WD 固定時視野變大）、感測器長寬比和工件不同、相機像素比需求多。</p>`) }));

  const simpleReal = fb.simple_real;
  const simpleEnd = simpleReal ? `實際視野 ${pair(simpleReal)} mm <b class='qk-${fb.simple_ok ? OK : NG}'>` + (fb.simple_ok ? "夠" : "不夠") + "</b>" : "WD 小於焦距，無法成像";
  const focalHtml = `<p class='qk-axis'>以${fb.axis}方向計算（較緊的軸）：感測器 h = ${num(fb.size, 2)} mm，` +
    `需要視野 FOV = ${num(fb.need, 1)} mm，WD = ${num(fb.wd, 0)} mm，倍率 m = h ÷ FOV = ${num(fb.mag, 4)}</p>` +
    "<div class='qk-versus'><div class='qk-simple'><div class='qk-ver'>簡化版 · 看表時用</div><code class='qk-big'>f ≈ h × WD ÷ FOV</code>" +
    `<div class='qk-calc'>${num(fb.size, 2)} × ${num(fb.wd, 0)} ÷ ${num(fb.need, 1)} = <b>${num(fb.simple, 1)} mm</b></div>` +
    `<div class='qk-pick'>市售取 ${fb.simple_pick || "—"} mm → 在 WD ${num(fb.wd, 0)}：${simpleEnd}</div></div>` +
    "<div class='qk-full'><div class='qk-ver'>完整版 · 不看表時用</div><code class='qk-big'>f = WD × m ÷ (1 + m)</code>" +
    `<div class='qk-calc'>${num(fb.wd, 0)} × ${num(fb.mag, 4)} ÷ ${num(1 + fb.mag, 4)} = <b>${num(fb.full, 1)} mm</b></div>` +
    `<div class='qk-pick'>市售取 ${fb.full_pick || "—"} mm → 理論上涵蓋視野（薄透鏡估算，步驟 5 反算）</div></div></div>` +
    `<div class='qk-gap qk-${fb.gap}'>兩式相差 <b>${num(fb.error, 1)}%</b>（剛好等於 m × 100%）。` +
    (!fb.simple_ok ? "照簡化版選的鏡頭焦距太長，視野不夠" + (fb.gap === OK ? "（差距雖小，但剛好跨過市售焦距的分界）" : "") + "，不看表時一定要用完整版。"
      : fb.gap === OK ? "遠距離，兩式幾乎相同，用簡化版加查表即可。" : "差距明顯：看表的話表上會修正；不看表請用完整版。") + "</div>";
  cards.push(card("4", "焦距：簡化版 vs 完整版", null, focalHtml, "", { wide: true, help: tip("簡化版和完整版差在哪？", `
<table class='qk-pop-vs'><tr><th></th><th>簡化版 · 看表時用</th><th>完整版 · 不看表時用</th></tr>
<tr><th>公式</th><td>f ≈ h × WD ÷ FOV</td><td>m = h ÷ FOV<br>f = WD × m ÷ (1 + m)</td></tr>
<tr><th>假設</th><td>把「鏡頭到感測器的距離」當成焦距，等於物體在很遠處（m 趨近 0）</td><td>薄透鏡成像：鏡頭到感測器 = f × (1 + m)，近拍時鏡頭往外伸，這段有算進去</td></tr>
<tr><th>誤差</th><td>比完整版偏長 m × 100%：m 0.05 → 5%，0.1 → 10%，0.5 → 50%（這是兩式之差）</td><td>仍是薄透鏡估算：公式的物距從鏡頭主平面量起，型錄 WD 從鏡頭前緣量起，實鏡會有差異</td></tr>
<tr><th>怎麼用</th><td>先抓大概焦距，再查鏡頭廠的 FOV／WD 表確認；表格用真實鏡頭資料做的，誤差在查表時被修正</td><td>不查表時用它估焦距與 WD；倍率大於約 0.05（近拍、小視野）時一定用這個，定案前仍以型錄 FOV／WD 確認</td></tr>
<tr><th>用錯會怎樣</th><td>近拍時選到焦距太長的鏡頭 → 視野比需要的小，工件拍不全</td><td>遠距離時兩式幾乎相同，不會有問題</td></tr></table>
<p class='qk-pop-calc'>目前 m = ${num(fb.mag, 4)}：簡化版 ${num(fb.simple, 1)} mm、完整版 ${num(fb.full, 1)} mm，相差 ${num(fb.error, 1)}%</p>`) }));

  const adj = ch.adjusted ? `建議安裝在 ${num(ch.wd)} mm（最低距離向上取到 0.1 mm），安裝後請實拍確認` : `固定 WD ${num(ch.wd)} mm`;
  cards.push(card("5", "選市售焦距，反算視野", ch.status,
    line("焦距", ch.auto ? "不超過完整式結果的最大市售焦距" : "手動指定", `${ch.focal} mm`) + line("最低安裝 WD", "f × (1 + FOV ÷ h)", `${num(ch.install_wd)} mm`) +
    line("實際視野", "h × (WD − f) ÷ f", `${pair(ch.real)} mm`),
    adj + "。" + (ch.covers ? "" : "視野小於需求，請換短焦距或拉遠 WD。"), { help: tip("為什麼取短一點的焦距？", `
<p>市售焦距不連續（4、6、8、12、16、25、35、50、75、100 mm）。完整版算出 ${num(fb.full, 1)} mm，<b>取不超過它的最大值</b>：焦距短，視野大，工件一定拍得到；取長的則視野不夠。</p>
<p><b>剛好的 WD = f × (1 + FOV ÷ h)</b>：由 FOV = h × (WD − f) ÷ f 反推，代表要把相機移到哪裡，視野才剛好等於需求。</p>
<p><b>實際視野 = h × (WD − f) ÷ f</b>：在實際 WD 下兩軸各算一次。</p>
<p class='qk-pop-calc'>${ch.focal} mm 在 WD ${num(ch.wd)} mm → 視野 ${pair(ch.real)} mm</p>
<p>最低安裝距離向上取到 0.1 mm。自動調整時，後續計算都用這個距離。</p>
<p>WD 不能動時（關掉左側開關），請確認視野足夠，距離越遠，每個像素涵蓋的範圍越大，請看步驟 3 是否還過。</p>`) }));

  const ci = s.circle;
  cards.push(card("6", "像圈", ci.status,
    line("感測器對角", "√(寬² + 高²) × 像素尺寸", `${num(ci.diag, 2)} mm`) + line("鏡頭格式至少", "像圈 ≥ 對角", ci.format || "超過 35 mm 片幅"),
    ci.borderline ? "臨界：對角略大於名義格式，請查鏡頭實際像圈與邊緣畫質。" : "鏡頭格式比感測器小，四角會變暗或出現黑角。", { help: tip("像圈要看什麼？", `
<p>鏡頭成像是一個圓（像圈），<b>要能蓋住感測器的對角線</b>，否則四角變暗甚至黑角。</p>
<p class='qk-pop-calc'>√(${num(px.px[0], 0)}² + ${num(px.px[1], 0)}²) × ${num(px.pitch, 2)} µm = ${num(ci.diag, 2)} mm</p>
<table><tr><th>鏡頭格式</th><th>對角約</th></tr>
` + FORMATS.map(([n, c]) => `<tr><td>${n}</td><td>${num(c, 1)} mm</td></tr>`).join("") + `</table>
<p>注意「1 吋」不是 25.4 mm，是沿用真空管時代的命名，實際約 16 mm。鏡頭格式可以比感測器大，不能比較小。</p>
<p><b>臨界</b>：表中是名義格式的近似值。對角只比格式大 0.05 mm 以內（例如 11.01 mm 配 2/3″ 的 11 mm）時列為候選但標注意，請查該鏡頭實際有效像圈、邊緣亮度與解析力。</p>`) }));

  const mo = s.mod, fc = ch.focal;
  let focus, decision, advice;
  if (mo.estimated) { focus = "未填有效的最近對焦距離，先用 0.1 倍估算"; decision = mo.ring ? "可能需要接圈" : "可能不需接圈"; advice = "請填鏡頭型錄的最近對焦距離（MOD）再確認。"; }
  else { focus = `${fc} ÷ (${num(inputs.mod)} − ${fc})`; decision = mo.ring ? "需要接圈" : "不用接圈"; advice = mo.ring ? "請在估算範圍內選擇接圈，裝好後試拍確認。" : "工件在鏡頭的對焦範圍內，可直接調整對焦環。"; }
  if (mo.mag > 0.5) advice += "倍率超過 0.5 倍，建議評估微距或遠心鏡頭。";
  else if (mo.mag > 0.3) advice += "倍率超過 0.3 倍，請實拍確認畫質。";
  const ringRange = mo.ring ? `${num(mo.ring, 3)}～${num(mo.ring_max, 3)} mm` : "不需加裝";
  cards.push(card("7", "對焦倍率與接圈厚度", mo.status,
    line("所需倍率", "焦距 ÷（工作距離 WD − 焦距）", `${num(mo.mag, 4)} 倍`) +
    line("鏡頭最大倍率", "焦距 ÷（最近對焦距離 MOD − 焦距）", mo.estimated ? "約 0.1 倍（粗估）" : `${num(mo.m_max, 4)} 倍`) +
    line("接圈厚度範圍", "最薄 ＝ 焦距 ×（所需倍率 − 鏡頭最大倍率）<br>最厚 ＝ 焦距 × 所需倍率", (mo.estimated ? "暫估 " : "") + ringRange),
    `所需倍率大於鏡頭最大倍率時才需加接圈。${advice}`, { help: tip("什麼時候需要接圈？", `
<p><b>先比較兩個距離。</b>目前工件距離鏡頭 ${num(ch.wd)} mm。
${mo.estimated ? focus : `這支鏡頭最近能對焦到 ${num(inputs.mod)} mm`}。${decision}。</p>
<p>① 需要的倍率 ＝ 焦距 ÷（工作距離 − 焦距）＝ ${fc} ÷（${num(ch.wd)} − ${fc}）≈ ${num(mo.mag, 5)} 倍。</p>
<p>② 鏡頭最大倍率 ＝ 焦距 ÷（最近對焦距離 − 焦距）。${focus}，約 ${num(mo.m_max, 5)} 倍。</p>
<p>③ 需要的倍率超過鏡頭最大倍率時，才要用接圈補足差額。最薄約為「焦距 × 缺少的倍率」，最厚約為「焦距 × 需要的倍率」。</p>
<p class='qk-pop-calc'>${mo.ring ? `最薄約 ${fc} × (${num(mo.mag, 5)} − ${num(mo.m_max, 5)}) ≈ ${num(mo.ring, 3)} mm。最厚約 ${fc} × ${num(mo.mag, 5)} ≈ ${num(mo.ring_max, 3)} mm。` : "目前所需倍率沒有超過鏡頭最大倍率。"}${mo.estimated ? advice : ""}</p>
<p>這是薄透鏡估算。接圈太厚也會無法對焦，請依鏡頭規格選擇厚度並實拍確認。</p>`) }));

  const d = s.dof;
  cards.push(card("8", "景深", d.status,
    line("容許模糊圈 c", "容許模糊 px × 像素尺寸", `${num(d.coc * 1000, 1)} µm`) + line("景深", "2 × F × c × (1 + m) ÷ m²", `${num(d.dof, 2)} mm`) +
    line("高低差需要的 F", "高低差 × m² ÷ (2c(1 + m))", inputs.height_var ? num(d.need_f, 1) : "—"),
    `繞射光斑：目前 ${num(d.airy_now, 1)} µm` + (d.airy_stop ? `，縮光圈到 F${num(d.need_f, 1)} 後 ${num(d.airy_stop, 1)} µm` : "") +
    (d.diffraction ? "，超過 2 個像素，影像會變軟，請實拍確認對比或查 MTF。" : "，未超過 2 個像素。"), { help: tip("景深怎麼看？", `
<p><b>容許模糊圈 c</b>：離開焦點後，一個點會糊成小圓；只要小於 c（這裡用 ${num(inputs.blur_px, 1)} px × ${num(px.pitch, 2)} µm = ${num(d.coc * 1000, 1)} µm）就算清楚。</p>
<p><b>景深 = 2 × F × c × (1 + m) ÷ m²</b>：光圈 F 越大、倍率 m 越小，景深越深。</p>
<p class='qk-pop-calc'>2 × ${num(inputs.fnum, 1)} × ${num(d.coc, 4)} × ${num(1 + ch.mag, 4)} ÷ ${num(ch.mag, 4)}² = ${num(d.dof, 2)} mm</p>
<p><b>高低差需要的 F</b>：把景深設成工件高低差，反解出最少要縮到多少光圈。</p>
<p>代價：F 每大一級（×1.4），進光量減半，曝光要加倍或光源要更亮；F 太大還會因繞射變軟，光斑約 2.44 × 0.55 µm × F(1 + m)：目前 F${num(inputs.fnum, 1)} 為 ${num(d.airy_now, 1)} µm` +
      (d.airy_stop ? `，為了景深縮到 F${num(d.need_f, 1)} 後為 ${num(d.airy_stop, 1)} µm` : "") +
      `。超過 2 個像素（${num(2 * px.pitch, 1)} µm）就會看得出來，要實拍確認對比或查 MTF。</p>`) }));

  const e = s.exposure, resUm = ch.res * 1000, allowUm = inputs.motion_px * resUm, stepUm = inputs.speed / 1000;
  let expCalc, expCheck = "";
  if (inputs.speed) {
    expCalc = `① 容許拖影 ${num(inputs.motion_px, 1)} px<br>② 換成距離：${num(inputs.motion_px, 1)} px × ${num(resUm, 1)} µm = ${num(allowUm, 1)} µm<br>` +
      `③ 工件每 µs 走 ${num(stepUm, 3)} µm（${num(inputs.speed, 0)} mm/s）→ ${num(allowUm, 1)} ÷ ${num(stepUm, 3)} = <b>${num(e.us, 0)} µs</b>`;
    expCheck = e.blur !== null
      ? `<p><b>驗收實際曝光</b>：曝光 ${num(inputs.exposure_ms * 1000, 0)} µs 內工件走了 ${num(inputs.exposure_ms * 1000 * stepUm, 1)} µm ÷ ${num(resUm, 1)} µm = <b>${num(e.blur, 2)} px</b>，${e.over ? "超過" : "沒超過"}容許的 ${num(inputs.motion_px, 1)} px。</p>`
      : "<p>左側填了「實際曝光」，這裡會再驗收實際拖了幾 px。</p>";
  } else expCalc = "移動速度 0（停下來拍）：工件不動就不會拖影，曝光不受限。";
  let expNote;
  if (e.over) expNote = "實際曝光超過上限，拖影超出容許值。請縮短曝光、加亮光源或改用頻閃。";
  else { expNote = e.blur !== null ? "拖影在容許範圍內。" : ""; if (e.us < 50) expNote += "曝光上限低於 50 µs，請確認亮度是否足夠。"; }
  cards.push(card("9", "防糊曝光", e.status,
    line("曝光上限", "容許 px × 物方解析度 ÷ 速度", !inputs.speed ? "工件靜止，無移動限制" : `${num(e.us, 0)} µs`) +
    (e.blur !== null ? line("實際拖影", "速度 × 實際曝光 ÷ 物方解析度", `${num(e.blur, 2)} px`) : ""), expNote, { help: tip("曝光上限怎麼來？", `
<p>拍照的瞬間工件還在移動，曝光越久，影像被拖得越長。這一步算的是：<b>曝光最多能開多久，拖影才不超過你容許的長度</b>。</p>
<p class='qk-pop-calc'>${expCalc}</p>
<p><b>① 容許幾 px 是你自己定的</b>（左側「移動模糊容許 px」），依用途挑：</p>
<table><tr><th>用途</th><th>容許 px</th></tr>
<tr><td>量測、找邊</td><td>0.5 以下</td></tr>
<tr><td>一般外觀瑕疵</td><td>1（預設）</td></tr>
<tr><td>有無、大物件定位</td><td>1～2</td></tr></table>
<p><b>② ③ 用公式算</b>：先把 px 換成實際距離（× 物方解析度），再看工件跑這段距離要多久（÷ 速度）。</p>
${expCheck}
<p><b>注意</b>：拖影只發生在移動方向；用頻閃時，有效曝光是閃光亮的時間；拍移動件要用全域快門相機。算出來低於約 50 µs，光線會不夠，要加亮光源或改用頻閃。</p>`) }));

  const t = s.takt, frame = 1000 / inputs.fps, perShot = t.grab / inputs.shots;
  const timing = inputs.exposure_ms ? `和曝光 ${num(inputs.exposure_ms)} ms 比較，取較長的時間` : "未填曝光，先用相機的拍照間隔估算";
  const balance = t.spare >= 0 ? "還剩" : "超時";
  cards.push(card("10", "產線節拍與檢測時間", t.status,
    line("每件可用時間", "60,000 ÷ 每分鐘生產件數", `${num(t.budget)} ms`) + line("拍照間隔", "1,000 ÷ 相機幀率（fps）", `${num(frame)} ms`) +
    line("單張取像時間", "max（拍照間隔，實際曝光時間）", `${num(perShot)} ms`) +
    line("每件檢測時間", "每件取像張數 × 單張取像時間 ＋ 每件處理時間", `${num(t.used)} ms`) + line("節拍餘裕", "每件可用時間 − 每件檢測時間", `${num(t.spare)} ms`),
    "max 表示取兩者中較長的時間。" + (!inputs.exposure_ms ? "未填曝光時以拍照間隔估算。" : "") + "餘裕為負值表示檢測跟不上產線。", { help: tip("節拍怎麼算？", `
<p>① <b>多久來一件？</b>一分鐘有 60,000 毫秒，除以每分鐘的件數，每件可用 ${num(t.budget)} ms。</p>
<p>② <b>拍一張要多久？</b>相機每秒拍 ${num(inputs.fps)} 張，平均每隔 1,000 ÷ ${num(inputs.fps)} ≈ ${num(frame)} ms 拍一張。${timing}。請填實際可達的幀率。</p>
<p>③ <b>一件要花多久？</b>每張耗時乘上張數，再加一次整件的處理時間。這裡假設先拍完再處理。</p>
<p class='qk-pop-calc'>${num(perShot)} ms × ${inputs.shots} 張 ＋ ${num(inputs.process_ms)} ms ≈ ${num(t.used)} ms。每件${balance} ${num(Math.abs(t.spare))} ms。</p>
<p>超過可用時間就跟不上。用掉超過 80% 會提醒你預留觸發、通訊和機構等待時間。取像與處理若能同時進行，實際耗時可能更短。</p>`) }));

  if (s.measure) {
    const me = s.measure;
    cards.push(card("+", "量測 10:1", me.status,
      line("取樣目標", "公差帶 (2 × 公差) ÷ 10", `${num(me.target * 1000, 1)} µm`) + line("物方解析度", "步驟 3", `${num(me.res * 1000, 1)} µm`) +
      line("次像素後", "物方解析度 × 次像素可信 px", inputs.subpixel ? `${num(me.effective * 1000, 1)} µm` : "未使用"),
      "只靠次像素才達標時標注意，需用 GR&R 驗證。", { help: tip("10:1 法則是什麼？", `
<p>以公差帶的 1/10 作為取樣目標，達標後仍需校正與驗證。公差 ±${num(inputs.tolerance, 4)} mm，公差帶 = 2 × 公差，再 ÷ 10。</p>
<p class='qk-pop-calc'>2 × ${num(inputs.tolerance, 4)} ÷ 10 = ${num(me.target * 1000, 1)} µm；目前每像素 ${num(me.res * 1000, 1)} µm</p>
<p><b>次像素</b>：使用相近條件下的工具規格或打樣資料。未知填 0，表示不採用次像素加成。</p>
<p>只靠次像素才達標時，正式上線前要做 GR&R（重複性與再現性）驗證。</p>`) }));
  }
  if (s.line) {
    const li = s.line;
    cards.push(card("+", "線掃行頻", null,
      line("行頻", "速度 ÷ 物方解析度 ÷ 1,000", `${num(li.rate, 2)} kHz`) + line("每行像素", "視野寬 ÷ 物方解析度", `${num(li.pixels, 0)} px`), "", { help: tip("線掃行頻怎麼算？", `
<p>線掃相機一次只拍一條線，靠工件移動拼出整張圖。要讓移動方向與橫向的取樣距離相同，<b>每移動一個像素對應的實際距離就要拍一行</b>。</p>
<p class='qk-pop-calc'>${num(inputs.speed, 0)} mm/s ÷ ${num(ch.res, 4)} mm ÷ 1,000 = ${num(li.rate, 2)} kHz</p>
<p><b>每行像素 = 視野寬 ÷ 物方解析度</b>，用來挑線掃相機的解析度（常見 2k、4k、8k、16k）。</p>
<p>相機最高行頻要大於這個值；速度會變動時，用編碼器觸發每一行，比固定行頻穩定。</p>`) }));
  }
  return summary + "<div class='qk-grid'>" + cards.join("") + "</div>";
}

import {lab} from "./precision.js";
export function render(app) {
  const S = SS.page("quick", DEF);
  const out = h("div"), handoff = h("div");
  function update() {
    const inputs = inputsOf(S);
    let s;
    try { s = run(inputs); } catch (e) {
      out.replaceChildren(h("div.note.err", {}, e instanceof ValueError ? e.message : "輸入值不合理"));
      handoff.replaceChildren();
      return;
    }
    out.innerHTML = results(s, inputs);
    drawHandoff(inputs, s);
  }
  // 帶入實際型號選型
  function drawHandoff(inputs, s) {
    const ch = s.choose, tasks = Object.keys(TASKS);
    const autoTask = inputs.line_scan ? LINE_TASK : SS.get("precision_plan")?.primary === "對位定位" ? "對位定位" : inputs.tolerance ? "尺寸量測" : "表面刮傷";
    if (!tasks.includes(S.task) || S._autoTask !== autoTask) { S.task = autoTask; S._autoTask = autoTask; }
    const dists = [...new Set([inputs.wd, ch.wd])];
    if (!dists.includes(S.dist)) S.dist = dists[0];
    // 數字欄只更新下方摘要與按鈕，不重建欄位（避免輸入時失去焦點）；其他選項改變才整段重建
    const NUMS = new Set(["actual", "qkWait", "qkFrame", "qkPeak"]);
    const dyn = h("div");
    const H = makeForm(S, (k) => (NUMS.has(k) ? refresh() : drawHandoff(inputsOf(S), s)));
    let frameField = null;
    function refresh() {
      const actual = inputs.exposure_ms || S.actual;
      const target = fromQuick(inputs, S.dist, actual, S.task);
      // 選型補充條件（不影響上方速算）
      if (S.qkFrame === undefined || S._frameFor !== target.proc) { S.qkFrame = target.proc; S._frameFor = target.proc; frameField?.input.refresh(); }
      S.qkWait ??= 0; S.qkPeak ??= 0;
      target.wait_ms = S.qkWait;
      if (S.task === LINE_TASK) target.proc = S.qkFrame; else target.peak = S.qkPeak;
      const ready = actual >= 0.00001 && target.fps >= 0.01 && (S.task !== LINE_TASK || inputs.speed > 0);
      dyn.replaceChildren(
        h("p.muted", {}, S.task === LINE_TASK ? `曝光 ${g(target.expo)} µs · 每幀長 ${g(target.height)} mm · 每幀處理 ${g(target.proc)} ms`
          : `曝光 ${g(target.expo)} µs · 平均 ${g(target.fps)} 張／秒 · 每張平均處理 ${g(target.proc)} ms · 全公差帶 ${g(target.tol)} mm。保留定位偏差與餘量，型號、光圈與打光另行確認。`),
        ready ? "" : h("div.note", {}, "請確認曝光至少 0.01 µs、平均需求至少 0.01 fps，線掃需有移動速度。"),
        h("div.btnrow", {},
          h("button.btn", { disabled: !ready, onclick: () => stage(target) }, "工業相機方案"),
          h("button.btn", { disabled: !ready || S.task === LINE_TASK, onclick: () => stage(switchFamily(target, "套裝視覺")) }, "套裝視覺方案"),
          h("button.btn", { disabled: !ready, onclick: () => { stage(target, false); SS.set("wizard_current", true); go("wizard"); } }, "案件選型與比較")));
    }
    refresh();
    frameField = S.task === LINE_TASK ? H.num("qkFrame", "每幀處理 ms", { min: 0 }) : null;
    const extra = h("details", { open: S._extraOpen || null, ontoggle: (e) => { S._extraOpen = e.target.open; } }, h("summary", {}, "選型補充條件（不影響上方速算）"),
      H.num("qkWait", "通訊與機構等待 ms", { min: 0 }),
      frameField || H.num("qkPeak", "連拍峰值 fps（0 略過）", { min: 0 }),
      h("p.muted", {}, `容許拖影 ${g(inputs.motion_px)} px。連拍峰值是需求，相機幀率由產品規格另行比對。`));
    handoff.replaceChildren(h("h4", {}, "帶入實際型號選型"),
      H.select("task", "檢測目的", tasks),
      H.radio("dist", "採用工作距離", dists.map((v) => [`${g(v)} mm` + (v === inputs.wd ? "（原始）" : "（速算建議）"), v])),
      inputs.exposure_ms ? "" : H.num("actual", "試算曝光 ms（未知時需補填才可帶入）", { min: 0, fmt: "%.5f" }),
      extra, dyn);
  }

  const F = makeForm(S, (key)=>{
    if (["defect","dpx","measure","tol","sub"].includes(key) && SS.has("precision_plan")){
      SS.del("precision_plan"); app.querySelector(".precision-note")?.remove();
    }
    update();
  });
  const custom = h("div"), measureBox = h("div");
  const drawCustom = () => custom.replaceChildren(S.sensor === "自訂" ? h("div.fcols.n3", {}, F.int("ph", "水平像素", { min: 1, max: 20000 }), F.int("pv", "垂直像素", { min: 1, max: 20000 }), F.num("pitch", "像素 µm", { min: 0.5, max: 20 })) : "");
  const drawMeasure = () => measureBox.replaceChildren(S.measure ? cols(F.num("tol", "公差 ± mm", { min: 0.0001, max: 100, fmt: "%.4f" }), F.num("sub", "次像素可信 px", { min: 0, max: 1, step: 0.05, help: "0 表示不使用次像素" })) : "");
  const sensor = F.select("sensor", "相機感測器", ["自動（最小夠用）", ...SENSORS.map((s) => s[0]), "自訂"]);
  sensor.addEventListener("change", drawCustom);
  const measure = F.toggle("measure", "量測案 10:1");
  measure.addEventListener("change", drawMeasure);
  drawCustom(); drawMeasure();
  const grp = (t) => h("div.qk-group", {}, t);
  const inputs = h("div.qk-inputs", {},
    grp("1 · 工件與取樣"),
    cols(F.num("w", "工件寬 mm", { min: 0.1, max: 5000 }), F.num("h", "工件高 mm", { min: 0.1, max: 5000 })),
    cols(F.num("pos", "來料偏移 ± mm", { min: 0, max: 500 }), F.num("margin", "視野餘量 %", { min: 0, max: 100 })),
    cols(F.num("defect", "取樣特徵 mm", { min: 0.001, max: 100, fmt: "%.3f" }), F.num("dpx", "特徵佔幾像素", { min: 1, max: 10, step: 0.5, help: "對比高約 2、一般 3、對比低 4" })),
    grp("2 · 相機與鏡頭"), sensor, custom,
    cols(F.num("wd", "工作距離 WD mm", { min: 10, max: 5000 }), F.select("f", "市售焦距", ["自動（依完整式）", ...FOCALS], { fmt: (x) => (typeof x === "string" ? x : `${x} mm`) })),
    F.toggle("adjust", "選定焦距後移動 WD，讓視野足夠", { help: "市售焦距不連續，焦距取短一點後視野會變大。開啟時將最低 WD 向上取到 0.1 mm。" }),
    F.num("mod", "鏡頭最短對焦距離 MOD mm（看型錄）", { min: 0, max: 10000, step: 10, help: "用來判斷要不要接圈。不知道就填 0，會以一般定焦鏡 m ≈ 0.1（MOD ≈ 11 × 焦距）粗估。" }),
    grp("3 · 景深"),
    h("div.fcols.n3", {}, F.num("fnum", "光圈 F", { min: 1, max: 32, step: 0.5 }), F.num("blur", "容許模糊 px", { min: 0.5, max: 5, step: 0.5 }),
      F.num("hv", "高低差 mm（總範圍）", { min: 0, max: 200, help: "填最高到最低的總範圍：±1 mm 要填 2 mm" })),
    grp("4 · 移動與節拍"),
    cols(F.num("speed", "移動速度 mm/s", { min: 0, max: 20000, help: "停止後取像填 0" }), F.num("motion", "移動模糊容許 px", { min: 0.1, max: 5, step: 0.1 })),
    cols(F.num("ppm", "產線 件／分", { min: 0.1, max: 10000 }), F.int("shots", "每件取像張數", { min: 1, max: 50 })),
    cols(F.num("fps", "相機幀率 fps", { min: 0.1, max: 10000 }), F.num("proc", "每件處理 ms", { min: 0, max: 60000 })),
    F.num("exp", "實際曝光 ms", { min: 0, max: 10000, step: 0.1, help: "相機實際設定的曝光時間。不知道填 0：節拍只算畫面週期，也不比較拖影。" }),
    grp("5 · 依案件（勾選才算）"),
    cols(measure, F.toggle("line", "線掃行頻")), measureBox);

  update();
  app.replaceChildren(...pageHeader("案件評估 › 實務速算", "實務速算",
    "不查型錄、不看鏡頭表，只用數字把 2D 面掃案件從需求算到節拍。輸入左邊 6 組條件，右邊 10 個步驟即時更新；焦距同時列出簡化版與完整版；公式旁的 ? 圖示點開有說明。"),
  h("details",{},h("summary",{},"檢測類型與複合評估　·　尺寸量測 / 瑕疵檢測 / 對位定位"),lab("quick",entry=>{
    Object.assign(S,{defect:entry.span,dpx:entry.count,measure:!!entry.tol,sub:0,tol:entry.tol||S.tol});
    SS.set("precision_plan",entry);
    render(app);
  })),
  ...(SS.get("precision_plan")?[h("div.note.precision-note",{style:"white-space:pre-line"},"已套用取樣快照。下方使用等效特徵，單軸示例不取代實際視野。修改需求後請重新套用。\n"+SS.get("precision_plan").summary)]:[]),
  h("div.qk-layout", {}, inputs, h("div", {}, out, h("p.muted", {}, "代表感測器與市售焦距只用來試算，實際型號請到方案評估或選型引導比對。"), handoff)));
}
