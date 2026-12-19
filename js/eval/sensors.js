// 常見工業相機感測器（對應 Python mvtk/sensors.py）
import { fixed, pyFormat } from "../core/py.js";
import { fl } from "../figures/svg.js";
import { nearestFormat } from "../formulas/basic.js";

function area(name, h, v, pixel, shutter = "Global", official = "") {
  const width = (h * pixel) / 1000, height = (v * pixel) / 1000, diag = Math.hypot(width, height), mp = (h * v) / 1e6;
  return { name, h, v, pixel, shutter, mp, width_mm: width, height_mm: height, diag_mm: diag,
    fmt: official || nearestFormat(diag), label: `${fixed(mp, 1)}MP ${h}×${v} ${fl(pixel)}µm（${name}）` };
}
function lineS(name, n, pixel, max_khz) {
  return { name, n, pixel, max_khz, length_mm: (n * pixel) / 1000, label: `${name}（${n} px × ${fl(pixel)} µm，≈${pyFormat(max_khz, "g")} kHz）` };
}

export const AREA_SENSORS = [
  area("IMX287", 720, 540, 6.9), area("IMX273", 1440, 1080, 3.45), area("IMX174", 1920, 1200, 5.86), area("IMX392", 1920, 1200, 3.45),
  area("IMX265", 2048, 1536, 3.45), area("IMX264", 2448, 2048, 3.45), area("IMX547", 2472, 2064, 2.74), area("IMX546", 2848, 2848, 2.74),
  area("IMX178", 3072, 2048, 2.4, "Rolling"), area("IMX226", 4000, 3000, 1.85, "Rolling"), area("IMX545", 4128, 3008, 2.74, "Global", '1/1.1"'),
  area("IMX304", 4096, 3000, 3.45), area("IMX541", 4512, 4512, 2.74), area("IMX183", 5472, 3648, 2.4, "Rolling"),
  area("GMAX0505", 5120, 5120, 2.5), area("IMX540", 5328, 4608, 2.74), area("IMX342", 6464, 4852, 3.45),
  area("IMX661", 13392, 9528, 3.45, "Global", "Type 3.6"),
];
export const LINE_SENSORS = [
  lineS("2K 7µm", 2048, 7.0, 80), lineS("4K 7µm", 4096, 7.0, 80), lineS("4K 10µm", 4096, 10.0, 50), lineS("8K 5µm", 8192, 5.0, 80),
  lineS("8K 7µm", 8192, 7.0, 50), lineS("16K 3.5µm", 16384, 3.5, 50), lineS("16K 5µm", 16384, 5.0, 40),
];

export function lineMount(len) {
  if (len <= 17.6) return 'C 接環（1.1" 以上像圈）';
  if (len <= 43.3) return "F 接環 / M42 / M58";
  if (len <= 62) return "M72";
  return "M95 或更大";
}
