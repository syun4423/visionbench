// 選型引導：工業相機與套裝視覺分開，逐步列出型錄中可搭配的全部部品（對應 Python mvtk/selection/guide.py）
// 規則只用型錄寫明的條件：接口、像圈、介面、適用系列、本體是否已含模組。沒有資料可判斷時標「依需求」或「需確認」。
import { pyFormat, pyRepr } from "../core/py.js";
import { ITEMS } from "./catalog.js";
import { EDGE, SHORT, circleFit, circleNote } from "./circle.js";
import { LENSES, diagonal, driverOptions, mounts } from "./engine.js";
import { inventory, section } from "./finder.js";

export const OK = "相容", ANY = "依需求", CHECK = "需確認", NO = "不適用";
export const ORDER = { [OK]: 0, [ANY]: 1, [CHECK]: 2, [NO]: 3 };
const g = (x) => pyFormat(x, "g");

const step = (title, help, pool, rule = null, o = {}) => ({ title, help, pool, rule, single: false, role: "", base: "", optional: true, ...o });

const memo = new Map();
export function pool(route, ...sections) {
  const key = route + "|" + sections.join("|");
  if (!memo.has(key)) memo.set(key, Object.fromEntries(Object.entries(inventory(route)).filter(([, v]) => !sections.length || sections.includes(section(v)))));
  return memo.get(key);
}
export const lenses = () => Object.fromEntries(Object.entries(inventory("lenses")).filter(([, v]) => section(v) !== "鏡頭配件"));
export const omronLenses = () => ({ ...pool("fq2", "C 接口鏡頭"), ...lenses() });
export const lights = () => ({ ...pool("lights", "環形", "低角度", "條形", "同軸", "半球漫射", "背光", "線光") });
export const omronLights = () => ({ ...pool("fh", "OMRON 照明"), ...pool("fq2", "外部照明"), ...lights() });

export function first(picks, title) {
  const ch = picks[title] || {};
  const k = Object.keys(ch)[0];
  return k !== undefined ? ITEMS[k] || null : null;
}
export const chosen = (picks, title) => Object.keys(picks[title] || {}).filter((m) => m in ITEMS).map((m) => ITEMS[m]);

// ── 相容性規則
export const anyRule = (item) => [ANY, item.note || ""];

export const lensRule = (cameraStep) => (lens, picks) => {
  const cam = first(picks, cameraStep);
  const auto = LENSES.includes(lens.group) || lens.group === "C 接口鏡頭";
  if (!cam) return [ANY, "先選相機，才能核對接口與像圈"];
  if (cam.mount === "內建" || cam.mount === "自動對焦") return [NO, "本體為內建或自動對焦鏡頭，不換裝 C 接口鏡頭"];
  if (!cam.mount) return [CHECK, `${cam.model} 未建接口規格，請依原頁核對`];
  if (String(lens.kind ?? "").startsWith("近攝接圈組")) return [cam.mount === "C" ? OK : NO, "C 接口近攝接圈"];
  const lm = lens.mount ? mounts(lens) : [];
  if (!lm.length) return [CHECK, "型錄未標接口，請查原頁"];
  if (!lm.includes(cam.mount)) return [NO, `接口 ${lm.join("／")}，相機為 ${cam.mount}`];
  let notes = [], status = OK;
  if (cam.mount !== lens.mount) { status = CHECK; notes = [`訂購時指定 ${cam.mount} 接口版本`]; }
  const d = diagonal(cam);
  if (!lens.circle) { status = CHECK; notes.push("型錄未標此型號像圈"); }
  else if (d === null) { status = CHECK; notes.push(`相機未建感測尺寸，像圈 ${g(lens.circle)} mm 需 ≥ 感測對角`); }
  else if (circleFit(d, lens.circle) === SHORT) return [NO, circleNote(d, lens.circle)];
  else { if (circleFit(d, lens.circle) === EDGE) status = CHECK; notes.push(circleNote(d, lens.circle)); }
  if (cam.pitch && lens.px && cam.pitch < lens.px - 0.05) { status = CHECK; notes.push(`相機像素 ${g(cam.pitch)} µm 小於鏡頭對應 ${g(lens.px)} µm`); }
  if (!auto) { status = CHECK; notes.push("特殊用途鏡頭，未參與自動驗算"); }
  return [status, notes.join("；")];
};

