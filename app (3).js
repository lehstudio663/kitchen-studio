'use strict';
/* ===== state ===== */
const KEY = 'kitchen-app.v1';
let S = {projects:{}, cur:null, defaults:null};
const UI = {tab:'room', view:'plan', sel:null, wall:0};
const HIST = {};   // id -> {undo:[], redo:[]}
const VB = {};     // view key -> viewBox
const $ = (s)=>document.querySelector(s);
const cv = $('#cv'), panel = $('#panel');

function load() {
  try { const r = JSON.parse(localStorage.getItem(KEY)||'null'); if (r && r.projects) S = r; } catch(e){}
  Object.values(S.projects).forEach(q=>{ q.std={...defaultStd(),...q.std}; });
  if (!S.cur || !S.projects[S.cur]) {
    const ids = Object.keys(S.projects);
    if (ids.length) S.cur = ids[0]; else { const p = mk('مطبخ جديد'); S.projects[p.id]=p; S.cur=p.id; }
  }
}
function mk(name, pts) {
  const p = newProject(name, pts);
  if (S.defaults) { p.std = JSON.parse(JSON.stringify(S.defaults.std)); p.types = JSON.parse(JSON.stringify(S.defaults.types)); }
  return p;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){ toast('مش قادر يحفظ: '+e.message); } }
const P = ()=>S.projects[S.cur];
function hist(){ return HIST[S.cur] = HIST[S.cur] || {undo:[], redo:[]}; }
function snap(){ const h=hist(); h.undo.push(JSON.stringify(P())); if(h.undo.length>80)h.undo.shift(); h.redo=[]; }
function mutate(fn, opt) {
  opt=opt||{};
  snap(); fn(P()); P().updated=Date.now(); save();
  if (opt.fit) fitView();
  renderAll();
}
function undo(){ const h=hist(); if(!h.undo.length)return; h.redo.push(JSON.stringify(P())); S.projects[S.cur]=JSON.parse(h.undo.pop()); fixSel(); save(); renderAll(); }
function redo(){ const h=hist(); if(!h.redo.length)return; h.undo.push(JSON.stringify(P())); S.projects[S.cur]=JSON.parse(h.redo.pop()); fixSel(); save(); renderAll(); }
function fixSel(){ const p=P(); if(UI.sel && !p.units.find(u=>u.id===UI.sel)) UI.sel=null; const n=p.room.pts.length; if(UI.wall>=n)UI.wall=0; if(UI.view!=='plan'&&UI.view>=n)UI.view='plan'; }
function toast(m){ const t=$('#toast'); t.textContent=m; t.hidden=false; clearTimeout(toast.t); toast.t=setTimeout(()=>t.hidden=true,2600); }
function num(v){ if(v==null)return NaN; v=String(v).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫,]/g,'.').replace(/[^\d.\-]/g,''); return v===''?NaN:parseFloat(v); }

/* ===== view / canvas ===== */
function viewKey(){ return S.cur+':'+UI.view; }
function fitView() {
  const p=P(), r=cv.getBoundingClientRect(); if(!r.width) return;
  const b = UI.view==='plan' ? planBox(p) : elevBox(p, UI.view);
  const asp=r.width/r.height; let w=b.w, h=b.h;
  if (w/h<asp) w=h*asp; else h=w/asp;
  VB[viewKey()] = {x:b.x+b.w/2-w/2, y:b.y+b.h/2-h/2, w, h};
}
function vb(){ if(!VB[viewKey()]) fitView(); return VB[viewKey()]; }
function renderStage() {
  const p=P(), v=vb(), r=cv.getBoundingClientRect();
  const k=v.w/(r.width||360);
  cv.setAttribute('viewBox', `${R1(v.x)} ${R1(v.y)} ${R1(v.w)} ${R1(v.h)}`);
  const bad=issues(p);
  cv.innerHTML = UI.view==='plan' ? planSVG(p,k,UI.sel,bad,{grid:UI.grid}) : elevSVG(p,UI.view,k,UI.sel,bad);
  const n=Object.keys(bad).length;
  $('#warn').textContent = n ? '⚠ '+n+' وحدة فيها مشكلة' : '';
}
function renderChips() {
  const p=P(), n=p.room.pts.length;
  let h=`<button class="chip ${UI.view==='plan'?'on':''}" data-v="plan">المسقط</button>`;
  for(let i=0;i<n;i++) h+=`<button class="chip ${UI.view===i?'on':''}" data-v="${i}">حيطة ${i+1}</button>`;
  $('#chips').innerHTML=h;
}
$('#chips').addEventListener('click',e=>{
  const b=e.target.closest('[data-v]'); if(!b)return;
  UI.view = b.dataset.v==='plan'?'plan':+b.dataset.v;
  if (UI.view!=='plan') UI.wall=UI.view;
  fitView(); renderAll();
});
function zoom(f){ const v=vb(); const cx=v.x+v.w/2, cy=v.y+v.h/2; v.w*=f; v.h*=f; v.x=cx-v.w/2; v.y=cy-v.h/2; renderStage(); }
$('#zIn').onclick=()=>zoom(.7); $('#zOut').onclick=()=>zoom(1.4); $('#zFit').onclick=()=>{fitView();renderStage();};
$('#zGrid').onclick=()=>{UI.grid=!UI.grid;$('#zGrid').style.background=UI.grid?'#c8963e':'';renderStage();};

