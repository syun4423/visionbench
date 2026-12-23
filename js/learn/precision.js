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
function controls(v,keys){
  return '<div class="fields">'+keys.split(' ').map(k=>{
    const [name,hint,min,max,step]=fields[k],range=min!=null;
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
function intro(v){
  const cards=[["解析度","同方向 FOV ÷ 有效像素數，單位 mm/px。"],["取樣條件","選定要讓特徵跨幾格，或公差分幾等份。"],["產品公差","圖面允許的產品範圍。"],["精度需求","客戶規定的量測或落點允許誤差。"],["準確度","比對獨立參考值，看量得準不準。"],["重複精度","同一條件重複測，看讀值分散程度。"],["單次誤差","每次讀值減參考值，正值表示偏大。"]];
  return `<div class="card stack"><div class="actions">${badge("互動示意")}<h3>量得穩，也可能一直偏右</h3></div>
  <div class="quad">${["準且穩","偏但穩","平均接近、分散","偏且分散"].map((t,i)=>`<div class="tile">${plot("0 0 130 112",target(56,56,i%2?31:0,i>1?32:6),t)}<center>${t}</center></div>`).join('')}</div>
  <div class="pair"><div class="stack">${controls(v,"bias scatter")}<small>十字中心為真值，外圈半徑 0.3 mm。橘點為模擬讀值。點圖可放大，Esc 關閉。</small></div><div data-out></div></div></div>
  <div class="grid">${cards.map(([t,d])=>`<div class="tile"><b>${t}</b><p>${d}</p></div>`).join('')}</div>`;
}
function showPlan(v,p,quick){
  const {best,need,r,rows}=p;
  const limiting=rows.filter(a=>a.target===best.target).map(a=>names[a.key]).join('、');
  return `<div class="stack">
  <div class="grid">${metric("物方解析度",fmt(r)+" mm/px",fmt(v.fov)+" mm ÷ "+v.camera+" px")}
  ${metric("取樣間距上限",need?fmt(best.target)+" mm/px":"預算不足",limiting)}
  ${metric("單軸至少需要",need?need+" px":"無解","視野 ÷ 最嚴格間距，無條件進位")}</div>
  ${rows.map(a=>`<div class="list stack"><div class="actions"><h4>${names[a.key]}</h4>
    ${close(r,a.target)&&a.target>0?badge("計算符合","pass"):badge("不符合","fail")}${badge("待實測","wait")}</div>
    <p>${a.formula}</p><p>${a.note}</p>
    ${quick?'':visual(v,a,r)}</div>`).join('')}
  <small>計算狀態只比對所填條件。已知偏差、重複性、誤判與漏檢需分別驗證。</small>
  ${quick&&need?'<div class="actions"><button class="strong" data-action="apply">套用最嚴格條件至下方速算</button><small>下方保留工件、視野與相機設定，改用等效取樣特徵及 10:1 開關，依實際兩軸重新計算。</small></div>':''}
  </div>`;
}
function visual(v,a,r){
  if(a.key===0){
    const shift=Math.min(139,v.limit/v.tol*140);
    return plot("0 0 400 92",`<rect x="60" y="28" width="280" height="30" fill="currentColor" opacity=".13"/>
    ${Array.from({length:11},(_,i)=>`<path d="M${60+28*i} 25v36" stroke="currentColor"/>`).join('')}
    <path stroke="#d57139" stroke-width="6" d="M${200-shift} 43 h${2*shift}"/>
    <g fill="currentColor" font-size="12" text-anchor="middle"><text x="60" y="78">${fmt(v.nominal-v.tol)}</text><text x="340" y="78">${fmt(v.nominal+v.tol)}</text><text x="200" y="15">全公差帶 · 十等分</text><text x="200" y="78">${fmt(v.nominal)} mm</text></g>`,"公差帶")+'<small>橘線以標稱值為中心示意量測允差，超過公差帶時截短。它不會改變圖面上下限。</small>';
  }
  if(a.key===1) return defectPlot(v,r)+'<small>31 × 11 px 合成局部影像。調整有效像素、光源對比或模糊程度，觀察斜刮傷。取樣門檻只改選型條件。</small>';
  const scale=52/Math.max(v.allowed,a.total),dx=scale*a.total;
  return plot("0 0 340 136",`<g transform="translate(130 68)" fill="none" stroke="currentColor"><circle r="${scale*v.allowed}" stroke-dasharray="3 2"/><path d="M-84 0H120M0 -62V62"/><g transform="translate(${dx} 0) rotate(${v.angle})" stroke="#d57139" stroke-width="2"><rect x="-29" y="-18" width="58" height="36" rx="4"/><path d="M-7 0H7M0 -7V7"/></g></g><text x="222" y="45" fill="currentColor" font-size="11">偏移上限示意</text>`,"對位靶心")+`<small>橘色工件沿 X 軸示意最壞偏移，虛線半徑為單軸容許值。旋轉項 ${fmt(a.rot)} mm。補正後請用獨立量具檢查實際落點。</small>`;
}
function planning(v,tasks,quick){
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
    try{
      if(live||(!quick&&v.tab===4)){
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
      if(v.raw.trim()&&!confirm("切換任務會清除尚未加入紀錄的讀值，繼續嗎？"))return;
      v.kind=+kind;v.raw="";v.ref=v.kind===2?100:v.nominal;v.testLimit=v.kind===2?v.allowed:v.limit;
    }
    if(action==="clear")v.raw="";
    if(action==="example"&&!live){
      v.raw=v.kind===1?"OK\tOK\nNG\tNG\nNG\tOK\nOK\tOK":[-.02,.03,.01,.02,0,-.01,.03,.04,.01].map(n=>fmt(v.ref+n)).join("\n");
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