export const lensAccessoryRule = (lensStep) => (acc, picks) => {
  const picked = chosen(picks, lensStep), series = new Set(picked.map((v) => v.series ?? null));
  if (acc.fits && acc.fits.length) {
    if (!picked.length) return [ANY, "專用於 " + acc.fits.join("、")];
    // Python 的 set 交集順序不固定；這裡依 fits 的順序列出
    const hit = acc.fits.filter((f) => series.has(f));
    if (hit.length) return [OK, "專用於已選的 " + hit.join("、")];
    return [NO, "專用於 " + acc.fits.join("、")];
  }
  const kind = acc.kind ?? "";
  if (kind === "倍率鏡") return [CHECK, `裝在鏡頭與相機之間，倍率 ${g(acc.mag ?? 0)}×，對應 ${acc.fmt ?? ""}，光量與 F 值同步變化`];
  if (acc.thread) return [CHECK, `依鏡頭前端螺牙核對：${acc.thread}`];
  if (kind === "延伸環") return [ANY, "縮短最近對焦距離、提高倍率，需重算視野與光量"];
  return [ANY, acc.spec ?? ""];
};

export const busRule = (cameraStep) => (item, picks) => {
  const cam = first(picks, cameraStep);
  if (item.group === "原頁查型") return [CHECK, "依 SENTECH p.66–68 與相機介面核對"];
  if (!cam) return [ANY, "先選相機"];
  if (!cam.bus) return [CHECK, `${cam.model} 未建介面規格，請依原頁核對`];
  if (item.kind === cam.bus) return [OK, `${cam.bus} 介面`];
  return [NO, `相機介面為 ${cam.bus || "其他"}`];
};

export const driverRule = (lightStep) => (item, picks) => {
  if (item.group === "原頁查型") return [CHECK, "依 3AM p.55–56 配對表核對通道與電流"];
  const picked = chosen(picks, lightStep).filter((v) => v.ctrl);
  if (!picked.length) return [ANY, "先選 3AM 光源，才能核對配對"];
  const hit = picked.filter((v) => driverOptions(v).includes(item.model)).map((v) => v.model);
  return hit.length ? [OK, "可驅動 " + hit.join("、")] : [NO, "與已選光源不在配對表"];
};

export function lightRule(item) {
  if (item.doc === "FH" || item.doc === "FQ2") return [CHECK, (item.kind ?? "") + "；規格見 OMRON SDNB-029"];
  return [ANY, "依打光方式試打，可到「光源與架設模擬」試算"];
}

const S12 = /S.?12$/;
export function fhRule(item, picks) {
  const host = first(picks, "主機"), cam = first(picks, "相機"), m = item.model, note = item.note || "";
  if (m === "FH-XDM-L") { if (!host) return [ANY, "Lite 主機用"]; return host.model.startsWith("FH-L") ? [OK, "Lite 主機用"] : [NO, "僅 Lite 主機（FH-L）使用"]; }
  if (m === "FH-SM12-XLC" || m === "FH-ADF/M42-10") { if (!cam) return [ANY, "FH-S□12 專用"]; return S12.test(cam.model) ? [OK, "FH-S□12 專用"] : [NO, "僅 FH-S□12 使用"]; }
  if (m === "FZ-S-XLC") { if (!cam) return [ANY, "FH-S□X 系列固定座"]; return /^FH-S.?X/.test(cam.model) ? [OK, "FH-S□X 固定座"] : [NO, "僅 FH-S□X 系列"]; }
  if (m === "FH-UMLIC-08" || m === "FH-UMAI1") {
    if (!host) return [ANY, note];
    const ok = m === "FH-UMLIC-08" ? ["FH-5551", "FH-5552"].includes(host.model) : /^FH-5\d5\d/.test(host.model);
    return [ok ? OK : NO, note];
  }
  if (section(item) === "相機線") {
    if (item.length && item.length > 5) return [CHECK, "超過 5 m 不能用高速模式"];
    return [cam ? OK : ANY, note];
  }
  return [ANY, note];
}