/* pointer: select, drag units, pan, pinch */
const ptrs=new Map(); let drag=null, pan=null, pinch=null;
function toWorld(cx,cy){ const m=cv.getScreenCTM().inverse(); const pt=cv.createSVGPoint(); pt.x=cx; pt.y=cy; const q=pt.matrixTransform(m); return {x:q.x,y:q.y}; }
cv.addEventListener('pointerdown',e=>{
  cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if (ptrs.size===2) { drag=null; pan=null; const [a,b]=[...ptrs.values()]; pinch={d:Math.hypot(a.x-b.x,a.y-b.y), v:{...vb()}, mid:{x:(a.x+b.x)/2,y:(a.y+b.y)/2}}; return; }
  const g=e.target.closest('[data-u]');
  if (g) {
    const u=P().units.find(x=>x.id===g.dataset.u); if(!u)return;
    UI.sel=u.id; if(!isCorner(u)) UI.wall=u.wall;
    const wd=toWorld(e.clientX,e.clientY); let off=0;
    if (!isCorner(u)) { const w=wall(P(),u.wall); off = (UI.view==='plan'? sOf(w,wd): wd.x) - u.pos; }
    drag={id:u.id,off,moved:false,sx:e.clientX,sy:e.clientY};
    renderStage(); renderPanel();
  } else { pan={sx:e.clientX,sy:e.clientY,v:{...vb()}}; }
});
cv.addEventListener('pointermove',e=>{
  if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const r=cv.getBoundingClientRect();
  if (pinch && ptrs.size>=2) {
    const [a,b]=[...ptrs.values()], d=Math.hypot(a.x-b.x,a.y-b.y), f=pinch.d/d, v=VB[viewKey()];
    const cx=pinch.v.x+(pinch.mid.x-r.left)/r.width*pinch.v.w, cy=pinch.v.y+(pinch.mid.y-r.top)/r.height*pinch.v.h;
    v.w=pinch.v.w*f; v.h=pinch.v.h*f;
    const mx=(a.x+b.x)/2, my=(a.y+b.y)/2;
    v.x=cx-(mx-r.left)/r.width*v.w; v.y=cy-(my-r.top)/r.height*v.h;
    renderStage(); return;
  }
  if (drag) {
    if (!drag.moved && Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)<6) return;
    if (!drag.moved) { snap(); drag.moved=true; }
    dragUnit(e); return;
  }
  if (pan) { const v=VB[viewKey()], k=pan.v.w/r.width; v.x=pan.v.x-(e.clientX-pan.sx)*k; v.y=pan.v.y-(e.clientY-pan.sy)*k; renderStage(); }
});
function endPtr(e){ ptrs.delete(e.pointerId); if(ptrs.size<2)pinch=null; if(!ptrs.size){ if(drag&&drag.moved){P().updated=Date.now();save();renderPanel();} drag=null; pan=null; } }
cv.addEventListener('pointerup',endPtr); cv.addEventListener('pointercancel',endPtr);
function dragUnit(e) {
  const p=P(), u=p.units.find(x=>x.id===drag.id); if(!u||isCorner(u))return;
  const wd=toWorld(e.clientX,e.clientY), k=vb().w/cv.getBoundingClientRect().width;
  if (UI.view==='plan') {
    let best=u.wall, bd=1e12;
    p.room.pts.forEach((_,i)=>{ const w=wall(p,i), s=Math.max(0,Math.min(w.L,sOf(w,wd))), q=wpt(w,s,0), d=Math.hypot(q.x-wd.x,q.y-wd.y); if(d<bd){bd=d;best=i;} });
    if (best!==u.wall) { u.wall=best; drag.off=u.w/2; UI.wall=best; }
  }
  const w=wall(p,u.wall);
  const s=(UI.view==='plan'? sOf(w,wd): wd.x) - drag.off;
  u.pos = R1(snapPos(p,u,u.wall,s,14*k));
  renderStage();
}
function snapPos(p,u,i,pos,thr) {
  const w=wall(p,i); const c=[0,w.L-u.w,(w.L-u.w)/2];
  wallUnits(p,i).forEach(x=>{ if(x.u.id===u.id)return; c.push(x.ext[1], x.ext[0]-u.w); });
  wallOpenings(p,i).forEach(o=>{ c.push(o.pos+o.w, o.pos-u.w); });
  let best=pos, bd=thr; c.forEach(v=>{ const d=Math.abs(v-pos); if(d<bd){bd=d;best=v;} });
  return best;
}

