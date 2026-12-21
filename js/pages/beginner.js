// 新手入門（對應 Python views/beginner.py）：用一個範例案件，帶初學者走完一次評估。教材資料由 tools/export_learn.py 匯出。
import { h, hashOf } from "../core/dom.js";
import { markdown } from "../core/markdown.js";
import { S, go } from "../core/session.js";
import { pyFormat } from "../core/py.js";
import LEARN from "../data/learn.js";
import FIGS from "../data/static_figs.js";
import GLOSSARY from "../data/glossary.js";
import META from "../data/meta.js";
import { evaluateArea, resultStatus } from "../eval/evaluate.js";
import { FORMULAS, run } from "../formulas/index.js";
import { formulaFigure } from "../figures/index.js";
import { stage } from "../selection/workspace.js";
import { figure, msym, pageHeader, pill, section } from "../ui/common.js";
import { findOut, findSec, kpi, outText, statusBanner } from "../ui/evalkit.js";
import { dataTable, slider as stSlider } from "../ui/form.js";
import { lessonLab } from "./beginner_labs.js";

const { short: SHORT } = META;
const TERMS = Object.fromEntries(GLOSSARY.terms.map((t) => [t.id, t]));
const ICON = { ok: "🟢", warn: "🟠", ng: "🔴" };
const CH = LEARN.chapters, KEYS = CH.map((c) => c.key);
const btn = (label, onclick, o = {}) => h("button.btn" + (o.primary ? ".primary" : ""), { type: "button", onclick, title: o.title }, label);
const g = (x) => pyFormat(x, "g");
const md = (s) => { const el = markdown(s); el.classList.add("story"); return el; };

