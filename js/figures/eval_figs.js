// 案件評估架設示意圖（對應 Python mvtk/figures/eval_figs.py）
import { ACC, ACC_L, INK, LIGHT, LIGHT_L, MUTED, NG, OBJ, OK, camera, hdim, line, poly, rect, svg, text, vdim } from "./svg.js";
import { _f, clamp } from "./formula_figs.js";

export function areaSide(x) {
  const W = 460, H = 330, cx = 190, yl = 94, yo = 260, fovW = 300;
  let b = text(14, 18, "側視架設圖", 13, "start", INK, 700);
  b += camera(cx, 30, 64, 40, 34, 24, "相機");
  b += text(cx + 26, yl + 8, `f ${_f(x.f)} mm／F${_f(x.n_f, 1)}`, 12, "start", ACC, 700);
  b += rect(cx - 70, yl + 26, 26, 12, LIGHT_L, LIGHT, 2, 3) + rect(cx + 44, yl + 26, 26, 12, LIGHT_L, LIGHT, 2, 3);
  b += line(cx - 17, yl, cx - fovW / 2, yo, ACC, 1.2, "5 4") + line(cx + 17, yl, cx + fovW / 2, yo, ACC, 1.2, "5 4");
  const band = clamp((x.dof / Math.max(x.wd, 1)) * (yo - yl) * 3, 10, 70);
  b += rect(cx - fovW / 2 - 10, yo - band / 2, fovW + 20, band, ACC_L, "none", 0, 0, null, 0.7);
  b += rect(cx - 60, yo - 10, 120, 10, OBJ, INK, 1.5, 2) + text(cx, yo - 20, "工件", 11, "middle", INK, 600);
  b += vdim(cx + fovW / 2 + 30, yl, yo, `WD ≈ ${_f(x.wd)} mm`);
  const reqOk = x.dof_req ? x.dof >= x.dof_req : true;
  b += text(cx - fovW / 2 - 6, yo + band / 2 + 14, `景深 ${_f(x.dof)} mm` + (x.dof_req ? `（需求 ${_f(x.dof_req)}）` : ""), 11, "start", reqOk ? OK : NG, 700);
  b += hdim(cx - fovW / 2, cx + fovW / 2, yo + 52, `單台 FOV ${_f(x.fov_x)} mm`, INK, 12, false);
  if (x.speed) {
    b += line(cx - 60, yo + 100, cx + 60, yo + 100, ACC, 2, null, "end");
    b += text(cx + 68, yo + 100, `${_f(x.speed)} mm/s`, 11, "start", ACC, 600);
  }
  return svg(W, H + 60, b);
}

export function areaTop(x) {
  const W = 460, H = 330, nx = x.nx, ny = x.ny, ov = x.overlap;
  const totX = nx * x.fov_x - (nx - 1) * ov, totY = ny * x.fov_y - (ny - 1) * ov;
  const s = Math.min(380 / Math.max(totX, x.need_x), 230 / Math.max(totY, x.need_y)), cx = W / 2, cy = 170;
  let b = text(14, 18, `俯視 FOV 配置（${nx} × ${ny} 台）`, 13, "start", INK, 700);
  const ox = cx - (totX * s) / 2, oy = cy - (totY * s) / 2;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const fx = ox + i * (x.fov_x - ov) * s, fy = oy + j * (x.fov_y - ov) * s;
    b += rect(fx, fy, x.fov_x * s, x.fov_y * s, ACC_L, ACC, 1.5, 3, null, 0.55);
    if (nx * ny > 1) b += text(fx + 12, fy + 12, `#${j * nx + i + 1}`, 10, "start", ACC, 700);
  }
  b += rect(cx - (x.need_x * s) / 2, cy - (x.need_y * s) / 2, x.need_x * s, x.need_y * s, "none", MUTED, 1.2, 0, "5 4");
  b += rect(cx - (x.obj_l * s) / 2, cy - (x.obj_w * s) / 2, x.obj_l * s, x.obj_w * s, OBJ, INK, 1.5, 3, null, 0.9);
  b += text(cx, cy, `工件 ${_f(x.obj_l)} × ${_f(x.obj_w)} mm`, 12, "middle", INK, 700);
  b += text(cx, cy + 18, `${_f(x.r * 1000)} µm/px`, 11, "middle", ACC, 600);
  b += text(cx, H - 6, "藍框＝相機 FOV　虛線＝含定位餘量的範圍", 11, "middle", MUTED);
  return svg(W, H, b);
}

export function lineFront(x) {
  const W = 460, H = 300, n = x.n, per = x.per, ov = x.overlap, s = 360 / x.need, x0 = 24;
  let b = text(14, 18, `正視：${n} 台線掃相機排列`, 13, "start", INK, 700);
  b += rect(x0 + ((x.need - x.width) / 2) * s, 230, x.width * s, 24, OBJ, INK, 1.5, 3);
  b += text(x0 + (x.need * s) / 2, 242, `材料寬 ${_f(x.width)} mm`, 11, "middle", INK, 600);
  for (let i = 0; i < Math.min(n, 12); i++) {
    const xs = x0 + i * (per - ov) * s, c = xs + (per * s) / 2;
    b += rect(c - 13, 50, 26, 26, "#475569", INK, 1, 3);
    b += poly([[c - 6, 76], [c + 6, 76], [xs + per * s, 230], [xs, 230]], ACC_L, ACC, 1, 0.5);
  }
  b += line(x0 + (per * s) / 2, 76, x0 + (per * s) / 2, 230, MUTED, 0.8, "3 3");
  b += vdim(x0 + x.need * s + 6, 76, 230, `WD ${_f(x.wd)} mm`, INK, 11);
  b += text(x0 + (x.need * s) / 2, 276, `每台 FOV ${_f(per)} mm　｜　${_f(x.r * 1000)} µm/px　｜　f ${_f(x.f)} mm`, 11, "middle", ACC, 600);
  return svg(W, H, b);
}

export function lineSide(x) {
  const W = 460, H = 300;
  let b = text(14, 18, "側視：移動與逐行掃描", 13, "start", INK, 700);
  b += camera(230, 34, 70, 34, 34, 20, "");
  b += poly([[222, 88], [238, 88], [300, 210], [160, 210]], LIGHT_L, "none", 0, 0.7);
  b += rect(70, 210, 320, 18, OBJ, INK, 1.5, 3);
  for (let k = 0; k < 9; k++) b += line(90 + k * 12, 210, 90 + k * 12, 228, "#94a3b8", 0.8);
  b += line(230, 206, 230, 232, NG, 3) + text(240, 196, "掃描線", 11, "start", NG, 700);
  b += line(120, 256, 340, 256, ACC, 2, null, "end");
  b += text(230, 274, `${_f(x.speed)} mm/s → 行頻 ${_f(x.hz / 1000)} kHz（曝光 ≤ ${_f(x.hz ? 1e6 / x.hz : 0)} µs）`, 11, "middle", ACC, 700);
  b += text(330, 120, `縱向 ${_f(x.along * 1000)} µm/px`, 12, "start", INK, 600);
  b += text(330, 140, `F${_f(x.n_f, 1)}／景深 ${_f(x.dof)} mm`, 12, "start", INK, 600);
  return svg(W, H, b);
}