/* ===== panel ===== */
function inp(label,f,val,extra){ return `<label class="f">${label}<input inputmode="decimal" data-f="${f}" value="${val}" ${extra||''}></label>`; }
function renderPanel() {
  document.querySelectorAll('#tabs button').forEach(b=>b.classList.toggle('on',b.dataset.tab===UI.tab));
  const y=panel.scrollTop;
  panel.innerHTML = ({room:tabRoom,units:tabUnits,std:tabStd,out:tabOut})[UI.tab]();
  panel.scrollTop=y;
  if (UI.tab==='out') genPreview();
}
function wallChips(){
  const n=P().room.pts.length; let h='<div class="ul">';
  for(let i=0;i<n;i++) h+=`<button class="chip ${UI.wall===i?'on':''}" data-a="wallsel" data-i="${i}">حيطة ${i+1}</button>`;
  return h+'</div>';
}
function tabRoom() {
  const p=P(), n=p.room.pts.length; let h='';
  h+=`<h3>شكل الأوضة</h3>
  <div class="grid2">${inp('عرض الأوضة (مم)','rw','3250')}${inp('طول الأوضة (مم)','rd','3500')}</div>
  <div class="grid2" style="margin-top:8px">${inp('قطعة L/U: عرض','rnw','1200')}${inp('قطعة L/U: عمق','rnd','1200')}</div>
  <div class="grid3" style="margin-top:8px">
    <button class="btn pri" data-a="mkrect">مستطيل</button><button class="btn" data-a="mkL">شكل L</button><button class="btn" data-a="mkU">شكل U</button></div>
  <button class="btn block" style="margin-top:8px" data-a="builder">✏️ ارسم حيطة بحيطة</button>`;
  h+=`<h3>الحيطان (${n}) — القياس جوّه الأوضة</h3>`;
  for(let i=0;i<n;i++){
    const w=wall(p,i), k=cornerAngle(p,i);
    h+=`<div class="card ${UI.wall===i?'sel':''}"><div class="cardh"><span>حيطة ${i+1}</span><span class="muted">ركنة البداية ${k}°</span></div>
      <div class="row">${inp('الطول (مم)','wl:'+i,R1(w.L))}
      <button class="btn sm" data-a="chamfer" data-i="${i}">قصّ الركنة ١٣٥°</button>
      <button class="btn sm" data-a="wallsel" data-i="${i}">اختار</button></div></div>`;
  }
  h+=`<h3>أبواب وشبابيك — حيطة ${UI.wall+1}</h3>${wallChips()}`;
  const ops=p.openings.map((o,ix)=>({o,ix})).filter(x=>x.o.wall===UI.wall);
  const w=wall(p,UI.wall);
  ops.forEach(({o,ix})=>{
    h+=`<div class="card"><div class="cardh"><span>${o.type==='door'?'🚪 باب':'🪟 شباك'}</span><button class="btn sm red" data-a="delop" data-i="${ix}">حذف</button></div>
    <div class="grid2">${inp('بعد عن اليسار (مم)','op:'+ix+':pos',R1(o.pos))}${inp('العرض','op:'+ix+':w',o.w)}
    ${inp('الارتفاع','op:'+ix+':h',o.h)}${inp('من الأرض (عتبة)','op:'+ix+':sill',o.sill)}</div>
    ${o.type==='door'?`<div class="grid2" style="margin-top:8px"><label class="f">الفتح<select data-f="op:${ix}:swing"><option value="in" ${o.swing==='in'?'selected':''}>لجوّه</option><option value="out" ${o.swing==='out'?'selected':''}>لبرّه</option></select></label>
    <label class="f">المفصلات<select data-f="op:${ix}:hinge"><option value="L" ${o.hinge==='L'?'selected':''}>يسار</option><option value="R" ${o.hinge==='R'?'selected':''}>يمين</option></select></label></div>`:''}
    <div class="muted" style="margin-top:4px">"يسار" = زي ما بتبص للحيطة من جوّه الأوضة. بعد الحيطة: ${R1(w.L-o.pos-o.w)} مم من اليمين.</div></div>`;
  });
  h+=`<div class="grid2"><button class="btn" data-a="addop" data-t="door">＋ باب</button><button class="btn" data-a="addop" data-t="window">＋ شباك</button></div>`;
  return h;
}
function cornerAngle(p,i){
  const pts=p.room.pts,n=pts.length,v=pts[i],a=unit(sub(pts[(i-1+n)%n],v)),b=unit(sub(pts[(i+1)%n],v));
  let ang=Math.acos(Math.max(-1,Math.min(1,dot(a,b))))*180/Math.PI;
  if(!inside(pts,add(v,mul(add(a,b),20)))) ang=360-ang;
  return R1(ang);
}
function tabUnits() {
  const p=P(), bad=issues(p); let h=`<h3>الحيطة اللي هتحط عليها</h3>${wallChips()}`;
  const sel=p.units.find(u=>u.id===UI.sel);
  if (sel) h+=unitEditor(sel,bad);
  h+=`<h3>ضيف وحدة على حيطة ${UI.wall+1}</h3><div class="pal">`;
  TYPE_ORDER.forEach(t=>{ h+=`<button data-a="addunit" data-t="${t}" style="background:${TYPES[t].c}">${TYPES[t].n}</button>`; });
  h+=`</div><div class="muted" style="margin-top:6px">الركنة ١٣٥° بتتحط في ركنة بداية الحيطة المختارة (لازم تكون ٩٠°). عرضها = الوش المائل.</div>`;
  h+=`<h3>وحدات حيطة ${UI.wall+1}</h3>`;
  const list=wallUnits(p,UI.wall).sort((a,b)=>a.ext[0]-b.ext[0]);
  if(!list.length) h+='<div class="muted">لسه مفيش وحدات على الحيطة دي.</div>';
  list.forEach(({u,ext})=>{
    h+=`<div class="card ${u.id===UI.sel?'sel':''} ${bad[u.id]?'bad':''}" data-a="pick" data-id="${u.id}"><div class="cardh"><span>${esc(unitName(u))}</span><span class="muted">${R1(ext[0])} → ${R1(ext[1])}</span></div>
    <div class="muted">${u.w}×${u.h}×${u.d} · من الأرض ${u.el}${u.proud?' · بروز '+u.proud:''}</div>${bad[u.id]?'<div style="color:#b42318;font-size:12px">⚠ '+esc(bad[u.id][0])+'</div>':''}</div>`;
  });
  return h;
}
function unitEditor(u,bad){
  const c=isCorner(u), t=TYPES[u.type]; let h=`<div class="card sel"><div class="cardh"><span>${t.n}</span><button class="btn sm" data-a="desel">✕ خلصت</button></div>
  <label class="f">اسم/ملاحظة<input class="txt" data-f="u:label" value="${esc(u.label||'')}" placeholder="${t.n}"></label>
  <div class="grid2" style="margin-top:8px">${inp(c?'عرض الوش المائل':'العرض','u:w',u.w)}${inp('الارتفاع','u:h',u.h)}
  ${inp('العمق','u:d',u.d)}${inp('السوكل','u:pl',u.pl)}
  ${c?'':inp('بعد عن اليسار (مم)','u:pos',R1(u.pos))}${inp('من الأرض','u:el',u.el)}
  ${c?'':inp('بروز عن الحيطة','u:proud',u.proud||0)}</div>`;
  if (!c && BOX[u.type]) { const cf=unitCfg(u); h+=`<div class="grid3" style="margin-top:8px">${inp('دروف','u:doors',cf.doors)}${inp('رفوف','u:shelves',cf.shelves)}${inp('أدراج','u:drawers',cf.drawers)}</div>`; }
  if(c) h+=`<div class="muted" style="margin-top:4px">الضلع على كل حيطة = ${R1(u.d+u.w/SQ2)} مم.</div>`;
  if(!c){
    const w=wall(P(),u.wall);
    h+=`<div class="muted" style="margin-top:4px">بعد اليمين: ${R1(w.L-u.pos-u.w)} · الوش يبرز ${R1((u.proud||0)+u.d)} من الحيطة</div>
    <div class="row" style="margin-top:8px"><button class="btn" data-a="nudge" data-s="-1">◀</button>
    <label class="f" style="flex:1.2">الخطوة<select id="stepSel"><option>1</option><option selected>10</option><option>50</option><option>100</option></select></label>
    <button class="btn" data-a="nudge" data-s="1">▶</button></div>
    <div class="grid3"><button class="btn sm" data-a="toLeft">لليسار</button><button class="btn sm" data-a="center">وسّط</button><button class="btn sm" data-a="toRight">لليمين</button></div>
    <label class="f" style="margin-top:8px"><span><input type="checkbox" data-f="u:dummyTop" style="display:inline;width:auto;height:auto;margin:0 0 0 6px" ${u.dummyTop?'checked':''}> الدرج اللي فوق وهمي (بيتقفل ومبيتفتحش)</span></label>
    <div class="grid3" style="margin-top:8px"><button class="btn sm" data-a="dup">تكرار</button><button class="btn sm" data-a="above">وحدة فوقها</button><button class="btn sm red" data-a="delunit">حذف</button></div>
    <label class="f" style="margin-top:8px">انقلها لحيطة<select data-f="u:wall">${P().room.pts.map((_,i)=>`<option value="${i}" ${i===u.wall?'selected':''}>حيطة ${i+1}</option>`).join('')}</select></label>`;
  } else h+=`<div class="grid2" style="margin-top:8px"><button class="btn sm" data-a="dup">تكرار</button><button class="btn sm red" data-a="delunit">حذف</button></div>`;
  if(bad[u.id]) h+=bad[u.id].map(m=>`<div style="color:#b42318;font-size:13px;margin-top:6px">⚠ ${esc(m)}</div>`).join('');
  return h+'</div>';
}
const STD_LBL={board:'سُمك الألواح',back:'سُمك الضهر',doorGap:'فرق الدرفة',railW:'عرض الرباط العلوي',ceiling:'ارتفاع السقف',worktop:'سُمك الرخامة',gap:'الفاضي بين الرخامة والعلوي',baseH:'ارتفاع السفلي (بالسوكل)',plinth:'السوكل',baseD:'عمق السفلي',wallH:'ارتفاع العلوي',wallD:'عمق العلوي',tallD:'عمق الطويل',cornice:'الكورنيش فوق العلوي',doorW:'عرض الباب',doorH:'ارتفاع الباب',winW:'عرض الشباك',winSill:'الشباك من الأرض',winH:'ارتفاع الشباك'};
function tabStd(){
  const p=P(); let h=`<div class="muted">دي مقاساتك. الأرقام اللي الرسم بيبدأ بيها، وتقدر تغيّر أي حاجة.<br>السفلي ${p.std.baseH}+رخامة ${p.std.worktop} = ${p.std.baseH+p.std.worktop} · العلوي بيبدأ من ${wallBottom(p.std)} ويخلص عند ${wallBottom(p.std)+p.std.wallH}.</div><h3>معايير المشروع</h3><div class="grid2">`;
  Object.keys(STD_LBL).forEach(k=>{ h+=inp(STD_LBL[k],'s:'+k,p.std[k]); });
  h+=`</div><div class="grid2" style="margin-top:8px"><button class="btn pri" data-a="stdapply">طبّق على الوحدات الجديدة</button><button class="btn" data-a="stdsave">خليها الافتراضي للمشاريع الجاية</button></div>
  <h3>مقاسات كل وحدة وهي جديدة</h3>`;
  TYPE_ORDER.forEach(t=>{ const d=p.types[t]; h+=`<div class="card"><div class="cardh"><span>${TYPES[t].n}</span></div><div class="grid3">`+
    [['w','عرض'],['h','ارتفاع'],['d','عمق'],['pl','سوكل'],['el','من الأرض']].map(([f,l])=>inp(l,`t:${t}:${f}`,d[f])).join('')+`</div></div>`; });
  return h;
}
let previewURL=null, previewBlob=null, previewFor='';
function tabOut(){
  const p=P(); return `<div class="muted">الصورة دي هي اللي هتتبعت: المسقط + واجهة كل حيطة + جدول الوحدات، كلها بالمللي. ومعاها ملف البيانات.</div>
  <div class="grid2" style="margin-top:8px"><button class="btn pri" data-a="share">📤 ابعت</button><button class="btn" data-a="dlpng">⬇ صورة PNG</button>
  <button class="btn" data-a="dljson">⬇ بيانات JSON</button><button class="btn" data-a="dlsvg">⬇ SVG</button></div>
  <h3>قايمة التقطيع</h3>${cutHTML(p)}<div class="grid2" style="margin-top:8px"><button class="btn" data-a="dlcsv">⬇ التقطيع CSV</button></div>
  <h3>معاينة</h3><div id="pv" class="muted">بجهّز الصورة…</div>
  <h3>نسخة احتياطية</h3><div class="grid2"><button class="btn" data-a="backup">⬇ كل المشاريع</button><label class="btn" style="display:flex;align-items:center;justify-content:center">استيراد<input type="file" id="imp" accept=".json,application/json" hidden></label></div>
  <div class="muted" style="margin-top:6px">${p.units.length} وحدة · ${p.openings.length} فتحة · ${p.room.pts.length} حيطان · الشغل بيتحفظ لوحده على التليفون.</div>`;
}
function cutHTML(p){
  const c=cutList(p); if(!c.rows.length) return '<div class="muted">ضيف وحدات الأول.</div>';
  let h='<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px"><tr style="background:#eee7d6"><th>القطعة</th><th>الطول×العرض</th><th>سُمك</th><th>عدد</th></tr>';
  c.rows.forEach(r=>{ h+=`<tr style="border-bottom:1px solid #ddd"><td>${esc(r.part)}</td><td dir="ltr" style="text-align:center">${r.l} × ${r.w}</td><td dir="ltr" style="text-align:center">${r.t||'—'}</td><td style="text-align:center">${r.qty}</td></tr>`; });
  h+='</table></div><div class="muted" style="margin-top:6px">'+esc(c.assumptions)+(c.skipped.length?'<br>مش محسوب: '+esc(c.skipped.join('، ')):'')+'</div>';
  return h;
}
function cutCSV(p){ const c=cutList(p); return '\ufeffpart,length,width,thickness,qty,edge banding,units\n'+c.rows.map(r=>[r.part,r.l,r.w,r.t||'',r.qty,r.edges,r.units.join(' + ')].map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(',')).join('\n'); }
async function genPreview(){
  const p=P(), key=p.id+':'+p.updated; const box=$('#pv'); if(!box)return;
  if (previewFor!==key) { try { previewBlob=await makePNG(p); if(previewURL)URL.revokeObjectURL(previewURL); previewURL=URL.createObjectURL(previewBlob); previewFor=key; } catch(e){ box.textContent='مقدرتش أجهز الصورة: '+e.message; return; } }
  if ($('#pv')) $('#pv').innerHTML=`<img class="preview" src="${previewURL}">`;
}
function makePNG(p){
  return new Promise((res,rej)=>{
    const s=sheetSVG(p), img=new Image(), url=URL.createObjectURL(new Blob([s.svg],{type:'image/svg+xml'}));
    img.onload=()=>{ const c=document.createElement('canvas'); c.width=s.w; c.height=s.h; const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0); URL.revokeObjectURL(url); c.toBlob(b=>b?res(b):rej(new Error('canvas')),'image/png'); };
    img.onerror=()=>rej(new Error('svg render')); img.src=url;
  });
}
function fname(ext){ const b=(P().name||'').replace(/[^A-Za-z0-9\- ]+/g,'').trim().replace(/\s+/g,'-')||'kitchen'; return b+'-'+new Date().toISOString().slice(0,10)+'.'+ext; }
const NATIVE = !!(window.Capacitor && Capacitor.isNativePlatform && Capacitor.isNativePlatform());
function b64(blob){ return new Promise(r=>{ const f=new FileReader(); f.onload=()=>r(String(f.result).split(',')[1]); f.readAsDataURL(blob); }); }
async function nativeShare(items){
  try { const {Filesystem,Share}=Capacitor.Plugins, uris=[];
    for(const it of items){ const r=await Filesystem.writeFile({path:it.name,data:await b64(it.blob),directory:'CACHE'}); uris.push(r.uri); }
    await Share.share({title:P().name,files:uris,dialogTitle:'ابعت'});
  } catch(e){ if(!/cancel/i.test(String(e&&e.message||e))) toast('المشاركة فشلت: '+(e.message||e)); }
}
function dl(blob,name){ if(NATIVE){ nativeShare([{blob,name}]); return; } const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500); }

