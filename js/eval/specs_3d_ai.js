// 3D 技術與 AI 硬體／模型的典型規格（對應 Python mvtk/specs_3d_ai.py）
const tech = (key, name, principle, fov_min, fov_max, z_factor, z_floor_um, points_x, motion, acq_ms, shiny, dark, clear, uses) =>
  ({ key, name, principle, fov_min, fov_max, z_factor, z_floor_um, points_x, motion, acq_ms, shiny, dark, clear, uses });

export const TECH_3D = [
  tech("laser", "雷射輪廓儀（三角量測）", "雷射線＋相機三角量測，逐條輪廓掃描", 8, 1200, 1 / 20000, 0.2, 2048, "scan", 0.25,
    "可（調整角度、HDR）", "可（提高曝光）", "困難（光穿透、多重反射）", "段差／高度、平面度、共面度、焊道、點膠、輪胎、木材"),
  tech("sl", "結構光（條紋投影）", "投影多張條紋，整面取得點雲", 50, 1500, 1 / 5000, 5.0, 2448, "static", 130,
    "需注意反光飽和（多曝光）", "可", "困難", "靜止工件整面 3D、尺寸比對、取放定位"),
  tech("stereo", "主動雙目／散斑", "雙相機視差＋投射紋理，單張取像", 300, 3000, 1 / 1000, 100.0, 1280, "single", 30,
    "易缺點", "可", "困難", "機器手臂取放、散堆取料、物流、移動中物體"),
  tech("tof", "ToF 飛行時間", "量測光往返時間／相位，每像素直接得距離", 500, 5000, 1 / 600, 1000.0, 640, "single", 33,
    "多路徑誤差", "訊號弱", "不適用", "箱體尺寸、體積、棧板、避障、人員偵測"),
];
export const TECH_BY_KEY = Object.fromEntries(TECH_3D.map((t) => [t.key, t]));
export const SURFACES = { "一般漫射面（塑膠、紙箱、陶瓷）": "diffuse", "金屬亮面／鏡面": "shiny", "黑色吸光（橡膠、黑色塑膠）": "dark", "透明／半透明（玻璃、膠材）": "clear" };
export const PURPOSES_3D = ["高度／段差量測", "平面度／共面度", "體積量測", "凹凸外觀瑕疵", "定位／機器手臂取放"];
export const AI_HARDWARE = { "邊緣 AI 模組（約 20 TOPS）": 20, "入門 GPU（約 100 TOPS）": 100, "中階 GPU（約 300 TOPS）": 300, "高階 GPU（約 800 TOPS）": 800 };
export const AI_MODELS = { "小型模型（約 8 GFLOPs）": [8, 3], "中型模型（約 28 GFLOPs）": [28, 11], "大型模型（約 80 GFLOPs）": [80, 26] };
export const AI_TASKS = {
  cls: { name: "影像分類", per_cls: 200, label_s: 3, objs: 1, min_px: 16, need_ng: true, out: "OK/NG 與瑕疵種類", fit: "瑕疵明顯、佔畫面比例大" },
  det: { name: "物件偵測", per_cls: 300, label_s: 15, objs: 1.5, min_px: 8, need_ng: true, out: "瑕疵位置（框）＋種類", fit: "需要知道位置與數量、瑕疵種類明確" },
  seg: { name: "語意分割", per_cls: 150, label_s: 60, objs: 1.5, min_px: 4, need_ng: true, out: "瑕疵形狀與面積", fit: "需量測瑕疵大小、細長刮痕" },
  ano: { name: "異常偵測", per_cls: 0, label_s: 2, objs: 1, min_px: 6, need_ng: false, out: "異常區域熱力圖（不分種類）", fit: "NG 稀少、瑕疵型態多變" },
};