export function render(app, params) {
  const P = S.page("beginner", { ch: KEYS[0], done: [], answers: {}, variant: LEARN.variants[0][0], play: {} });
  if (params.ch && KEYS.includes(params.ch)) P.ch = params.ch;
  if (params.done) P.done = [...new Set([...P.done, ...params.done.split(",").filter((k) => KEYS.includes(k))])];
  const draw = () => render(app, {});
  const sync = () => history.replaceState(null, "", hashOf("beginner", { ch: P.ch, done: KEYS.filter((k) => P.done.includes(k)).join(",") }));
  sync();
  const done = new Set(P.done);
  const idx = KEYS.indexOf(P.ch), ch = CH[idx], n = LEARN.numbers;
  const goto = (k) => { P.ch = k; draw(); window.scrollTo(0, 0); };
  const out = [...pageHeader("學習中心 › 新手入門", "🚀 新手入門", "用一個範例案件，從零走完一次視覺評估。每章約 5 分鐘：一句話重點 → 套進案件 → 動手試 → 小測驗。讀完後再用名詞字典、公式計算器和案件評估，會容易上手很多。")];
  out.push(h("div.cols-32", {},
    h("div.st-progress", {}, h("p", {}, `已完成 ${done.size} / ${CH.length} 章（每章兩題小測驗全對即完成）`), h("div.bar", {}, h("i", { style: `width:${(100 * done.size) / CH.length}%` }))),
    kpi("📦 貫穿全程的範例案件", LEARN.case_title, LEARN.case_brief)));
  out.push(h("div.pills", {}, CH.map((c, i) => h("button.pill-btn" + (c.key === P.ch ? ".on" : ""), { type: "button", onclick: () => goto(c.key) }, `${done.has(c.key) ? "✅" : c.icon} ${i + 1}. ${c.title}`))));
  out.push(h("div.crumb", {}, `第 ${idx + 1} 章 / 共 ${CH.length} 章`), h("div.title", { style: "font-size:1.6rem" }, `${ch.icon} ${ch.title}`), h("p.desc", {}, "❓ " + ch.question),
    h("div.banner.point", {}, h("b", {}, "一句話重點"), h("span", {}, ch.point)));

  // 套進範例案件＋拖拖看
  const story = h("div.card", {}, section("📦 套進範例案件"), md(ch.story));
  if (ch.play) {
    const p = ch.play;
    const val = P.play[ch.key] ?? p.start;
    const res = h("div");
    const redraw = (v) => {
      const vals = { ...p.fixed, [p.var]: v };
      const outs = run(FORMULAS[p.formula], vals);
      res.replaceChildren(h("div.kpis", {}, p.show.map((l) => { const o = outs.find((x) => x.label === l); return o ? kpi(o.label, outText(o), "", o.status) : null; })),
        figure(formulaFigure(p.formula, vals)), p.hint ? h("p.muted", {}, "💡 " + p.hint) : null);
    };
    const sl = stSlider(p.label, { min: p.lo, max: p.hi, step: p.step, value: val, fmt: (x) => pyFormat(x, ".2f") }, (v) => { P.play = { ...P.play, [ch.key]: v }; redraw(v); });
    redraw(val);
    out.push(h("div.grid2.play.gap-l", {}, story, h("div.card", {}, section("🎚️ 拖拖看"), sl, res)));
  } else out.push(story);

  // 各章專屬圖表與章內練習（選擇技術路線一章練習在前）
  P.lab ??= {};
  const lab = lessonLab(ch.key, n, P.lab);
  if (ch.key === "choose") out.push(lab);
  const lightFigs = Object.fromEntries(FIGS.lighting);
  if (ch.figure === "system") out.push(figure(FIGS.system));
  else if (ch.figure === "checklist") out.push(dataTable(LEARN.checklist.map(([a, b, c]) => ({ 要問客戶的問題: a, 範例案件的答案: b, 會決定什麼: c }))));
  else if (ch.figure === "lighting") {
    const pick = ["低角度光（暗場）", "同軸光", "圓頂光", "背光"];
    out.push(h("div.grid4", {}, pick.map((nm) => h("div", {}, h("b", {}, nm), figure(lightFigs[nm], "sm")))),
      dataTable([["鏡面上的刮傷、凹痕", "低角度光（暗場）", "平面變暗、刮傷邊緣散射變亮"], ["鏡面上的髒污、印刷", "同軸光", "光沿鏡頭方向打下，平整鏡面均勻變亮"],
        ["曲面、凹凸的反光件", "圓頂光", "四面八方的柔光消除反光亮點"], ["外形尺寸、孔位", "背光", "工件變黑色剪影，邊緣最銳利"], ["一般表面的印刷、有無", "環形光", "簡單、通用，從這個開始試"]]
        .map(([a, b, c]) => ({ 要看的東西: a, 起手式: b, 原因: c }))));
  } else if (ch.figure === "decision") {
    out.push(...LEARN.decision.map(([q, ans, pg, label], i) => h("div.card.flexrow", {}, h("div", {}, h("b", {}, `Q${i + 1}. `), q, h("br"), h("span.muted", {}, "→ 是："), h("b", {}, ans),
      i === LEARN.decision_case ? h("span.tag", {}, "📦 範例案件走這條") : null), h("a.btn", { href: "#/" + pg }, label))));
  } else if (ch.figure === "report") out.push(...reportFig(P, draw));
  if (ch.key !== "choose") out.push(lab);

  // 名詞、動手試、延伸連結
  const terms = h("div", {}, section("📚 本章關鍵名詞"), ...ch.terms.filter((t) => TERMS[t]).map((tid) => {
    const t = TERMS[tid];
    return h("div.card.flexrow", {}, h("div", {}, h("div.term-h", {}, t.zh), h("div.term-sub", {}, t.en), h("div", { style: "font-size:.92rem" }, t.d)), h("a.btn", { href: hashOf("glossary", { term: tid }) }, "名詞字典 ↗"));
  }));
  const tools = h("div");
  if (ch.formulas.length) tools.append(section("🧮 動手試試（已帶入範例數字）"), ...ch.formulas.map(([fid, vals]) => h("a.btn.wide", { href: hashOf("calculators", { f: fid, ...vals }), title: FORMULAS[fid]?.title }, `${SHORT[fid] || FORMULAS[fid]?.title || fid}　↗`)));
  if (ch.key === "report") tools.append(h("a.btn.primary.wide", { href: "#/area_eval?case=beginner" }, "📷 帶入範例案件到 2D 面掃描評估　↗"));
  for (const [pg, label, icon] of ch.links) if (pg !== "area_eval") tools.append(h("a.pagelink", { href: "#/" + pg }, icon ? (icon.startsWith(":material/") ? msym(icon.slice(10, -1)) : icon) : null, label));
  if (ch.game) tools.append(h("p.muted", {}, `🎮 想動手玩？${ch.game}`));
  out.push(h("div.grid2.gap-l", {}, terms, tools));

  // 常見誤解
  out.push(section("🙅 常見誤解"), h("div.gap-m", { style: `display:grid;grid-template-columns:repeat(${ch.myths.length},minmax(0,1fr))` }, ch.myths.map(([myth, truth]) =>
    h("div.kpi", { style: "--c:#dc2626" }, h("div.l", {}, "❌ 誤解"), h("div.v", { style: "font-size:.98rem" }, myth),
      h("div.n.mythn", { style: "font-size:.86rem;margin-top:6px" }, "✅ " + truth)))));

  // 小測驗
  out.push(section("✍️ 小測驗", done.has(ch.key) ? "ok" : null));
  const quiz = h("div.grid2.gap-m");
  let right = 0;
  ch.quiz.forEach((qz, i) => {
    const key = `${ch.key}.${i}`, ans = P.answers[key];
    const box = h("div.card", {}, h("p", {}, h("b", {}, `Q${i + 1}. `), qz.q), h("div.radios.col", {}, qz.options.map((opt, j) => {
      const r = h("input", { type: "radio", name: "quiz" + key, checked: ans === j });
      r.addEventListener("change", () => {
        P.answers = { ...P.answers, [key]: j };
        const all = ch.quiz.every((z, k) => P.answers[`${ch.key}.${k}`] === z.answer);
        if (all && !P.done.includes(ch.key)) P.done = [...P.done, ch.key];
        draw();
      });
      return h("label", {}, r, opt);
    })));
    if (ans != null) {
      if (ans === qz.answer) { right++; box.append(h("div.note.ok", {}, "答對了！" + qz.why)); }
      else box.append(h("div.note.err", {}, "再想想看。提示：" + qz.why));
    }
    quiz.append(box);
  });
  out.push(quiz);

  out.push(h("div.btnrow.split", {}, idx > 0 ? btn(`← ${CH[idx - 1].title}`, () => goto(KEYS[idx - 1])) : h("span"),
    idx < CH.length - 1 ? btn(`${CH[idx + 1].title} →`, () => goto(KEYS[idx + 1]), { primary: true }) : h("span")));

  if (done.size === CH.length) {
    out.push(h("div.card", {}, section("🎓 恭喜完成新手入門", "ok"), h("div.grid2", {},
      h("div", {}, h("b", {}, "你現在會的事"), h("ul", {}, LEARN.graduate.map((x) => h("li", {}, x)))),
      h("div", {}, h("b", {}, "下一步"), ...[["area_eval", "📷", "用自己的案子跑一次 2D 面掃描評估"], ["selection_pc", msym("tune"), "用公司型錄跑一次工業相機方案評估"], ["calculators", "🧮", "把「新手必會 10 個公式」練熟"], ["glossary", "📚", "名詞字典切到「進階」程度繼續讀"]]
        .map(([k, ic, l]) => h("a.pagelink", { href: "#/" + k }, ic, l)))),
      btn("重新開始（清除進度）", () => { P.done = []; P.answers = {}; P.lab = {}; P.play = {}; goto(KEYS[0]); })));
  }
  app.replaceChildren(...out);
}