/* ===== panel events ===== */
panel.addEventListener('change',e=>{
  const t=e.target; if(t.id==='imp'){ importFile(t.files[0]); return; }
  const f=t.dataset.f; if(!f) return;
  const raw=t.type==='checkbox'?t.checked:t.value;
  const [a,b,c]=f.split(':');
  if (a==='wl') { const v=num(raw); if(!(v>50)){renderPanel();return;} mutate(p=>setWallLen(p,+b,v),{fit:true}); return; }
  if (a==='op') { const o=P().openings[+b]; if(!o)return; mutate(p=>{ const q=p.openings[+b]; q[c]=(c==='swing'||c==='hinge')?raw:(isNaN(num(raw))?q[c]:num(raw)); }); return; }
  if (a==='u') {
    const u=P().units.find(x=>x.id===UI.sel); if(!u)return;
    if (b==='label') mutate(p=>{p.units.find(x=>x.id===u.id).label=raw.trim();});
    else if (b==='dummyTop') mutate(p=>{p.units.find(x=>x.id===u.id).dummyTop=raw;});
    else if (b==='wall') mutate(p=>{const q=p.units.find(x=>x.id===u.id); q.wall=+raw; q.pos=0; UI.wall=+raw;});
    else { const v=num(raw); if(isNaN(v)){renderPanel();return;} mutate(p=>{const q=p.units.find(x=>x.id===u.id); q[b]=(b==='doors'||b==='shelves'||b==='drawers')?Math.max(0,Math.round(v)):v; if(b==='w'||b==='d'||b==='h'){ if(v<20) q[b]=20; } }); }
    return;
  }
  if (a==='s') { const v=num(raw); if(isNaN(v)){renderPanel();return;} mutate(p=>{p.std[b]=v;}, {fit:true}); return; }
  if (a==='t') { const v=num(raw); if(isNaN(v)){renderPanel();return;} mutate(p=>{p.types[b][c]=v;}); return; }
});
panel.addEventListener('keydown',e=>{ if(e.key==='Enter'&&e.target.tagName==='INPUT') e.target.blur(); });
panel.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]'); if(!b||e.target.tagName==='INPUT'||e.target.tagName==='SELECT')return;
  const a=b.dataset.a, p=P(), I=+b.dataset.i;
  const val=(id)=>num(panel.querySelector(`[data-f="${id}"]`).value);
  const u=p.units.find(x=>x.id===UI.sel);
  switch(a){
    case 'wallsel': UI.wall=I; if(UI.view!=='plan'){UI.view=I;fitView();} renderAll(); break;
    case 'mkrect': newRoom(rectPts(val('rw'),val('rd'))); break;
    case 'mkL': { const W=val('rw'),D=val('rd'),a_=val('rnw'),b_=val('rnd'); newRoom([{x:0,y:0},{x:W,y:0},{x:W,y:D-b_},{x:W-a_,y:D-b_},{x:W-a_,y:D},{x:0,y:D}]); break; }
    case 'mkU': { const W=val('rw'),D=val('rd'),a_=val('rnw'),b_=val('rnd'),x0=(W-a_)/2; newRoom([{x:0,y:0},{x:x0,y:0},{x:x0,y:b_},{x:x0+a_,y:b_},{x:x0+a_,y:0},{x:W,y:0},{x:W,y:D},{x:0,y:D}]); break; }
    case 'builder': openBuilder(); break;
    case 'chamfer': { const c=num(prompt('طول القطع على كل حيطة (مم)؟','600')); if(c>20) mutate(q=>chamfer(q,I,c),{fit:true}); break; }
    case 'addop': mutate(q=>{ const w=wall(q,UI.wall), t=b.dataset.t, s=q.std;
        const o=t==='door'?{type:'door',w:s.doorW,h:s.doorH,sill:0}:{type:'window',w:s.winW,h:s.winH,sill:s.winSill};
        q.openings.push({...o,wall:UI.wall,pos:R1(Math.max(0,(w.L-o.w)/2)),swing:'in',hinge:'L'}); }); break;
    case 'delop': mutate(q=>{q.openings.splice(I,1);}); break;
    case 'addunit': addUnit(b.dataset.t); break;
    case 'pick': UI.sel=b.dataset.id; renderAll(); break;
    case 'desel': UI.sel=null; renderAll(); break;
    case 'nudge': { if(!u)break; const st=+$('#stepSel').value*+b.dataset.s; mutate(q=>{const x=q.units.find(z=>z.id===u.id); x.pos=R1(x.pos+st);}); break; }
    case 'toLeft': mutate(q=>{q.units.find(z=>z.id===u.id).pos=0;}); break;
    case 'toRight': mutate(q=>{const x=q.units.find(z=>z.id===u.id); x.pos=R1(wall(q,x.wall).L-x.w);}); break;
    case 'center': mutate(q=>{const x=q.units.find(z=>z.id===u.id); x.pos=R1((wall(q,x.wall).L-x.w)/2);}); break;
    case 'dup': mutate(q=>{ const x={...q.units.find(z=>z.id===u.id),id:uid()}; if(!isCorner(x)){ const w=wall(q,x.wall); x.pos=Math.min(R1(x.pos+x.w), Math.max(0,w.L-x.w)); } q.units.push(x); UI.sel=x.id; }); break;
    case 'above': mutate(q=>{ const x=q.units.find(z=>z.id===u.id), s=q.std, top=x.el+x.h, lim=wallBottom(s)+s.wallH, d=q.types.wall;
        const n={id:uid(),type:'wall',kind:'wall',wall:x.wall,pos:x.pos,vertex:0,w:x.w,h:Math.max(100,lim-top),d:d.d,pl:0,el:top,proud:0,label:'',dummyTop:false}; q.units.push(n); UI.sel=n.id; }); break;
    case 'delunit': mutate(q=>{ q.units=q.units.filter(z=>z.id!==u.id); UI.sel=null; }); break;
    case 'stdapply': mutate(q=>{ q.types=defaultTypes(q.std); }); toast('اتطبّق على الوحدات الجديدة'); break;
    case 'stdsave': S.defaults={std:JSON.parse(JSON.stringify(p.std)),types:JSON.parse(JSON.stringify(p.types))}; save(); toast('اتحفظت كافتراضي'); break;
    case 'share': shareOut(); break;
    case 'dlpng': (async()=>{ dl(await makePNG(p), fname('png')); })(); break;
    case 'dljson': dl(new Blob([JSON.stringify(layoutData(p),null,1)],{type:'application/json'}), fname('json')); break;
    case 'dlcsv': dl(new Blob([cutCSV(p)],{type:'text/csv'}), fname('csv')); break;
    case 'dlsvg': dl(new Blob([sheetSVG(p).svg],{type:'image/svg+xml'}), fname('svg')); break;
    case 'backup': dl(new Blob([JSON.stringify({app:'kitchen-app',projects:S.projects})],{type:'application/json'}),'kitchen-backup.json'); break;
  }
});
function newRoom(pts){
  if(pts.some(q=>isNaN(q.x)||isNaN(q.y))||bboxBad(pts)){toast('القياسات مش مظبوطة');return;}
  const p=P(); if((p.units.length||p.openings.length) && !confirm('هتغيّر شكل الأوضة، والوحدات والأبواب هتتمسح. كمّل؟')) return;
  mutate(q=>{ q.room.pts=pts; q.units=[]; q.openings=[]; UI.sel=null; UI.wall=0; UI.view='plan'; },{fit:true});
}
function bboxBad(pts){ const b=bbox(pts); return (b.x1-b.x0)<300||(b.y1-b.y0)<300||Math.abs(area(pts))<1e5; }
function addUnit(type){
  const p=P(), def=p.types[type], t=TYPES[type];
  const u={id:uid(),type,kind:t.corner?'corner':'wall',wall:UI.wall,pos:0,vertex:UI.wall,w:def.w,h:def.h,d:def.d,pl:def.pl,el:def.el,proud:0,label:'',dummyTop:false};
  if (t.corner) { if(!cornerOK(p,UI.wall)){ toast('ركنة بداية حيطة '+(UI.wall+1)+' مش ٩٠° — اختار ركنة تانية'); return; } }
  else {
    const w=wall(p,UI.wall), upper=def.el>0&&type!=='tall';
    const same=wallUnits(p,UI.wall).filter(x=>(x.u.el>0&&x.u.type!=='tall')===upper);
    let pos=same.reduce((m,x)=>Math.max(m,x.ext[1]),0);
    if(pos+u.w>w.L) pos=Math.max(0,w.L-u.w);
    u.pos=R1(pos);
  }
  mutate(q=>{ q.units.push(u); UI.sel=u.id; });
}
async function shareOut(){
  const p=P(), png=await makePNG(p), js=new Blob([JSON.stringify(layoutData(p),null,1)],{type:'application/json'});
  if (NATIVE) { await nativeShare([{blob:png,name:fname('png')},{blob:js,name:fname('json')}]); return; }
  const files=[new File([png],fname('png'),{type:'image/png'}), new File([js],fname('json'),{type:'application/json'})];
  try { if (navigator.canShare && navigator.canShare({files})) { await navigator.share({files,title:p.name}); return; } } catch(e){ if(e.name==='AbortError')return; }
  dl(png,fname('png')); setTimeout(()=>dl(js,fname('json')),400); toast('نزّلت الصورة والبيانات — ابعتهم');
}
function importFile(f){
  if(!f)return; const r=new FileReader();
  r.onload=()=>{ try{ const j=JSON.parse(r.result); if(!j.projects)throw 0; Object.values(j.projects).forEach(q=>{ q.id=uid(); q.name=(q.name||'مطبخ')+' (مستورد)'; S.projects[q.id]=q; }); save(); toast('اتستورد'); openProjects(); }catch(e){ toast('الملف ده مش نسخة احتياطية'); } };
  r.readAsText(f);
}

