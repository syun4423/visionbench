// Shared by the standalone website and Streamlit's isolated v2 component.
// All planning lengths use mm on the object plane. Only display values are rounded.
const fmt = n => Number.isFinite(n) ? (n!==0 && Math.abs(n)<.00001?n.toExponential(3):String(+n.toFixed(6))) : "—";
const esc = s => String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const close = (x,y) => x<=y || x-y<=Number.EPSILON*16*Math.max(1,Math.abs(x),Math.abs(y));
const ceil = x => close(x,Math.floor(x)) ? Math.max(1,Math.floor(x)) : Math.ceil(x);
function check(ok,msg){ if(!ok) throw Error(msg); }
const names=["尺寸量測","瑕疵檢測","對位定位"];
export const defaults = {
  tab:0,kind:0, tasks:[0], fov:100, camera:1000, nominal:10, tol:2, limit:.2,
  flaw:1, coverage:3, offset:0, noise:4, blur:.45, contrast:135,
  allowed:2, calibration:.1, stage:.2, fixture:.1, locator:1, angle:0, arm:0,
  bias:.15, scatter:.05, ref:10, testLimit:.2, axis:"X", raw:"", batch:"", condition:"",
  missLimit:0, rejectLimit:0
};
function positive(...xs){check(xs.every(x=>Number.isFinite(x)&&x>0),"尺寸、容許值、視野與像素數須大於 0。");}
export function plan(v, tasks=v.tasks) {
  positive(v.fov,v.camera);
  check(Number.isInteger(v.camera),"有效像素必須是整數。");
  const r=v.fov/v.camera, rows=[];
  check(Number.isFinite(r)&&r>0,"視野或像素數超出範圍。");
  if(tasks.includes(0)){
    positive(v.tol,v.nominal,v.limit);
    const span=2*v.tol;
    rows.push({key:0, target:span/10, span, count:10,
      formula:`全公差帶 = 2 × ${fmt(v.tol)} = ${fmt(span)} mm。全寬 ${fmt(span)} ÷ 10 = ${fmt(span/10)} mm，按每格 1 px 初選。`,
      note:`圖面 ${fmt(v.nominal)} ± ${fmt(v.tol)} mm，範圍 ${fmt(v.nominal-v.tol)}～${fmt(v.nominal+v.tol)} mm。另驗每次量測誤差是否在 ±${fmt(v.limit)} mm 內。`});
  }
  if(tasks.includes(1)){
    positive(v.flaw,v.coverage);
    rows.push({key:1,target:v.flaw/v.coverage,span:v.flaw,count:v.coverage,
      formula:`最窄處 ${fmt(v.flaw)} mm ÷ ${fmt(v.coverage)} px = ${fmt(v.flaw/v.coverage)} mm/px。`,
      note:`影像覆蓋 = ${fmt(v.flaw)} ÷ ${fmt(r)} ≈ ${fmt(v.flaw/r)} px。寬度要判 NG 時，另訂量寬誤差與等號歸屬。`});
  }
  if(tasks.includes(2)){
    positive(v.allowed,v.locator);
    check([v.calibration,v.stage,v.fixture,v.arm,v.angle].every(x=>Number.isFinite(x)&&x>=0)&&v.angle<=180,"誤差與半徑須為非負數，角度限 0～180°。");
    const rot=2*v.arm*Math.sin(v.angle*Math.PI/360);
    const fixed=v.calibration+v.stage+v.fixture+rot, budget=v.allowed-fixed;
    const total=fixed+v.locator*r;
    rows.push({key:2,target:close(v.allowed,fixed)?0:budget/v.locator,span:budget,count:v.locator,total,rot,
      formula:`視覺餘額 = ${fmt(v.allowed)} − ${fmt(v.calibration)} − ${fmt(v.stage)} − ${fmt(v.fixture)} − ${fmt(rot)} = ${fmt(budget)} mm。${budget>0?'餘額 ÷ '+fmt(v.locator)+' px = '+fmt(budget/v.locator)+' mm/px。':'其他誤差已用完預算。'}`,
      note:`假設影像誤差 ${fmt(v.locator)} px × ${fmt(r)} mm/px + 其他項 ${fmt(fixed)} mm = ${fmt(total)} mm。${budget>0?'此解析度最多容許影像差 '+fmt(budget/r)+' px。':'請先改善機構或校正。'}`});
  }
  check(rows.length,"請至少選一項檢測。");
  check(rows.every(a=>Number.isFinite(a.target)&&(!a.target||Number.isSafeInteger(ceil(v.fov/a.target)))),"請確認數值及單位。");
  const best=rows.reduce((a,b)=>a.target<=b.target?a:b);
  return {r,rows,best,need:best.target>0?ceil(v.fov/best.target):null};
}

export function analyze(v) {
  const text=v.raw.trim();
  check(text,"請貼上同一批次的讀值。");
  check(text.length<=120000,"資料超過 12 萬字元，請按批次分開。");
  if(v.kind===1){
    check([v.missLimit,v.rejectLimit].every(x=>Number.isFinite(x)&&x>=0&&x<=100),"率的上限請填 0～100%。");
    let good=0,bad=0,miss=0,reject=0;
    for(const line of text.toUpperCase().split(/\r?\n/)){
      const cols=line.trim().split(/[\s,，]+/);
      check(cols.length===2&&cols.every(x=>["OK","NG"].includes(x)),"每列兩欄，依序填品保標記、程式判定（OK 或 NG）。");
      const [truth,result]=cols;
      if(truth==="NG"){bad++; if(result==="OK") miss++;}
      else {good++; if(result==="NG") reject++;}
    }
    const fail=(bad&&!close(100*miss/bad,v.missLimit))||(good&&!close(100*reject/good,v.rejectLimit));
    return {good,bad,miss,reject,n:good+bad,ok:fail?false:good&&bad?true:null};
  }
  check(Number.isFinite(v.ref),"請提供獨立參考值。");
  positive(v.testLimit);
  const cols=text.split(/[\s,，;；]+/);
  check(cols.every(t=>/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(t)),"僅可貼上數字，請移除標題、單位及千分位。");
  const xs=cols.map(Number),n=xs.length;
  check(n>=2&&n<=10000&&xs.every(x=>Number.isFinite(x)&&Math.abs(x)<1e12),"請提供 2～10000 筆有效量測值。");
  const avg=xs.reduce((a,x)=>a+x,0)/n, min=Math.min(...xs), max=Math.max(...xs);
  const sd=Math.sqrt(xs.reduce((s,x)=>s+(x-avg)**2,0)/(n-1));
  const worst=Math.max(Math.abs(min-v.ref),Math.abs(max-v.ref));
  return {xs,n,avg,min,max,bias:avg-v.ref,span:max-min,sd,worst,ok:close(worst,v.testLimit)};
}