export function fhCameraRule(item, picks) {
  const host = first(picks, "主機");
  if (!host) return [ANY, "選好相機與數量後核對主機埠數"];
  const mp = item.mp || (item.x ? (item.x * item.y) / 1e6 : null);
  if (host.model.startsWith("FH-L") && mp == null) return [CHECK, "Lite 主機限 30／40 萬畫素相機，此型號畫素請查原頁"];
  if (host.model.startsWith("FH-L") && mp > 0.4) return [NO, "Lite 主機限 30／40 萬畫素相機"];
  let note = `${host.model} 最多 ${host.ports} 台相機`;
  if (S12.test(item.model)) note += "；FH p.27 此型號每台主機限接四台";
  return [OK, note];
}

export const HOOD = { "FHV-XHD-S": ["SV-0614V", "SV-0813V", "SV-1214V", "SV-1614V", "SV-2514V"], "FHV-XHD-L": ["SV-0614H", "SV-0814H", "SV-1214H", "SV-1614H", "SV-2514H", "SV-3514H", "SV-5014H"] };
const dashes = (s) => s.split("-").length - 1;

/** 本體已有照明時，外接光源與調光器改為選配。 */
export function builtinLight(camera, picks) {
  if (!camera) return false;
  if (camera.doc === "FQ2" && camera.mount === "內建") return true;
  if (camera.doc === "FHV7" && camera.mount !== "C") return dashes(camera.model) >= 3 || Boolean(picks["照明模組"] && Object.keys(picks["照明模組"]).length);
  return false;
}

// Python f"{x:02}"：整數補零；float 照 repr（6.0 → "6.0"）
const pad2 = (item, k) => { const x = item[k]; return Number.isInteger(x) && !(item._floats || []).includes(k) ? String(x).padStart(2, "0") : pyRepr(x); };
export function fhv7Rule(item, picks) {
  const body = first(picks, "本體"), m = item.model, sec = section(item);
  if (!body) return [ANY, "先選本體"];
  const c = body.mount === "C";
  if (sec === "鏡頭模組") {
    if (c) return [NO, "C 接口本體使用 C 接口鏡頭"];
    const same = (body.focal ?? null) === (item.focal ?? null);
    return [CHECK, `本體已含 S${pad2(body, "focal")} 模組` + (same ? "，此為同焦距備品" : "，另購為更換焦距")];
  }
  if (sec === "照明模組") {
    if (c) return [CHECK, "C 接口本體能否加裝照明模組，請依 FHV7 p.20 核對"];
    const lamp = body.lamp || (dashes(body.model) >= 3 ? body.model.split("-").pop() : "");
    return lamp ? [CHECK, `本體已含 ${lamp} 照明模組，另購為更換`] : [OK, "本體未含照明，可加裝"];
  }
  if (m === "FHV-XHD-LEM") return c ? [NO, "C 接口本體用 FHV-XHD-S／L"] : [OK, "鏡頭模組用防水罩"];
  if (m in HOOD) {
    if (!c) return [NO, "C 接口本體用"];
    const lens = chosen(picks, "鏡頭").map((v) => v.model.split(/\s+/).pop());
    if (!lens.length) return [CHECK, "適用 " + HOOD[m].join("、")];
    return lens.some((x) => HOOD[m].includes(x)) ? [OK, "適用已選鏡頭"] : [NO, "適用 " + HOOD[m].join("、")];
  }
  if (["FHV-XCV", "FHV-XWP-LTM", "FHV-XLS-LTM"].includes(m)) {
    const has = Boolean(picks["照明模組"] && Object.keys(picks["照明模組"]).length) || (!c && dashes(body.model) >= 3);
    return has ? [OK, "照明模組用"] : [NO, "需有照明模組"];
  }
  return [ANY, item.note || ""];
}

export function fqRule(item, picks) {
  const sensor = first(picks, "感測器") || first(picks, "讀碼器"), sec = section(item), note = item.note || "";
  if (sec === "資料單元") {
    if (!sensor) return [ANY, note];
    const ok = /^FQ2-(S3|S4|CH)/.test(sensor.model) || sensor.model.startsWith("FQ-CR");
    return [ok ? OK : NO, "僅 FQ2-S3、S4、CH 與 FQ-CR 可接資料單元"];
  }
  if (sec === "資料單元線") {
    const units = Object.keys(picks["資料單元"] || {});
    if (!units.length) return [NO, "未選資料單元時不需要"];
    const kind = item.kind ?? "";
    const k0 = kind.split(/\s+/)[0];
    if (kind.includes("FQ-SDU") && !units.some((u) => u.startsWith(k0))) return [NO, `搭配 ${k0}`];
    return [OK, note];
  }
  if (item.model === "FQ-XLC") {
    if (!sensor) return [ANY, "C 接口型感測器用底座"];
    if (sensor.mount === "C") return [CHECK, "C 接口型感測器已附一個，另購為備品"];
    return [NO, "僅 C 接口型感測器（FQ2-S□□-13）使用"];
  }
  return [ANY, note];
}

