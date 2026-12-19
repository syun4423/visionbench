// 以目前的視野與照明位置繪製架設與俯視示意（對應 Python mvtk/selection/drawing.py）
import { pyFormat, pyRepr } from "../core/py.js";
import { ACC, INK, LIGHT, NG, OK, SOFT, hdim, line, path, poly, rect, svg, text } from "../figures/svg.js";
import { ITEMS } from "./catalog.js";
import { LINE_TASK, need } from "./engine.js";

const g = (x) => pyFormat(x, "g");
// Python min(hi, max(lo, v))：落在 lo、hi 時回傳整數，否則保留 float
const clamp = (lo, hi, v) => (v >= hi ? [hi, false] : v <= lo ? [lo, false] : [v, true]);
const num = (v, isFloat) => (isFloat ? pyRepr(v) : String(v));

export function side(q, r) {
  const light = ITEMS[r.light], kind = light.kind, w = need(q)[0];
  const f = r.stats.fov_x || w;
  const scale = 185 / Math.max(q.wd, q.light_height);
  const [half] = clamp(36, 177, (f * scale) / 2);
  const [radius, rf] = clamp(36, 192, (light.size * scale) / 2);
  const cx = 251, base = 256, top = base - q.wd * scale, y = base - q.light_height * scale;
  const a = [
    text(15, 17, "側視  /  " + kind, 14, "start", INK, 700),
    poly([[cx, top], [cx - half, base], [cx + half, base]], "#eff6ff", ACC, 1),
    rect(cx - 23, top - 47, 46, 30, INK, INK, 1.5, 4),
    rect(cx - 15, top - 17, 30, 17, "#64748b"),
    line(470, top, 470, base, INK, 1.5, null, "both"),
    text(461, top + 12, `WD ${g(q.wd)} mm`, 11, "end"),
    rect(cx - Math.min(185, (half * q.width) / f), base, Math.min(370, (2 * half * q.width) / f), 11, "#94a3b8"),
    line(28, base + 13, 477, base + 13, SOFT, 2),
  ];
  if (kind === "背光") {
    a.push(rect(cx - radius, 291, 2 * radius, 9, "#fde68a", LIGHT));
    for (const x of [cx - radius * 0.8, cx + radius * 0.8]) a.push(line(x, 291, x, base - 14, LIGHT, 2, null, "end"));
  } else if (kind === "同軸") {
    a.push(line(cx - 22, y + 22, cx + 22, y - 22, INK, 3), rect(cx + 70, y - 18, 12, 36, "#fde68a", LIGHT), line(cx + 70, y, cx, y, LIGHT, 3),
      line(cx, y, cx, base, LIGHT, 3, null, "end"), line(cx - 6, base, cx - 6, top, ACC, 2, null, "end"));
  } else {
    if (kind === "半球漫射")
      a.push(path(`M ${num(cx - radius, rf)} ${base - 10} Q ${num(cx - radius, rf)} ${pyRepr(y)} ${cx} ${pyRepr(y)} T ${num(cx + radius, rf)} ${base - 10}`, "none", "#94a3b8", 5));
    for (const sign of [-1, 1]) {
      const x = cx + sign * radius;
      a.push(rect(x - 14, y - 5, 28, 10, "#fde68a", LIGHT, 1.5, 3), line(x, y, cx, base, LIGHT, 2, null, "end"));
    }
    if (["低角度", "條形", "環形"].includes(kind)) {
      a.push(line(cx, base, cx - radius, y, OK, 1.6, "4 4", "end"));
      const angle = (Math.atan2(q.light_height, light.size / 2) * 180) / Math.PI;
      a.push(text(520, 18, `相對工件面約 ${pyFormat(angle, ".1f")}°`, 11, "end", ACC));
    }
  }
  a.push(text(260, 321, "藍色為視野　橘色為照明　示意非等比例", 11));
  return svg(540, 338, a.join(""));
}

export function overhead(q, r) {
  const [w, h] = need(q), s = r.stats, linear = q.task === LINE_TASK;
  const x = s.fov_x || w, y = s.fov_y || (!linear ? h : 0);
  const k = Math.min(456 / Math.max(x, w), 230 / Math.max(y, h));
  const box = (width, height, color, fill, dash = null) => rect(270 - (width * k) / 2, 159 - (height * k) / 2, width * k, height * k, fill, color, 1.6, 0, dash, 0.84);
  const a = [text(15, 17, "俯視  /  定位餘量", 14, "start", INK, 700), box(q.width, q.height, INK, "#e2e8f0"), box(w, h, OK, "none", "5 3")];
  if (s.fov_x) {
    a.push(linear ? line(270 - (x * k) / 2, 159, 270 + (x * k) / 2, 159, ACC, 3) : box(x, y, ACC, "none"));
    a.push(hdim(270 - (x * k) / 2, 270 + (x * k) / 2, 293, `取像寬度 ${pyFormat(x, ".1f")} mm`, ACC));
  } else a.push(text(270, 291, "待確認有效視野", 12, "middle", NG));
  a.push(text(270, 143, `${g(q.width)} × ${g(q.height)} mm`, 13, "middle", INK, 700, true));
  a.push(text(270, 321, "灰色為工件　綠虛線含餘量　藍色為取像範圍", 11));
  return svg(540, 338, a.join(""));
}