const css=`
:host{display:block;min-width:0}
.lab{--ink:var(--vb-ink,#e5efff);--mut:var(--vb-sub,#b2c4da);--paper:var(--vb-card,#152033);--line:var(--vb-rule,#38506a);--hi:var(--vb-link,#91c4ff);--wash:var(--vb-tint,#203654);--bg:var(--vb-canvas,#0e1726);color:var(--ink);font:15px/1.62 var(--vb-font,system-ui,sans-serif);margin:8px 0 20px;container-type:inline-size;overflow-wrap:anywhere}
*{box-sizing:border-box}
h3,h4,p{margin:0}h3{font-size:1.25em;letter-spacing:.02em}h4{font-size:1.06em}p,small{color:var(--mut)}small{display:block;font-size:13px}a,b,strong,summary{color:var(--hi)}
button,select,input,textarea{color:inherit;font:inherit;background:var(--bg);border:1px solid var(--line);border-radius:9px;min-width:0;padding:8px 12px}
button,summary,select,input[type=range]{cursor:pointer}button:hover,button[aria-pressed=true]{border-color:var(--hi);background:var(--wash);color:var(--hi)}button[aria-pressed=true]{box-shadow:inset 0 -3px var(--hi);font-weight:700}
button:focus-visible,input:focus,textarea:focus,summary:focus-visible{outline:2px solid var(--hi);outline-offset:2px}
input,textarea,select{width:100%;font-variant-numeric:tabular-nums}textarea{resize:vertical;min-height:100px}input[type=range]{margin:0;accent-color:var(--hi);padding:0}
label{display:grid;align-content:start;gap:4px;font-size:14px}label>span{font-weight:600}output{float:right;color:var(--hi)}
.tabs,.actions{display:flex;gap:7px;flex-wrap:wrap;align-items:center}.tabs button{flex:1 1 auto}
.stack{display:grid;gap:14px;min-width:0;grid-template-columns:minmax(0,1fr)}
.card,details{padding:18px;background:var(--vb-fibres,none),var(--paper);border:1px solid var(--line);border-image:var(--vb-edge,none);border-radius:var(--vb-radius,14px);box-shadow:var(--vb-shadow,none);min-width:0}
details{padding:12px 16px}summary{font-weight:650}details[open]>summary{margin-bottom:10px}
.grid,.fields,.pair,.quad{display:grid;gap:12px;align-items:start;grid-template-columns:repeat(auto-fit,minmax(min(100%,168px),1fr))}
.pair{grid-template-columns:minmax(230px,2fr) minmax(0,3fr)}.quad{grid-template-columns:repeat(4,minmax(0,1fr))}
.tile{padding:12px 14px;border-radius:10px;background:color-mix(in srgb,var(--wash) 68%,var(--paper));min-width:0}
.tile strong{display:block;font-size:1.27em;line-height:1.4;margin:3px 0;font-variant-numeric:tabular-nums}
.badge{padding:3px 10px;border-radius:6px;color:var(--hi);background:var(--wash);font-size:13px;font-weight:650}
.pass{color:color-mix(in srgb,#148356 70%,var(--ink));background:color-mix(in srgb,#148356 11%,var(--paper))}
.fail{color:color-mix(in srgb,#d03934 72%,var(--ink));background:color-mix(in srgb,#d03934 10%,var(--paper))}
.wait{color:color-mix(in srgb,#b67300 60%,var(--ink));background:color-mix(in srgb,#efae28 14%,var(--paper))}
.strong{color:var(--paper);background:var(--hi);border-color:var(--hi);font-weight:bold}
svg{display:block;width:100%;max-height:265px;overflow:visible}
.plot{display:block;padding:0;border:none;background:none;width:100%;color:var(--hi);cursor:zoom-in}
dialog{background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:16px;width:min(95vw,1100px);padding:22px}
dialog svg{max-height:74vh}dialog::backdrop{background:#070f20bb}
.list{border-top:1px solid var(--line);padding-top:10px}
@container(max-width:680px){.pair{grid-template-columns:1fr}.quad{grid-template-columns:repeat(2,minmax(0,1fr))}.card{padding:13px}.tabs button{font-size:14px;padding:7px}.fields{grid-template-columns:repeat(2,minmax(0,1fr))}}
@container(max-width:380px){.fields,.grid{grid-template-columns:1fr}}
`;
const badge=(t,c='')=>`<span class="badge ${c}">${esc(t)}</span>`;
const metric=(t,val,sub="")=>`<div class="tile"><small>${esc(t)}</small><strong>${esc(val)}</strong><small>${esc(sub)}</small></div>`;
const fold=(t,body)=>`<details><summary>${t}</summary>${body}</details>`;
const plot=(vb,content,alt)=>`<button class="plot" data-zoom aria-label="放大${esc(alt)}"><svg viewBox="${vb}" role="img" aria-label="${esc(alt)}">${content}</svg></button>`;
function target(x,y,bias,spread){
  return `<g transform="translate(${x} ${y})" stroke="currentColor" fill="none">
    ${[12,26,40].map(r=>`<circle r="${r}" opacity=".44"/>`).join("")}
    <path d="M-46 0H46M0 -46V46" opacity=".6"/><circle r="3" fill="currentColor"/>
    ${Array.from({length:24},(_,i)=>`<circle stroke="none" fill="#d57139" r="2.65" cx="${bias+spread*Math.sqrt(i/24)*Math.cos(i*2.4)}" cy="${spread*Math.sqrt(i/24)*Math.sin(i*2.4)}"/>`).join("")}</g>`;
}
function defectPlot(v,r){
  // Integrate the overlap of a narrow dark stripe and each detector cell.
  let seed=137, cells="";
  const width=v.flaw/r;
  for(let y=0;y<11;y++)for(let x=0;x<31;x++){
    const mid=15.5+v.offset+.25*(y-5);
    let sum=0,norm=0;
    for(let d=-7;d<=7;d++){
      const w=v.blur?Math.exp(-.5*(d/v.blur)**2):Number(d===0);
      sum+=w*Math.max(0,Math.min(x+d+1,mid+width/2)-Math.max(x+d,mid-width/2));
      norm+=w;
    }
    seed=seed*16807%2147483647;
    const g=Math.max(0,Math.min(255,Math.round(216-v.contrast*sum/norm+v.noise*(2*seed/2147483647-1))));
    cells+=`<rect x="${x*10}" y="${y*10}" width="9.7" height="9.7" fill="rgb(${g},${g},${g})"/>`;
  }
  return plot("0 0 310 110",cells,"刮傷像素網格");
}
function histogram(a,ref,limit) {
  const lo=Math.min(a.min,ref-limit),hi=Math.max(a.max,ref+limit);
  const bins=Array(24).fill(0), scale=x=>(x-lo)/(hi-lo)*420;
  a.xs.forEach(x=>bins[Math.max(0,Math.min(23,Math.floor(scale(x)/17.5)))]++);
  const bars=bins.map((n,i)=>{const h=82*n/Math.max(...bins);return `<rect x="${i*17.5+1}" y="${92-h}" width="15.5" height="${h}" rx="2" fill="currentColor" opacity=".75"/>`;}).join("");
  return plot("-30 0 480 120",bars+[ref-limit,ref,ref+limit].map((x,i)=>`<path d="M${scale(x)} 4V94" stroke="${i===1?'currentColor':'#d57139'}" stroke-dasharray="3 2"/>`).join("")+`<text x="210" y="111" text-anchor="middle" fill="currentColor" font-size="11">${fmt(lo)}　←　讀值分布（mm）　→　${fmt(hi)}</text>`,"讀值分布");
}