// ── 各平台步驟
function common(cameraStep, lensTitle = "鏡頭", lensPool = lenses, lightPool = lights) {
  return [
    step(lensTitle, "共用鏡頭庫（Computar、VST）。依已選相機核對接口、像圈與對應像素；WD 與視野請到光學相容性驗證試算。", lensPool, lensRule(cameraStep), { role: "lens", base: cameraStep }),
    step("鏡頭配件", "VST 鏡頭配件：系列專用件依已選鏡頭判斷；濾鏡、半反射鏡、稜鏡依前端螺牙核對。", () => pool("lenses", "鏡頭配件"), lensAccessoryRule(lensTitle), { base: lensTitle }),
    step("光源", "共用光源（3AM）" + (lightPool !== lights ? "，另列 OMRON FL／FLV 照明" : "") + "。依檢測目的試打。", lightPool, lightRule, { role: "light" }),
    step("調光器", "依已選 3AM 光源的配對表核對；未建規格的型號請查原頁。", () => pool("lights", "調光器"), driverRule("光源"), { role: "driver", base: "光源" }),
  ];
}

export function hostRule(host, picks) {
  const cameras = picks["相機"] || {}, n = Object.values(cameras).reduce((a, b) => a + b, 0);
  if (!n) return [ANY, `支援最多 ${host.ports} 個埠，可先指定主機`];
  if (n > host.ports) return [NO, `需至少 ${n} 埠，主機只有 ${host.ports} 埠`];
  if (Object.entries(cameras).filter(([m]) => /S.?12$/.test(m)).reduce((a, [, q]) => a + q, 0) > 4) return [NO, "此系列每台主機限四台"];
  for (const m of Object.keys(cameras)) {
    const [status, reason] = fhCameraRule(ITEMS[m], { 主機: { [host.model]: 1 } });
    if (status !== OK) return [status, reason];
  }
  return [OK, `一般取像 ${n} 台，主機 ${host.ports} 埠，另核對高速雙線需求`];
}

export function fhSteps() {
  const secs = ["I/O 線與端子", "螢幕與連接線", "網路與通訊", "AI USB 與授權", "儲存裝置", "開發軟體", "安裝與配件"];
  return [
    step("相機", "FH 專用相機，台數不可超過主機埠數。", () => pool("fh", "相機"), fhCameraRule, { role: "camera", optional: false }),
    step("主機", "FH 視覺控制器。相機台數上限依主機而定。", () => pool("fh", "主機"), hostRule, { single: true, role: "controller", optional: false }),
    ...common("相機", "鏡頭", omronLenses, omronLights),
    step("相機線", "每台相機一條。高速模式單段 5 m 以內，延長單元依原頁核對。", () => pool("fh", "相機線"), fhRule, { base: "相機", optional: false }),
    ...secs.map((s) => step(s, `FH 型錄「${s}」全部品項。`, () => pool("fh", s), fhRule, { base: "主機" })),
  ];
}
export function fhv7Steps() {
  return [
    step("本體", "C 接口本體自配鏡頭；自動對焦本體型號已含鏡頭模組，尾碼 -MC／-W／-R／-IR 表示已含照明模組。", () => pool("fhv7", "C 接口相機", "自動對焦相機"), anyRule, { single: true, role: "camera", optional: false }),
    step("鏡頭模組", "自動對焦本體用，可更換焦距。", () => pool("fhv7", "鏡頭模組"), fhv7Rule, { base: "本體" }),
    step("照明模組", "自動對焦本體用的照明模組。", () => pool("fhv7", "照明模組"), fhv7Rule, { base: "本體" }),
    ...common("本體", "鏡頭", () => ({ ...pool("fhv7", "C 接口鏡頭"), ...lenses() })),
    ...["I/O 線", "網路線", "濾鏡與防水罩", "安裝與配件", "網路與通訊"].map((s) => step(s, `FHV7 型錄「${s}」全部品項。`, () => pool("fhv7", s), fhv7Rule, { base: "本體", optional: !["I/O 線", "網路線"].includes(s) })),
  ];
}
export function fqSteps(reader = false) {
  const core = reader ? "讀碼器" : "感測器";
  const sensors = reader ? () => pool("readers") : () => pool("fq2", "S1 單功能", "S2 標準", "S3 高解析", "S4 檢查＋讀碼", "CH 文字辨識");
  const rest = ["I/O 線", "網路線", "觸控螢幕", "資料單元", "資料單元線", "安裝與配件", "螢幕配件", "網路與通訊"];
  return [
    step(core, "內建鏡頭與照明，視野依型號尾碼（010F／050F／100F／100N）；-13 結尾為 C 接口型，需另配鏡頭。", sensors, anyRule, { single: true, role: "camera", optional: false }),
    ...common(core, "C 接口鏡頭", () => ({ ...pool("fq2", "C 接口鏡頭"), ...lenses() }), omronLights),
    ...rest.map((s) => step(s, `FQ2 型錄「${s}」全部品項。`, () => pool("fq2", s), fqRule, { base: core, optional: s !== "I/O 線" })),
  ];
}
export function pcSteps() {
  const cams = ["面掃相機", "線掃相機", "板級相機", "小型相機", "Camera Link", "CoaXPress", "SWIR", "光纖相機", "特殊相機"];
  return [
    step("相機", "SENTECH 工業相機。面掃、線掃已建規格；其他系列可查原頁並加入清單。", () => pool("cameras", ...cams), anyRule, { single: true, role: "camera", optional: false }),
    ...common("相機"),
    step("影像輸出與擷取", "影像輸出、擷取卡等周邊，依系統架構選配。", () => pool("cameras", "影像輸出"), anyRule),
    step("線材與配件", "依相機介面核對線材；原頁查型的線材請對照型錄頁。", () => pool("cameras", "線材與配件"), busRule("相機"), { base: "相機" }),
  ];
}

