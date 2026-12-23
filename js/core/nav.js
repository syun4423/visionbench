// 側欄與站內跳轉共用的一份頁面清單（對應 Python mvtk/navigation.py）
export const GROUPS = {
  "學習中心": ["school", { beginner: "新手入門", precision: "檢測精度與評估", glossary: "名詞字典", calculators: "公式計算器" }],
  "案件評估": ["assignment", { quick: "實務速算", selection_pc: "工業相機方案評估", selection_kit: "套裝視覺方案評估", area_eval: "2D 面掃描評估",
    line_eval: "2D 線掃描評估", eval_3d: "3D 視覺評估", eval_ai: "AI 視覺評估", barcode: "條碼讀取評估" }],
  "工業相機選型": ["photo_camera", { guide_pc: "工業相機選型引導", cameras: "SENTECH 工業相機" }],
  "套裝視覺選型": ["deployed_code", { guide_kit: "套裝視覺選型引導", fh: "FH 視覺控制器", fhv7: "FHV7 智慧相機", fq2: "FQ2 智慧感測器", readers: "條碼讀取器" }],
  "共用鏡頭與光源": ["camera", { lenses: "工業鏡頭", lights: "光源與控制器" }],
  "系統整合驗證": ["fact_check", { optics: "光學相容性驗證", lighting: "光源與架設模擬", hardware: "通訊與硬體相容性", compare: "多方案比較" }],
  "專案管理": ["folder_open", { history: "歷史案件", records: "測試紀錄", projects: "BOM 與評估報告" }],
};
// 原版 st.Page／按鈕使用的 Material Symbols 名稱（mvtk/navigation.py）
export const ROUTE_ICONS = {precision:"straighten","beginner": "rocket_launch", "glossary": "dictionary", "calculators": "calculate", "quick": "bolt", "selection_pc": "tune", "selection_kit": "deployed_code", "area_eval": "photo_camera", "line_eval": "view_week", "eval_3d": "view_in_ar", "eval_ai": "neurology", "barcode": "qr_code_scanner", "guide_pc": "route", "cameras": "photo_camera", "guide_kit": "route", "fh": "memory", "fhv7": "camera_alt", "fq2": "sensors", "readers": "barcode_reader", "lenses": "camera", "lights": "lightbulb", "optics": "center_focus_strong", "lighting": "wb_sunny", "hardware": "settings_ethernet", "compare": "compare_arrows", "history": "history", "records": "science", "projects": "receipt_long"};
export const TITLES = Object.fromEntries(Object.values(GROUPS).flatMap(([, e]) => Object.entries(e)));
Object.assign(TITLES, { wizard: "案件選型", principles: "影像辨識原理", portfolio: "代理產品介紹", omron: "OMRON 系列選擇", home: "首頁", products: "產品選型總覽", specs: "規格對照表" });
export const SHELVES = ["工業相機選型", "套裝視覺選型", "共用鏡頭與光源"];
export const PRODUCTS = Object.fromEntries(SHELVES.flatMap((g) => Object.entries(GROUPS[g][1]).filter(([k]) => !k.startsWith("guide_"))));
export const SIDEBAR = [
  ["學習中心", ["beginner", "principles", "precision", "portfolio", "glossary", "calculators"]],
  ["產品選型", ["products", ...Object.keys(PRODUCTS)]],
  ["進階工程評估", ["area_eval", "line_eval", "eval_3d", "eval_ai", "barcode", "optics", "lighting", "hardware"]],
  ["專案管理", ["history", "compare", "records", "projects"]],
];