const fields={
  fov:["視野 FOV · mm","預計單軸涵蓋範圍"],camera:["同軸有效像素 · px","相機取像模式，非總畫素"],
  nominal:["標稱尺寸 · mm","工件圖面"],tol:["單側公差 ± mm","圖面，上下對稱"],limit:["量測誤差要求 ± mm","客戶驗收書，獨立於產品公差"],
  flaw:["最小特徵 · mm","客戶樣品或檢驗標準，取最窄處"],coverage:["覆蓋像素 · px","選型設定，非定位誤差"],
  allowed:["最終偏差 ± mm","客戶指定的單軸上限"],locator:["找位誤差假設 · px","同類案例或試算，非取樣格數"],
  calibration:["校正誤差 · mm","校正報告或預留"],stage:["平台誤差 · mm","機構定位規格"],fixture:["治具誤差 · mm","治具公差或試裝"],
  angle:["殘留角度 θ · °","旋轉補正誤差上限"],arm:["基準點半徑 · mm","旋轉中心到驗收點的距離"],
  bias:["固定偏移 · mm","模擬系統偏差",-0.3,.3,.01],scatter:["散點半徑 · mm","模擬分散程度，非 σ",0,.25,.01],
  noise:["雜訊","灰階振幅",0,90,1],contrast:["對比","灰階差",0,210,1],blur:["模糊 · px","水平高斯標準差",0,2,.05],offset:["位置 · px","刮傷中心平移",-7,7,.05],
  ref:["獨立參考值 · mm","標準件、量具或配方目標"],testLimit:["允許誤差 ± mm","客戶規定的單筆上限"],
  missLimit:["漏檢率上限 %","客戶允收標準"],rejectLimit:["誤判率上限 %","客戶允收標準"]
};
function controls(v,keys,labels={}){
  return '<div class="fields">'+keys.split(' ').map(k=>{
    const [name,hint]=labels[k]||fields[k];
    const [,,min,max,step]=fields[k],range=min!=null;
    return `<label><span>${name}${range?'<output data-val="'+k+'">'+fmt(v[k])+'</output>':''}</span><input data-k="${k}" aria-label="${name}" type="${range?'range':'number'}" value="${esc(v[k])}" step="${step??'any'}" ${range?'min="'+min+'" max="'+max+'"':''}><small>${hint}</small></label>`;
  }).join("")+'</div>';
}
const group=(items,chosen,key)=>'<div class="tabs">'+items.map((x,i)=>`<button data-${key}="${i}" aria-pressed="${chosen.includes(i)}">${x}</button>`).join("")+'</div>';
const rowKeys=["nominal tol limit","flaw coverage","allowed locator calibration stage fixture angle arm"];
const helps=[
  '全公差帶 = 上限 − 下限。依 VisionBench 的 10:1 初評，把全寬等分為十格，每格先配一個像素。±2 mm 就是 4 ÷ 10，不能再除以 3。若用次像素，須另有證據支持。驗收用已知尺寸複測上下限附近的工件。',
  '刮傷看寬度、缺口看最窄處，面積則用 px²。高對比有無檢查先看 2～3 px，一般外觀可試 3～5 px，AI 分類先看 5～10 px，以縮放後的模型輸入為準。降低反光或改變光向往往比增加像素更能凸顯淺刮傷。',
  '定位是找出 X、Y、θ，對位還要透過校正把影像座標轉成機台座標並移動。選穩定、非對稱的基準，分軸評估。若規格是距中心的半徑，改驗 √(ΔX² + ΔY²)。角度造成的位移上限 = 2 × 半徑 × sin(角度 ÷ 2)，使用度數。單軸可用取樣間距 = (最終偏差 − 校正 − 平台 − 治具 − 旋轉位移) ÷ 假設找位誤差 px。各項用絕對上限相加，避免重複計入。預填數字都是假設，0 表示略過。'
];
const sources=fold("參數來源與選型限制",`<div class="stack"><p>客戶規格欄依圖面或驗收書填寫。預填案例供練習。10:1 是本站尺寸取樣規則，與量測誤差要求分開。單點四捨五入最多差半格，兩點相減取整最多差一格，不能代替演算法誤差。未知時請比較多組假設。</p>
<p><a target="_blank" rel="noopener" href="https://www.keyence.com/products/vision/applications/vision-measurement-for-dimension-inspection.jsp">KEYENCE 尺寸選型</a> 的單側 5 px 範例在對稱公差時相當於全寬 10 px。<a target="_blank" rel="noopener" href="https://www.baslerweb.com/zh-tw/learning/deep-learning-cameras/">Basler 瑕疵取樣</a> 說明 2～3 與 5～10 px 的情境。對位沒有通用固定倍率，先用客戶容差減去其他誤差。</p></div>`);
// Learning copy is deliberately separate from the calculator and saved report labels.
const plainFields = {
  fov:["照片拍多寬？（mm）","工件和左右留白都算進去。"],
  camera:["照片橫向幾格？（px）","看相機輸出的圖片寬度。"],
  nominal:["圖面尺寸（mm）","圖面寫 10 ± 2，這裡填 10。"],
  tol:["工件可大或小多少？（mm）","圖面寫 ±2，這裡填 2。"],
  limit:["相機允許量錯多少？（mm）","客戶要求 ±0.2，就填 0.2。"],
  flaw:["要看見多細的刮傷？（mm）","看樣品最窄處，或查檢驗標準。"],
  coverage:["刮傷至少要佔幾格？（px）","這是選相機時自己訂的目標。"],
  allowed:["對好後最多能偏幾 mm？","看客戶規格，±2 就填 2。"],
  locator:["假設相機找偏幾格？（px）","有試拍資料就用實測值。"],
  calibration:["座標換算誤差（mm）","看校正報告。"],
  stage:["平台移動誤差（mm）","查平台的定位規格。"],
  fixture:["治具放置誤差（mm）","看治具圖面或重放測試。"],
  angle:["還差幾度？（°）","填平台轉完後可能剩下的角度。"],
  arm:["離旋轉中心多遠？（mm）","量到要對準的孔或邊緣。"],
  bias:["整組偏多少（mm）","往右拉，整組量測值一起變大。"],
  scatter:["橘點散多開（mm）","往右拉，橘點散得更開。"],
  contrast:["明暗差","越小，刮傷越接近底色。"],blur:["模糊程度","往右拉，邊緣越模糊。"],
  noise:["雜訊","往右拉，底色的雜點變多。"],offset:["左右移動（px）","看刮傷落在不同格子時的樣子。"],
  ref:["工件實際寬度（mm）","填品保量具確認的尺寸。"],
  testLimit:["每次最多可差幾 mm？","客戶寫 ±0.2，就填 0.2。"],
  missLimit:["最多可漏掉幾 % 的不良品？","填客戶的漏檢率上限。"],
  rejectLimit:["最多可錯退幾 % 的良品？","填客戶的誤判率上限。"]
};
function practice(v,keys){
  const labels={...plainFields};
  if(v.kind===2){
    labels.ref=["要對準的位置（mm）","填機台設定的目標座標。"];
    labels.testLimit=["最後最多能偏幾 mm？","填客戶對這個方向的要求。"];
  }
  return controls(v,keys,labels);
}