export const PLATFORMS = {
  "工業相機": { "SENTECH 工業相機": pcSteps },
  "套裝視覺": { "FH 視覺控制器": fhSteps, "FHV7 智慧相機": fhv7Steps, "FQ2 智慧感測器": () => fqSteps(), "FQ-CR 讀碼器": () => fqSteps(true) },
};
export const COVERS = { "SENTECH 工業相機": ["cameras", "lenses", "lights"], "FH 視覺控制器": ["fh"], "FHV7 智慧相機": ["fhv7"], "FQ2 智慧感測器": ["fq2"], "FQ-CR 讀碼器": ["readers"] };

/** 列出這一步的全部型號與相容性，相容者在前 */
export function rows(st, picks) {
  const out = Object.entries(st.pool()).map(([m, v]) => { const [status, reason] = (st.rule || anyRule)(v, picks); return { model: m, item: v, status, reason }; });
  return out.sort((a, b) => ORDER[a.status] - ORDER[b.status] || (a.model < b.model ? -1 : a.model > b.model ? 1 : 0));
}

/** 整體檢查：必要步驟未選、FH 相機台數超過主機埠數、線材數不足 */
export function warnings(steps, picks) {
  const out = [];
  for (const s of steps) if (!s.optional && !(picks[s.title] && Object.keys(picks[s.title]).length)) out.push(`尚未選「${s.title}」`);
  const host = first(picks, "主機");
  if (host) {
    const cams = picks["相機"] || {};
    const n = Object.values(cams).reduce((a, b) => a + b, 0);
    const big = Object.entries(cams).filter(([m]) => S12.test(m)).reduce((a, [, k]) => a + k, 0);
    if (big > 4) out.push(`FH-S□12 共 ${big} 台，每台主機限接四台`);
    if (n > host.ports) out.push(`相機 ${n} 台超過 ${host.model} 的 ${host.ports} 埠`);
    const cables = Object.values(picks["相機線"] || {}).reduce((a, b) => a + b, 0);
    if (n && cables < n) out.push(`相機 ${n} 台，相機線只有 ${cables} 條`);
  }
  for (const s of steps) for (const m of Object.keys(picks[s.title] || {})) {
    const [status, reason] = m in ITEMS ? (s.rule || anyRule)(ITEMS[m], picks) : [ANY, ""];
    if (status === NO) out.push(`${m}：${reason}`);
  }
  return out;
}