function reportFig(P, draw) {
  const r = evaluateArea({ ...LEARN.case_input }), st = resultStatus(r);
  const out = [statusBanner(st, `範例案件評估結論：${r.chosen}`, { ok: "全部項目可行", warn: "可行，但有項目需注意", ng: "有項目不可行" }[st] + "（理論值，正式報價前仍要用樣品打樣）")];
  const rows = LEARN.report_guide.map(([prefix, label, why]) => {
    const sec = findSec(r, prefix), o = findOut(r, prefix, label);
    return h("div.row", {}, h("div.l", {}, h("b", {}, sec.title), " ", pill(sec.status), h("small", {}, `先看「${o.label}」：${why}`, o.note ? h("br") : null, o.note ? `工具說明：${o.note}` : null)),
      h("div.v", {}, outText(o), pill(o.status)));
  });
  out.push(h("div.card", {}, section("報告導讀：每一區先看這一行"), h("div.rows", {}, rows)));
  const sel = h("select", {}, LEARN.variants.map(([l]) => h("option", { selected: l === P.variant }, l)));
  sel.addEventListener("change", () => { P.variant = sel.value; draw(); });
  const change = Object.fromEntries(LEARN.variants)[P.variant];
  const v = evaluateArea({ ...LEARN.case_input, ...change }), vs = resultStatus(v);
  const issues = v.sections.flatMap((s) => s.items.filter((o) => o.status === "ng" || o.status === "warn").map((o) => [o.status, s.title, o.label, outText(o), o.note || ""]));
  out.push(h("div.card", {}, section("改一個條件看看"), h("label.field", {}, h("span", {}, "如果客戶的需求變成…"), sel),
    h("div.grid2", {}, kpi("原本", `${ICON[st]} ${r.chosen}`, "範例案件"), kpi("改了之後", `${ICON[vs]} ${v.chosen}`, P.variant, vs)),
    issues.length ? h("div.rows", {}, issues.map(([stt, t, lbl, val, nt]) => h("div.row", {}, h("div.l", {}, `${t} › ${lbl}`, h("small", {}, nt)), h("div.v", {}, val, pill(stt))))) : h("div.note.ok", {}, "仍然全部可行。"),
    h("p.muted", {}, "這就是案件評估的用法：先依需求跑一次，再和客戶討論「哪個條件放寬，方案會簡單很多」。")));
  const c = LEARN.catalog, n = LEARN.numbers;
  const box = h("div.card", {}, section("換成公司型錄再選一次"));
  if (c.passed) box.append(h("div.note.ok", {}, `工業相機方案評估在公司已建檔的型錄中找到 ${c.passed} 組可行方案，和上面的結論一致。`));
  else {
    box.append(h("p", {}, "上面的評估用的是", h("b", {}, "一般感測器資料庫"), `（市面常見的感測器），所以能選到 ${n.cam_name}（${pyFormat(n.cam_h, ",.0f")} px）。「工業相機方案評估」只比對`, h("b", {}, "公司已建檔的型錄"),
      `。工件在輸送帶上移動，要用全域快門；型錄裡最寬的全域快門面掃相機是 ${pyFormat(c.widest, ",.0f")} px，視野 ${g(n.need_x)} mm 時瑕疵只佔 `, h("b", {}, `${pyFormat(c.widest_px, ".2f")} px`),
      `，差一點不到 ${g(n.ppd)} px。${c.total} 組裡有 ${c.pixel_fail} 組卡在像素不足，其餘是視野、工作距離或快門不符，所以沒有單台方案通過。`));
    if (c.alternatives.length) box.append(h("p", {}, "以下調整通過型錄初篩，仍需確認空間、成像和客戶允收條件："), h("ul", {}, c.alternatives.map((a) => h("li", {}, a.text))));
    box.append(h("p.muted", {}, "實務上很常見：理論上可行，不代表手上的型錄有剛好的型號。這些調整就是和客戶討論的選項。"));
  }
  box.append(h("button.btn.wide", { type: "button", onclick: () => stage(c.q) }, msym("tune"), "帶入範例案件到工業相機方案評估　↗"));
  out.push(box);
  return out;
}