function intro(v){
  const facts=[
    ["公差","工件做多大才合格？","圖面寫 10 ± 2 mm，工件寬度在 8～12 mm 之間就符合尺寸要求。"],
    ["精度需求","相機最多能量錯多少？","客戶要求 ±0.2 mm。工件實際寬 10 mm，相機就要量在 9.8～10.2 mm 之間。"],
    ["解析度","照片裡一格有多大？","照片橫向拍到 100 mm，共 1,000 格，所以一格代表 0.1 mm。"],
    ["取樣條件","想用幾格看清楚細節？","希望刮傷至少佔 3 格，就拿這個條件去挑相機。"],
    ["單次誤差","這一次差多少？","用相機讀值減掉量具確認的尺寸。10.10 − 10.00 = +0.10 mm，這次多量了 0.10 mm。"]
  ];
  return `<div class="card stack">
    <h3>每次都量到差不多的數字，就代表量得準嗎？</h3>
    <p>品保確認工件寬 <b>10.00 mm</b>。相機連拍三次，量到 10.09、10.10、10.11 mm。</p>
    <div class="fields">
      ${metric("準確度　量得準嗎？","平均多量 0.10 mm","三次平均 10.10 mm，工件實際只有 10.00 mm。")}
      ${metric("重複精度　量得穩嗎？","三次只差 0.02 mm","最大值 10.11 減最小值 10.09。數字很接近，卻都量大了。")}
    </div>
    <h4>看靶心就能分清楚</h4>
    <p>靶心代表正確位置，橘點代表每次的結果。看它們離中心多遠，再看它們靠得多近。</p>
    <div class="quad">${["又準又穩","很穩，但偏右","平均在中心，跳動大","偏右，跳動也大"].map((t,i)=>`<div class="tile">${plot("0 0 130 112",target(56,56,i%2?31:0,i>1?32:6),t)}<center>${t}</center></div>`).join('')}</div>
    <div class="pair"><div class="stack"><b>試試看</b><p>先把整組偏移調到 0，再把橘點拉開。看看哪個動作影響準確度，哪個影響重複精度。</p>${practice(v,"bias scatter")}<small>外圈半徑 0.3 mm。點圖放大，按 Esc 關閉。</small></div><div data-out></div></div>
  </div>
  <h3>接案時，先分清這幾個問題</h3>
  <div class="grid">${facts.map(([t,q,a])=>`<div class="tile"><small>${t}</small><b>${q}</b><p>${a}</p></div>`).join("")}</div>`;
}

const questions=[
  "工件能差多少？相機又能量錯多少？",
  "這條刮傷在照片裡佔幾格？",
  "平台移動後，工件會偏離目標多少？"
];
const contexts=[
  "圖面規定工件可以做多大。相機可以量錯多少，要另外跟客戶確認。",
  "先看刮傷有多寬，再看相機把它拍成幾格。這裡一格就是一個像素（px）。",
  "相機先找出工件在哪裡，平台再把它移到目標位置。這裡只看左右方向，先用假設值試算。"
];
function lesson(v,i){
  const input=i===2?
    practice(v,"allowed locator")+practice(v,"calibration stage fixture")+
    fold("工件還會旋轉嗎？",`<p>中心對準了，遠處的孔仍可能偏掉。填入剩下的角度和距離，試算這個孔最多會偏多少。兩欄都填 0 就先略過。</p>${practice(v,"angle arm")}`):
    practice(v,rowKeys[i]);
  const hint=[
    '這兩個「±」分別看圖面和驗收要求。欄位只填數字。',
    '只看有沒有刮傷，可先試 3 格。要用 AI 分辨刮傷和纖維，可先試 5～10 格，以模型實際看到的圖片為準。',
    '先假設相機找偏 1 格，再把它改成 3 格，看結果差多少。下面三筆是另外預留的誤差，來源相同的誤差只算一次。'
  ][i];
  return `<div class="card stack">
    <h3>${questions[i]}</h3><p>${contexts[i]}</p>
    <div class="actions">${badge("第 1 步")}<b>${["看圖面和客戶要求","決定要看多小的瑕疵","填入客戶要求和可能的誤差"][i]}</b></div>
    <small>${hint}</small>${input}
    <div class="actions list">${badge("第 2 步")}<b>看看你的相機一格能拍多寬</b></div>
    ${practice(v,"fov camera")}
    <div data-out aria-live="polite"></div>
    ${i===1?'<div class="list stack"><b>試試看，格數夠了就一定看得見嗎？</b><p>把明暗差拉到 0，看上方的刮傷還找不找得到。調整這些滑桿只會改變模擬照片。</p>'+practice(v,"contrast blur noise offset")+'</div>':''}
  </div>${fold("這些數字從哪裡來？",[
    '工件尺寸和公差看圖面。量測誤差看客戶驗收要求。<a target="_blank" rel="noopener" href="https://www.keyence.com/products/vision/applications/vision-measurement-for-dimension-inspection.jsp">KEYENCE 的尺寸選型例子</a>在上、下兩邊各留 5 格，合起來是 10 格。',
    '寬度由客戶指定或從樣品量得。<a target="_blank" rel="noopener" href="https://www.baslerweb.com/zh-tw/learning/deep-learning-cameras/">Basler 的選型說明</a>建議只看有無先試 2～3 格，AI 分類先試 5～10 格。最後要用實際打光和樣品確認。',
    '預填值都是試算用的假設。若客戶規定的是離中心的距離，要把左右和前後的偏差各自平方、相加再開根號。別忘了實際移動後，用另一套量具查落點。'
  ][i])}`;
}