/* ===== sheets: projects + wall builder ===== */
function sheet(html){ const s=$('#sheet'); s.hidden=false; s.innerHTML=`<div class="sheetbg"><div class="sheetbox">${html}</div></div>`;
  s.querySelector('.sheetbg').addEventListener('click',e=>{ if(e.target.classList.contains('sheetbg'))closeSheet(); }); return s; }
function closeSheet(){ const s=$('#sheet'); s.hidden=true; s.innerHTML=''; }
function openProjects(){
  const ids=Object.keys(S.projects).sort((a,b)=>S.projects[b].updated-S.projects[a].updated);
  let h='<h3>المشاريع</h3>';
  ids.forEach(id=>{ const q=S.projects[id]; h+=`<div class="card ${id===S.cur?'sel':''}"><div class="cardh"><span>${esc(q.name)}</span><span class="muted">${q.units.length} وحدة</span></div>
    <div class="grid3"><button class="btn sm pri" data-p="open" data-id="${id}">افتح</button><button class="btn sm" data-p="ren" data-id="${id}">اسم</button><button class="btn sm" data-p="dup" data-id="${id}">نسخة</button></div>
    ${ids.length>1?`<button class="btn sm red block" style="margin-top:6px" data-p="del" data-id="${id}">حذف</button>`:''}</div>`; });
  h+='<button class="btn pri block" data-p="new">＋ مطبخ جديد</button><button class="btn block" style="margin-top:8px" data-p="close">قفل</button>';
  const s=sheet(h);
  s.querySelector('.sheetbox').addEventListener('click',e=>{
    const b=e.target.closest('[data-p]'); if(!b)return; const id=b.dataset.id, a=b.dataset.p;
    if(a==='open'){ S.cur=id; UI.sel=null; UI.wall=0; UI.view='plan'; fixSel(); save(); closeSheet(); fitView(); renderAll(); }
    if(a==='ren'){ const nm=prompt('اسم المشروع (اسم العميل مثلًا)',S.projects[id].name); if(nm){S.projects[id].name=nm;save();renderAll();openProjects();} }
    if(a==='dup'){ const c=JSON.parse(JSON.stringify(S.projects[id])); c.id=uid(); c.name+=' (نسخة)'; c.updated=Date.now(); S.projects[c.id]=c; save(); openProjects(); }
    if(a==='del'){ if(confirm('تمسح المشروع ده؟')){ delete S.projects[id]; if(S.cur===id)S.cur=Object.keys(S.projects)[0]; save(); fixSel(); fitView(); renderAll(); openProjects(); } }
    if(a==='new'){ const nm=prompt('اسم المطبخ الجديد','مطبخ '+(Object.keys(S.projects).length+1)); if(nm){ const q=mk(nm); S.projects[q.id]=q; S.cur=q.id; UI.sel=null;UI.wall=0;UI.view='plan'; save(); closeSheet(); fitView(); renderAll(); } }
    if(a==='close') closeSheet();
  });
}
function openBuilder(){
  let rows=[{len:3250,turn:90},{len:3500,turn:90},{len:3250,turn:0}];
  const TURN=[[90,'لفّة يمين ٩٠°'],[-90,'لفّة يسار ٩٠°'],[45,'ركنة ١٣٥° يمين'],[-45,'ركنة ١٣٥° يسار'],[0,'كمّل مستقيم']];
  const draw=()=>{
    let h=`<h3>ارسم حيطة بحيطة</h3><div class="muted">ابدأ من الحيطة الأولى وروح مع عقارب الساعة. اكتب الطول وبعدها الركنة. آخر حيطة بتتقفل لوحدها لحد أول نقطة.</div>`;
    rows.forEach((r,i)=>{ h+=`<div class="card"><div class="cardh"><span>حيطة ${i+1}</span>${rows.length>2?`<button class="btn sm red" data-b="del" data-i="${i}">حذف</button>`:''}</div><div class="row">
      <label class="f">الطول (مم)<input inputmode="decimal" data-b="len" data-i="${i}" value="${r.len}"></label>
      <label class="f">بعدها<select data-b="turn" data-i="${i}">${TURN.map(([v,l])=>`<option value="${v}" ${v===r.turn?'selected':''}>${l}</option>`).join('')}</select></label></div></div>`; });
    h+=`<div class="muted" style="margin-bottom:8px">الحيطة ${rows.length+1}: بتتقفل لوحدها.</div><div class="grid2"><button class="btn" data-b="add">＋ حيطة</button><button class="btn pri" data-b="ok">اعمل الأوضة</button></div><button class="btn block" style="margin-top:8px" data-b="cancel">إلغاء</button>`;
    const s=sheet(h);
    s.querySelector('.sheetbox').addEventListener('change',e=>{ const t=e.target,i=+t.dataset.i; if(t.dataset.b==='len')rows[i].len=num(t.value); if(t.dataset.b==='turn')rows[i].turn=+t.value; });
    s.querySelector('.sheetbox').addEventListener('click',e=>{ const b=e.target.closest('button[data-b]'); if(!b)return; const a=b.dataset.b,i=+b.dataset.i;
      s.querySelectorAll('input[data-b=len]').forEach(t=>rows[+t.dataset.i].len=num(t.value));
      if(a==='add'){ rows[rows.length-1].turn=90; rows.push({len:1000,turn:0}); draw(); }
      if(a==='del'){ rows.splice(i,1); rows[rows.length-1].turn=0; draw(); }
      if(a==='cancel') closeSheet();
      if(a==='ok'){ if(rows.some(r=>!(r.len>50))){toast('كل حيطة لازم يكون ليها طول');return;} const pts=buildFromTurns(rows); closeSheet(); newRoom(pts); }
    });
  };
  draw();
}

/* ===== top ===== */
$('#btnProj').onclick=openProjects; $('#btnUndo').onclick=undo; $('#btnRedo').onclick=redo;
document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{UI.tab=b.dataset.tab;renderPanel();});
function renderAll(){
  $('#projName').textContent=P().name;
  $('#btnUndo').disabled=!hist().undo.length; $('#btnRedo').disabled=!hist().redo.length;
  renderChips(); renderStage(); renderPanel();
}
window.addEventListener('resize',()=>{ fitView(); renderStage(); });
load(); fixSel();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
if (!NATIVE && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
requestAnimationFrame(()=>{ fitView(); renderAll(); });