function lessonResult(v,{best:a,need,r}){
  const i=a.key, enough=a.target>0&&close(r,a.target);
  const steps=[`每格代表多少？　拍到的寬度 ÷ 橫向格數 = ${fmt(v.fov)} ÷ ${v.camera} ≈ ${fmt(r)} mm/px。`];
  let title,desc,tip;
  if(i===0){
    const low=fmt(v.nominal-v.tol),high=fmt(v.nominal+v.tol);
    title=`工件寬度在 ${low}～${high} mm 之間就符合圖面。`;
    desc=`假設量具確認這一件剛好是 ${fmt(v.nominal)} mm，相機就要量在 ${fmt(v.nominal-v.limit)}～${fmt(v.nominal+v.limit)} mm 之間，才能符合 ±${fmt(v.limit)} mm 的量測要求。`;
    steps.push(`全公差帶是工件最大和最小尺寸之差。這裡是 ${high} − ${low} = ${fmt(a.span)} mm。`,
      `10:1 的做法是把這段分成 10 格。先按一格一個像素，${fmt(a.span)} ÷ 10 = ${fmt(a.target)} mm/px。`);
    tip="試著只改「相機允許量錯多少」。相機讀值的合格範圍會變，10:1 算出的像素需求會保持一樣。要確認真的量得準，請用已知尺寸的工件試拍。";
  }else if(i===1){
    title=`刮傷在照片裡約佔 ${fmt(v.flaw/r)} 格，目標是至少 ${fmt(v.coverage)} 格。`;
    desc=enough?"格數夠了。接著要試拍，確認刮傷和底色分得開。":"刮傷佔的格數太少。試著增加照片的橫向像素，或縮小拍攝範圍。";
    steps.push(`刮傷寬度 ÷ 每格寬度 = ${fmt(v.flaw)} ÷ ${fmt(r)} ≈ ${fmt(v.flaw/r)} 格。`,
      `每格最多能有多寬？　${fmt(v.flaw)} mm ÷ ${fmt(v.coverage)} 格 ≈ ${fmt(a.target)} mm/px。`);
    tip="最少要佔幾格是你訂的目標。修改目標不會讓照片變清楚，也不代表量測結果會跳動這麼多格。";
  }else{
    const other=v.calibration+v.stage+v.fixture+a.rot;
    const image=v.locator*r;
    title=`假設誤差都往同一邊偏，合計最多偏 ${fmt(a.total)} mm。`;
    desc=`相機找偏 ${fmt(v.locator)} 格，換算成 ${fmt(image)} mm。其他誤差合計 ${fmt(other)} mm。客戶允許偏 ${fmt(v.allowed)} mm，${enough?'依這組假設，還剩 '+fmt(Math.max(0,v.allowed-a.total))+' mm 的空間。':'依這組假設，超出了 '+fmt(Math.max(0,a.total-v.allowed))+' mm。'}`;
    steps.push(`找位誤差 = 假設偏移格數 × 每格寬度 = ${fmt(v.locator)} × ${fmt(r)} ≈ ${fmt(image)} mm。`);
    if(v.arm||v.angle)steps.push(`旋轉使孔位移動的距離 = 2 × 距離 × sin(角度 ÷ 2) = 2 × ${fmt(v.arm)} × sin(${fmt(v.angle)}° ÷ 2) ≈ ${fmt(a.rot)} mm。`);
    steps.push(`校正、平台、治具、旋轉加起來 = ${fmt(v.calibration)} + ${fmt(v.stage)} + ${fmt(v.fixture)} + ${fmt(a.rot)} ≈ ${fmt(other)} mm。`);
    if(need)steps.push(`留給相機的誤差 = ${fmt(v.allowed)} − ${fmt(other)} ≈ ${fmt(a.span)} mm。除以假設偏移的 ${fmt(v.locator)} 格，每格最多約 ${fmt(a.target)} mm。`,
      `用目前的相機，最多能找偏 ${fmt(a.span)} ÷ ${fmt(r)} ≈ ${fmt(a.span/r)} 格。`);
    tip=need?"這項試算只看左右偏移。要驗收整機，請每次重新上料、拍照、移動，再用另一套量具量工件停在哪裡。":"就算相機完全找對，其他誤差也已用完客戶允許的範圍。請先檢查校正、平台、治具與旋轉。";
  }
  if(need)steps.push(`最少需要幾格？　視野 ÷ 每格允許的最大寬度 = ${fmt(v.fov)} ÷ ${fmt(a.target)}，有小數就進一格，至少要 ${need} px。計算時保留原數值。`);
  const status=i===2?(enough?"假設下符合":"假設下超出"):(enough?"取樣格數足夠":"取樣格數不足");
  return `<div class="list stack">
    <div class="actions">${badge("第 3 步")}<b>看結果</b>${badge(status,enough?"pass":"fail")}${badge("待實測","wait")}</div>
    <div><h4>${title}</h4><p>${desc}</p></div>
    <div class="grid">
      ${metric("目前每格代表",fmt(r)+" mm/px",fmt(v.fov)+" mm ÷ "+v.camera+" px")}
      ${metric("每格最多可代表",need?fmt(a.target)+" mm/px":"沒有剩餘空間",["全公差帶 ÷ 10","刮傷寬度 ÷ 目標格數","留給相機的誤差 ÷ 假設偏移格數"][i])}
      ${metric("橫向至少需要",need?need+" px":"先減少其他誤差",need?"目前有 "+v.camera+" px":"增加像素也無法解決")}
    </div>
    ${i===0?'<p>目前有 '+v.camera+' 格，'+(enough?'已達到':'還沒達到')+' 10:1 要求的 '+need+' 格。這一步只檢查像素夠不夠。</p>':''}
    ${fold("這些數字怎麼算？",'<ol>'+steps.map(t=>'<li>'+t+'</li>').join('')+'</ol>')}
    ${visual(v,a,r)}
    <p>${tip}</p>
  </div>`;
}

function practiceCheck(v){
  const quality=v.kind===1;
  const ask=[
    "同一件工件連拍幾次，有哪一次量錯太多？",
    "有瑕疵的工件漏了幾件？良品又錯退了幾件？",
    "平台移動後，每次都停在客戶允許的範圍內嗎？"
  ];
  const hint=[
    "用量具確認寬度，再固定工件連拍。每次都量同一個位置。接近公差上、下限的工件也要各測一批。",
    "貼上兩欄資料。左欄填品保確認的結果，右欄填程式的判定。良品填 OK，不良品填 NG。要量刮傷寬度，請選「尺寸量測」。",
    "每次重新上料、拍照、移動後，用另一套量具確認最後的位置。一次只看一個方向，左右和前後分開測。"
  ];
  return `<div class="card stack">
    ${group(names,[v.kind],"kind")}
    <div><h3>${ask[v.kind]}</h3><p>${hint[v.kind]}</p></div>
    ${practice(v,quality?"missLimit rejectLimit":"ref testLimit")}
    <label>${quality?"貼上品保和程式的結果，每列一件":"貼上同一批的讀值（mm），每列一筆"}
      <textarea data-k="raw" maxlength="120000" placeholder="${quality?'OK&#9;OK&#10;NG&#9;NG':'可直接從 Excel 複製，請略過欄名'}">${esc(v.raw)}</textarea>
    </label>
    <div class="actions"><button class="strong" data-action="example">載入練習資料</button><button data-action="clear">清空讀值</button><small>練習不會存進正式專案。</small></div>
    <div data-out aria-live="polite"></div>
  </div>`;
}

function explainTest(v,a){
  const status=badge(a.ok===null?"還缺樣品":a.ok?"這批符合要求":"這批不符合要求",a.ok===null?"wait":a.ok?"pass":"fail");
  if(v.kind===1){
    const {good,bad,miss,reject}=a;
    const detected=bad-miss;
    const missing=(!good||!bad)?`還缺${good?"不良品":"良品"}，這批只能評估一種錯誤。`:"";
    return `<div class="list stack">
      <div class="actions">${status}<b>共檢查 ${a.n} 件</b></div>
      <div class="fields">
        ${metric("不良品被當成良品",bad?"漏掉 "+miss+" 件":"缺不良品",bad?"共 "+bad+" 件不良品，抓到 "+detected+" 件。":"請加入品保標成 NG 的樣品。")}
        ${metric("良品被當成不良品",good?"錯退 "+reject+" 件":"缺良品",good?"共 "+good+" 件良品，放行 "+(good-reject)+" 件。":"請加入品保標成 OK 的樣品。")}
      </div>
      <div class="grid">
        ${metric("檢出率",rate(detected,bad),bad?detected+" ÷ "+bad:"無法計算")}
        ${metric("漏檢率",rate(miss,bad),bad?miss+" ÷ "+bad+"，上限 "+v.missLimit+"%":"無法計算")}
        ${metric("誤判率",rate(reject,good),good?reject+" ÷ "+good+"，上限 "+v.rejectLimit+"%":"無法計算")}
      </div>
      <div style="display:flex;gap:2px;height:16px">${[good-reject,reject,detected,miss].map((n,i)=>`<div style="flex:${n};background:${i%2?'#ce6338':'var(--hi)'}"></div>`).join('')}</div>
      <small>從左往右依序是良品和不良品，橘色部分是判錯的件數。</small>
      <p>${missing}漏檢率只看不良品，誤判率只看良品。把各自的比例乘 100 就是百分比。</p>
    </div>`;
  }
  const {xs,avg,min,max,bias,worst,span,sd}=a;
  const mismatch=xs.findIndex(x=>!close(Math.abs(x-v.ref),v.testLimit));
  const low=fmt(v.ref-v.testLimit),high=fmt(v.ref+v.testLimit);
  const msg=mismatch<0?`這 ${a.n} 筆都在 ${low}～${high} mm 內。`:
    `第 ${mismatch+1} 筆是 ${fmt(xs[mismatch])} mm，超出 ${low}～${high} mm 的範圍。`;
  const meaning=v.kind===0?"量具確認的寬度":"要對準的位置";
  const total=xs.reduce((sum,x)=>sum+x,0);
  return `<div class="list stack">
    <div class="actions">${status}<b>${msg}</b></div>
    <p>逐筆跟${meaning} ${fmt(v.ref)} mm 比較。只要有一筆差超過 ${fmt(v.testLimit)} mm，這批就不通過。</p>
    <div class="fields">
      ${metric("最遠差多少？",fmt(worst)+" mm","所有讀值中，離參考值最遠的一筆。")}
      ${metric("讀值跳動多少？",fmt(span)+" mm",fmt(max)+" − "+fmt(min)+"，這段距離叫全距。")}
      ${metric("平均偏差",fmt(bias)+" mm","平均 "+fmt(avg)+" 減掉參考值 "+fmt(v.ref)+"。")}
    </div>
    ${histogram(a,v.ref,v.testLimit)}
    <small>中線是${meaning}，兩條橘線是允許範圍。長條越高，落在該區間的次數越多。</small>
    ${fold("想看標準差和 ±3σ？",`<div class="stack">
      <p>先看讀值有多集中。相同條件下測得越穩，標準差通常越小。</p>
      <div class="fields">${metric("樣本標準差 s",fmt(sd)+" mm")}${metric("平均值 ± 3s",fmt(avg)+" ± "+fmt(3*sd)+" mm")}</div>
      <p>把 ${a.n} 筆讀值加起來再除以筆數，平均是 ${fmt(total)} ÷ ${a.n} ≈ ${fmt(avg)} mm。</p>
      <p>每筆減平均再平方，全部相加得到 ${fmt(sd**2*(a.n-1))} mm²。除以筆數減一，再開根號，得到 s = √(${fmt(sd**2*(a.n-1))} ÷ ${a.n-1}) ≈ ${fmt(sd)} mm。</p>
      <p>用這批的 s 估計長期的 σ。若客戶約定看 ±3σ，就把 s 乘 3，當作平均值兩邊各自的估計範圍。這無法保證每一筆都落在裡面。</p></div>`)}
  </div>`;
}

function showPlan(v,p,quick){
  if(!quick)return lessonResult(v,p);
  const {best,need,r,rows}=p;
  const limiting=rows.filter(a=>a.target===best.target).map(a=>names[a.key]).join('、');
  return `<div class="stack">
  <div class="grid">${metric("物方解析度",fmt(r)+" mm/px",fmt(v.fov)+" mm ÷ "+v.camera+" px")}
  ${metric("取樣間距上限",need?fmt(best.target)+" mm/px":"預算不足",limiting)}
  ${metric("單軸至少需要",need?need+" px":"無解","視野 ÷ 最嚴格間距，無條件進位")}</div>
  ${rows.map(a=>`<div class="list stack"><div class="actions"><h4>${names[a.key]}</h4>
    ${close(r,a.target)&&a.target>0?badge("計算符合","pass"):badge("不符合","fail")}${badge("待實測","wait")}</div>
    <p>${a.formula}</p><p>${a.note}</p>
    </div>`).join('')}
  <small>計算狀態只比對所填條件。已知偏差、重複性、誤判與漏檢需分別驗證。</small>
  ${quick&&need?'<div class="actions"><button class="strong" data-action="apply">套用最嚴格條件至下方速算</button><small>下方保留工件、視野與相機設定，改用等效取樣特徵及 10:1 開關，依實際兩軸重新計算。</small></div>':''}
  </div>`;
}
function visual(v,a,r){
  if(a.key===0){

    return plot("0 0 400 92",`<rect x="60" y="28" width="280" height="30" fill="currentColor" opacity=".13"/>
    ${Array.from({length:11},(_,i)=>`<path d="M${60+28*i} 25v36" stroke="currentColor"/>`).join('')}

    <g fill="currentColor" font-size="12" text-anchor="middle"><text x="60" y="78">${fmt(v.nominal-v.tol)}</text><text x="340" y="78">${fmt(v.nominal+v.tol)}</text><text x="200" y="15">把工件合格的範圍分成 10 格</text><text x="200" y="78">${fmt(v.nominal)} mm</text></g>`,"公差帶")+'<small>左邊是工件最小尺寸，右邊是最大尺寸。中間每格占整段的十分之一。</small>';
  }
  if(a.key===1) return defectPlot(v,r)+'<small>放大的模擬照片，每個方格代表一個像素。中間較暗的斜線是刮傷。</small>';
  const scale=52/Math.max(v.allowed,a.total),dx=scale*a.total;
  return plot("0 0 340 136",`<g transform="translate(130 68)" fill="none" stroke="currentColor"><circle r="${scale*v.allowed}" stroke-dasharray="3 2"/><path d="M-84 0H120M0 -62V62"/><g transform="translate(${dx} 0) rotate(${v.angle})" stroke="#d57139" stroke-width="2"><rect x="-29" y="-18" width="58" height="36" rx="4"/><path d="M-7 0H7M0 -7V7"/></g></g><text x="222" y="45" fill="currentColor" font-size="11">向右偏的例子</text>`,"對位靶心")+`<small>大十字是目標，虛線圈代表客戶容許的距離。看橘色十字有沒有超出虛線圈。</small>`;
}
function planning(v,tasks,quick){
  if(!quick)return lesson(v,tasks[0]);
  return `<div class="stack card">
  ${quick?'<div class="actions">'+badge('可複選')+'<b>依任務計算取樣需求</b></div>'+group(names,tasks,'task'):''}
  <div class="actions">${badge("客戶規格")}<small>預設案例可改，水平、垂直分別評估</small></div>
  ${controls(v,"fov camera")}
  ${tasks.map(i=>`<div class="stack list"><div class="actions"><h4>${names[i]}</h4>${badge(i===0?'全公差帶 ÷ 10':'假設條件','wait')}</div>
    ${controls(v,rowKeys[i])}${i===1&&!quick?controls(v,"contrast blur noise offset"):''}
    ${quick?fold("如何決定參數",helps[i]):'<p>'+helps[i]+'</p>'}</div>`).join('')}
  <div data-out></div></div>${sources}`;
}

function validation(v,live){
  if(!live)return practiceCheck(v);
  const quality=v.kind===1;
  const txt=(key,title)=>`<label>${title}<input type="text" maxlength="160" data-k="${key}" value="${esc(v[key])}"></label>`;
  return `<div class="card stack">
   <div class="actions"><h3>實機驗證</h3>${badge(live?'專案紀錄':'練習區，不寫入專案','wait')}</div>
   ${group(names,[v.kind],'kind')}
   <p>${["同一件固定重拍，另用接近上下限的標準件分批驗證。每批只用一個參考值。","請貼上兩欄 Excel 資料，第一欄為品保標記，第二欄為程式判定。包含門檻上下的 OK 與 NG 樣品。若要檢查刮傷寬度，改用尺寸量測。","每次重新上料、拍照、補正後，以獨立量具複測落點。X、Y 分批記錄。"][v.kind]}</p>
   ${live?'<div class="fields">'+txt("batch","樣品／批次")+txt("condition","條件與量具（包含軸向）")+'</div>':''}
   ${controls(v,quality?"missLimit rejectLimit":"ref testLimit")}
   <label>貼上 Excel 資料 · ${quality?"每列一件，OK 或 NG":"同一條件的讀值，單位 mm"}<textarea data-k="raw" maxlength="120000" placeholder="${quality?'OK&#9;OK&#10;NG&#9;NG':'每列一筆，或用逗號分隔，不含欄名'}">${esc(v.raw)}</textarea></label>
   <div class="actions">${live?'':'<button data-action="example">載入練習資料</button>'}<button data-action="clear">清空讀值</button></div>
   <div data-out></div></div>`;
}
const rate=(k,n)=>n?fmt(k/n*100)+"%":"無樣本";
function testResult(v,a,live) {
  if(!live)return {html:explainTest(v,a)};
  const isOK=a.ok===true, verdict=a.ok===null?"待實測 · 缺樣本":isOK?(live?"實測通過 · 僅本批":"本批符合"):"不符合";
  const status=badge((live?'':'練習判讀 · ')+verdict,a.ok===null?'wait':isOK?'pass':'fail');
  let metrics,body,summary,criteria;
  if(v.kind===1){
    const {good,bad,reject,miss}=a;
    metrics=[["檢出率",rate(bad-miss,bad)],["漏檢率",rate(miss,bad)],["誤判率",rate(reject,good)],["總件數",a.n]];
    criteria=`漏檢 ≤ ${v.missLimit}%，誤判 ≤ ${v.rejectLimit}%`;
    summary=`良品 ${good}、誤判 ${reject}，不良 ${bad}、漏檢 ${miss}。`;
    body=`<p>${summary}</p><div style="display:flex;gap:2px;height:16px">${[good-reject,reject,bad-miss,miss].map((n,i)=>`<div style="flex:${n};background:${i%2?'#ce6338':'var(--hi)'}"></div>`).join('')}</div><small>由左到右為良品、再來是不良品，橘色代表判錯。</small>`+
      fold("計算方式與母數",`檢出率 = (${bad} − ${miss}) ÷ ${bad}。漏檢率 = ${miss} ÷ ${bad}。誤判率 = ${reject} ÷ ${good}。比值乘 100 得百分比。分母為 0 時無法評估該項。`);
  } else {
    const {n,avg,min,max,bias,worst,span,sd}=a;
    criteria=`參考 ${v.ref} mm，單次誤差範圍 ±${v.testLimit} mm（以絕對值判定）`;
    metrics=[["平均值",fmt(avg)],["平均偏差",fmt(bias)],["最大絕對誤差",fmt(worst)],["全距",fmt(span)],["最小值",fmt(min)],["最大值",fmt(max)],["標準差 s",fmt(sd)],["估計 ±3σ","±"+fmt(3*sd)]];
    summary=`${n} 筆，單位 mm。`;
    body=histogram(a,v.ref,v.testLimit)+`<small>${summary} 中線為參考值，橘線為允差。單筆都在範圍內才算本批符合。3s 另列，未當成最大誤差保證。</small>`+
    fold("數值代入與統計定義",`<p>平均 = 總和 ${fmt(a.xs.reduce((s,x)=>s+x,0))} ÷ ${n}。偏差 = ${fmt(avg)} − ${v.ref}。最大絕對誤差取每筆讀值減參考值後的絕對值最大者。全距 = ${fmt(max)} − ${fmt(min)}。</p><p>每筆減平均再平方，加總得到 ${fmt(sd**2*(n-1))} mm²。樣本標準差 s = √(平方和 ÷ (${n} − 1))。以 s 估計母體 σ，平均 ± 3s = ${fmt(avg)} ± ${fmt(3*sd)} mm。</p>`);
  }
  const entry={type:names[v.kind],batch:v.batch,condition:v.condition,raw:v.raw,criteria,verdict,day:new Date().toLocaleDateString('sv-SE'),summary:summary+metrics.map(([k,n])=>k+" "+n).join("，")};
  return {entry,html:`<div class="stack"><div class="actions">${status}<small>${esc(criteria)}</small></div><div class="quad">${metrics.map(([k,n])=>metric(k,n)).join("")}</div>${body}<small>正式驗收另依約定的取樣計畫、量具不確定度及邊界判定規則。</small>${live?'<button class="strong" data-action="save">加入精度紀錄</button>':''}</div>`};
}

export function mount(root,mode,emit) {
  const quick=mode==="quick",live=mode==="records",key="vb.precision.v1."+mode;
  let v={...defaults},pending;
  if(!live)try{const saved=JSON.parse(sessionStorage.getItem(key)||'{}');for(const k of Object.keys(v))if(saved[k]!=null)v[k]=saved[k];}catch{}
  const persist=()=>{if(!live)try{sessionStorage.setItem(key,JSON.stringify(v));}catch{}};
  const tasks=()=>quick?v.tasks:[v.tab-1];
  root.innerHTML=`<style>${css}</style><div class="lab"><div id="panel" class="stack"></div><dialog><button data-action="close">關閉 · Esc</button><div></div></dialog></div>`;
  const panel=root.querySelector('#panel'),dialog=root.querySelector('dialog');
  function update(){
    persist();
    const out=panel.querySelector('[data-out]');
    pending=null;
    const openDetails=[...out.querySelectorAll('details[open]')].map(d=>d.querySelector('summary').textContent);
    try{
      if(live||(!quick&&v.tab===4)){
        if(!live&&!v.raw.trim()){
          out.innerHTML='<p class="tile">還沒有資料？按「載入練習資料」，就能看一個完整例子。</p>';
          return;
        }
        const a=analyze(v),result=testResult(v,a,live);
        out.innerHTML=result.html;
        pending=result.entry;
      }else if(!quick&&v.tab===0){
        out.innerHTML=plot("0 0 230 108",target(110,54,134*v.bias,134*v.scatter),"重複讀值");
      }else{
        const p=plan(v,tasks());
        out.innerHTML=showPlan(v,p,quick);
        if(p.need){
          let {span,count}=p.best;
          if(count<1 || count>10 || !Number.isInteger(count*2) || span>100){count=1;span=p.best.target;}
          pending={span,count,primary:names[p.best.key],tol:tasks().includes(0)?v.tol:0,summary:
            p.rows.map(a=>names[a.key]+"　"+a.formula+" "+a.note).join("\n")+
            `\n單軸試算 ${v.fov} mm / ${v.camera} px，至少 ${p.need} px。精度待實測。`};
        }
      }
    }catch(err){
      out.innerHTML=`<p class="tile" role="status">${esc(err.message)}</p>`;
    }
    for(const d of out.querySelectorAll('details')) d.open=openDetails.includes(d.querySelector('summary').textContent);
    panel.querySelectorAll('output').forEach(o=>o.value=fmt(v[o.dataset.val]));
  }
  function render(){
    panel.innerHTML=(quick||live?"":group(["基礎觀念",...names,"實機驗證"],[v.tab],"tab"))+
      (live||(!quick&&v.tab===4)?validation(v,live):!quick&&v.tab===0?intro(v):planning(v,tasks(),quick))+
      '<small role="status" id="feedback"></small>';
    update();
  }
  panel.oninput=e=>{
    const t=e.target,k=t.dataset.k;
    if(!k)return;
    v[k]=['number','range'].includes(t.type)?t.valueAsNumber:t.value;
    update();
  };
  root.querySelector('.lab').onclick=e=>{
    const b=e.target.closest("button");
    if(!b)return;
    const {tab,task,kind,zoom,action}=b.dataset;
    if(zoom!==undefined){dialog.querySelector("div").innerHTML=b.innerHTML;dialog.showModal();return;}
    if(action==="close"){dialog.close();return;}
    if(tab!=null)v.tab=+tab;
    if(task!=null)v.tasks=v.tasks.includes(+task)?v.tasks.filter(n=>n!==+task):[...v.tasks,+task].sort();
    if(kind!=null&&+kind!==v.kind){
      if(v.raw.trim()&&!confirm(live?"切換任務會清除尚未加入紀錄的讀值，繼續嗎？":"切換練習會清空目前的讀值，繼續嗎？"))return;
      v.kind=+kind;v.raw="";v.ref=v.kind===2?100:live?v.nominal:10;v.testLimit=v.kind===2?v.allowed:v.limit;
    }
    if(action==="clear")v.raw="";
    if(action==="example"&&!live){
      if(v.raw.trim()&&!confirm("要用範例取代目前的練習資料嗎？"))return;
      if(v.kind!==1&&!Number.isFinite(v.ref)) v.ref=v.kind===2?100:10;
      v.raw=v.kind===1?"OK\tOK\nNG\tNG\nNG\tOK\nOK\tOK":(v.kind===0?[.09,.1,.11]:[-.02,.03,.01,.02,0,-.01,.03,.04,.01]).map(n=>fmt(v.ref+n)).join("\n");
    }
    if(action==="save"||action==="apply"){
      if(!pending)return;
      const feedback=panel.querySelector('#feedback');
      if(live&&(!v.batch.trim()||!v.condition.trim())){feedback.textContent="請填寫樣品批次與實測條件。";return;}
      if(quick&&(pending.span<.001||pending.span>100||pending.count<1||pending.count>10||pending.tol>100||pending.tol&&pending.tol<.0001)){
        feedback.textContent="超出下方速算的特徵、公差或取樣範圍，請保留上方試算。";return;
      }
      emit(pending);
      if(live){v.raw="";render();}else feedback.textContent="已帶入下方速算，請核對實際雙軸視野。";
      return;
    }
    render();
  };
  render();
}
export default function({parentElement,data,setTriggerValue}){
  const container=parentElement.querySelector(".precision-mount");
  if(!container.shadowRoot) mount(container.attachShadow({mode:"open"}),data.mode,payload=>setTriggerValue("entry",payload));
}
