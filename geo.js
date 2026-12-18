'use strict';
/* ===== model, geometry, drawing (all units mm) ===== */
const SQ2 = Math.SQRT2;
const FONT = '"Noto Sans Arabic","Segoe UI",Tahoma,Arial,sans-serif';
const TYPES = {
  base:    {n:'قاعدة',          c:'#e3d3ad', up:false, wt:true},
  wall:    {n:'علوي',           c:'#efe6d0', up:true},
  tall:    {n:'دولاب طويل',     c:'#cdb98d'},
  corner:  {n:'ركنة ١٣٥ سفلي',  c:'#d4c08f', wt:true, corner:true},
  wcorner: {n:'ركنة ١٣٥ علوي',  c:'#e5d9b8', up:true, corner:true},
  sink:    {n:'حوض',            c:'#b9d3e6', wt:true},
  drainer: {n:'صفاية',          c:'#cfe3ef', wt:true},
  hob:     {n:'بوتاجاز',        c:'#e9b9a6', wt:true},
  fridge:  {n:'تلاجة',          c:'#d5d9de'},
  washer:  {n:'غسالة',          c:'#dfe3ea'},
  heater:  {n:'سخان',           c:'#f0d9a8', up:true},
  trolley: {n:'ترولي سحب',      c:'#d6c3a0', wt:true},
  niche:   {n:'نيشة زجاج',      c:'#bfe6df', wt:true}
};
const TYPE_ORDER = ['base','wall','tall','corner','wcorner','sink','drainer','hob','fridge','washer','heater','trolley','niche'];

function defaultStd() {
  return {ceiling:2700, worktop:40, gap:500, baseH:900, plinth:80, baseD:600, wallH:800, wallD:380, tallD:600, cornice:60,
          board:18, back:8, doorGap:3, railW:100, doorW:900, doorH:2100, winW:1200, winSill:1500, winH:1000};
}
function wallBottom(s) { return s.baseH + s.worktop + s.gap; }
function defaultTypes(s) {
  const wb = wallBottom(s);
  const B = (w) => ({w, h:s.baseH, d:s.baseD, pl:s.plinth, el:0});
  return {
    base: B(600), sink: B(900), drainer: B(800), hob: B(900), trolley: B(300),
    niche: {w:400, h:s.baseH, d:s.baseD, pl:s.plinth, el:0},
    corner: B(900),
    wall: {w:600, h:s.wallH, d:s.wallD, pl:0, el:wb},
    wcorner: {w:600, h:s.wallH, d:s.wallD, pl:0, el:wb},
    tall: {w:600, h:2100, d:s.tallD, pl:s.plinth, el:0},
    fridge: {w:900, h:1800, d:650, pl:0, el:0},
    washer: {w:600, h:850, d:600, pl:0, el:0},
    heater: {w:450, h:600, d:450, pl:0, el:1500}
  };
}
function uid() { return Math.random().toString(36).slice(2, 9); }
function rectPts(W, D) { return [{x:0,y:0},{x:W,y:0},{x:W,y:D},{x:0,y:D}]; }
function newProject(name, pts) {
  const std = defaultStd();
  return {id:uid(), name:name||'مطبخ جديد', created:Date.now(), updated:Date.now(),
    std, types:defaultTypes(std), room:{pts:pts||rectPts(3250,3500)}, openings:[], units:[]};
}

/* ----- geometry ----- */
const sub = (a,b)=>({x:a.x-b.x,y:a.y-b.y}), add=(a,b)=>({x:a.x+b.x,y:a.y+b.y}), mul=(a,k)=>({x:a.x*k,y:a.y*k});
const dot=(a,b)=>a.x*b.x+a.y*b.y, len=(a)=>Math.hypot(a.x,a.y), unit=(a)=>{const l=len(a)||1;return {x:a.x/l,y:a.y/l};};
const R1 = (v)=>Math.round(v*10)/10;
function inside(pts, q) {
  let c=false;
  for (let i=0,j=pts.length-1;i<pts.length;j=i++) {
    const a=pts[i], b=pts[j];
    if ((a.y>q.y)!==(b.y>q.y) && q.x < (b.x-a.x)*(q.y-a.y)/(b.y-a.y)+a.x) c=!c;
  }
  return c;
}
function area(pts){let s=0;for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];s+=a.x*b.y-b.x*a.y;}return s/2;}
const _wc = new WeakMap();
function wall(p, i) {
  const pts=p.room.pts, n=pts.length; i=((i%n)+n)%n;
  const P=pts[i], Q=pts[(i+1)%n], v=sub(Q,P), L=len(v), d=unit(v);
  let nr={x:-d.y,y:d.x};
  const m=add(add(P,mul(v,.5)),mul(nr,15));
  if (!inside(pts,m)) nr=mul(nr,-1);
  const f=mul(nr,-1), e={x:-f.y,y:f.x};
  const O = dot(v,e)>0 ? P : Q;
  return {i, P, Q, L, d, n:nr, e, O, startsAtO: O===P};
}
function wpt(w, s, y) { return {x:w.O.x+w.e.x*s+w.n.x*y, y:w.O.y+w.e.y*s+w.n.y*y}; }
function sOf(w, X) { return dot(sub(X,w.O), w.e); }
function yOf(w, X) { return dot(sub(X,w.O), w.n); }

function cornerOK(p, k) {
  const pts=p.room.pts, n=pts.length, v=pts[k], a=pts[(k-1+n)%n], b=pts[(k+1)%n];
  const u1=unit(sub(b,v)), u2=unit(sub(a,v));
  return Math.abs(dot(u1,u2))<0.02 && inside(pts, add(v, mul(add(u1,u2),20)));
}
function cornerFrame(p, u) {
  const pts=p.room.pts, n=pts.length, k=((u.vertex%n)+n)%n, v=pts[k];
  const u1=unit(sub(pts[(k+1)%n],v)), u2=unit(sub(pts[(k-1+n)%n],v));
  const A=u.d + u.w/SQ2;
  return {v,u1,u2,A,k};
}
function cornerPoly(p, u) {
  const c=cornerFrame(p,u), d=u.d, A=c.A;
  const T=(x,y)=>add(c.v, add(mul(c.u1,x), mul(c.u2,y)));
  return [T(0,0),T(A,0),T(A,d),T(d,A),T(0,A)];
}
function isCorner(u){return u.kind==='corner';}
/* extent of a unit/opening along wall i: [a,b] in s, or null */
function extentOn(p, u, i) {
  const n=p.room.pts.length;
  if (isCorner(u)) {
    const c=cornerFrame(p,u);
    if (i!==c.k && i!==((c.k-1+n)%n)) return null;
    const w=wall(p,i), sv=sOf(w,c.v);
    return sv < w.L/2 ? [0,c.A] : [w.L-c.A, w.L];
  }
  if (u.wall!==i) return null;
  return [u.pos, u.pos+u.w];
}
function wallUnits(p,i){return p.units.map(u=>({u,ext:extentOn(p,u,i)})).filter(x=>x.ext);}
function wallOpenings(p,i){return p.openings.filter(o=>o.wall===i);}

/* ----- checks ----- */
function issues(p) {
  const out={}; const add_=(id,t)=>{(out[id]=out[id]||[]).push(t);};
  const n=p.room.pts.length;
  for (let i=0;i<n;i++) {
    const w=wall(p,i), list=wallUnits(p,i);
    for (const {u,ext} of list) {
      if (ext[0]<-0.5 || ext[1]>w.L+0.5) add_(u.id,'خارج طول الحيطة '+(i+1));
    }
    for (let a=0;a<list.length;a++) for (let b=a+1;b<list.length;b++) {
      const A=list[a],B=list[b];
      const so=Math.min(A.ext[1],B.ext[1])-Math.max(A.ext[0],B.ext[0]);
      const vo=Math.min(A.u.el+A.u.h,B.u.el+B.u.h)-Math.max(A.u.el,B.u.el);
      if (so>1 && vo>1) {
        // corner units meeting the neighbour run at the corner share plan space only on one wall: still flag
        add_(A.u.id,'بتخبط في '+(B.u.label||TYPES[B.u.type].n)+' (حيطة '+(i+1)+')');
        add_(B.u.id,'بتخبط في '+(A.u.label||TYPES[A.u.type].n)+' (حيطة '+(i+1)+')');
      }
    }
    for (const {u,ext} of list) for (const o of wallOpenings(p,i)) {
      const so=Math.min(ext[1],o.pos+o.w)-Math.max(ext[0],o.pos);
      const vo=Math.min(u.el+u.h,o.sill+o.h)-Math.max(u.el,o.sill);
      if (so>1 && vo>1) add_(u.id,'بتخبط في '+(o.type==='door'?'باب':'شباك')+' (حيطة '+(i+1)+')');
    }
  }
  return out;
}

/* ----- room edits ----- */
function setWallLen(p, i, nl) {
  const pts=p.room.pts, n=pts.length, w=wall(p,i), delta=nl-w.L;
  if (!(nl>50)) return;
  const iq=(i+1)%n, ir=(i+2)%n;
  pts[iq]=add(pts[iq], mul(w.d,delta));
  const w2={d:unit(sub(pts[ir], pts[iq]))};
  if (Math.abs(dot(w2.d,w.d))<1e-6) pts[ir]=add(pts[ir], mul(w.d,delta));
}
function chamfer(p, k, c) {
  const pts=p.room.pts, n=pts.length, v=pts[k];
  const a=unit(sub(pts[(k-1+n)%n],v)), b=unit(sub(pts[(k+1)%n],v));
  pts.splice(k,1, add(v,mul(a,c)), add(v,mul(b,c)));
  p.openings.forEach(o=>{ if (o.wall>=k) o.wall++; });
  p.units=p.units.filter(u=>!(isCorner(u)&&u.vertex===k));
  p.units.forEach(u=>{ if(isCorner(u)){ if(u.vertex>k)u.vertex++; } else if(u.wall>=k)u.wall++; });
}
function buildFromTurns(rows) {
  let th=0, q={x:0,y:0}; const pts=[{x:0,y:0}];
  rows.forEach((r,idx)=>{
    q={x:q.x+r.len*Math.cos(th), y:q.y+r.len*Math.sin(th)};
    pts.push({x:Math.round(q.x*10)/10, y:Math.round(q.y*10)/10});
    th += (r.turn||0)*Math.PI/180;
  });
  return pts;
}

/* ----- drawing helpers (strings). k = mm per screen px ----- */
const NS='vector-effect="non-scaling-stroke"';
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
function txt(x,y,s,px,k,opt){
  opt=opt||{};
  const numeric=/^[\d.\u00D7\/\-\u2191 ]+$/.test(String(s));
  const dir=numeric?'ltr':'rtl';
  let an=opt.a||'middle';
  if (dir==='rtl') an = an==='start'?'end':an==='end'?'start':an;
  return `<text x="${R1(x)}" y="${R1(y)}" font-size="${R1(px*k)}" font-family='${FONT}' text-anchor="${an}" fill="${opt.f||'#1f2933'}" ${opt.rot?`transform="rotate(${opt.rot} ${R1(x)} ${R1(y)})"`:''} ${opt.b?'font-weight="700"':''} direction="${dir}" style="pointer-events:none">${esc(s)}</text>`;
}
function line(a,b,col,sw,extra){return `<line x1="${R1(a.x)}" y1="${R1(a.y)}" x2="${R1(b.x)}" y2="${R1(b.y)}" stroke="${col}" stroke-width="${sw}" ${NS} ${extra||''}/>`;}
/* dimension line between A and B, shifted by off (mm) along unit normal nn */
function dimLine(A,B,nn,off,label,k,col){
  col=col||'#0b5cad';
  const a=add(A,mul(nn,off)), b=add(B,mul(nn,off)), t=unit(sub(b,a));
  let o=line(a,b,col,1)+line(A,add(a,mul(nn,off>0?6*k:-6*k)),col,.7);
  o+=line(B,add(b,mul(nn,off>0?6*k:-6*k)),col,.7);
  for (const q of [a,b]) o+=line(add(q,mul({x:-t.y-t.x,y:t.x-t.y},4*k)),add(q,mul({x:t.y+t.x,y:-t.x+t.y},4*k)),col,1.6);
  let ang=Math.atan2(t.y,t.x)*180/Math.PI; if(ang>90||ang<=-90)ang+=180;
  const m=mul(add(a,b),.5), up=mul(nn,off>0?-5*k:5*k);
  // place label on the far side from the object
  const lab=add(m, mul(nn, (off>0?1:-1)*6*k));
  return o+txt(lab.x,lab.y,label,12,k,{rot:ang,f:col,b:1});
}
function bbox(pts){
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  pts.forEach(q=>{x0=Math.min(x0,q.x);y0=Math.min(y0,q.y);x1=Math.max(x1,q.x);y1=Math.max(y1,q.y);});
  return {x0,y0,x1,y1};
}
function unitName(u){return u.label||TYPES[u.type].n;}

/* ----- plan ----- */
function planBox(p){const b=bbox(p.room.pts), m=1500;return {x:b.x0-m,y:b.y0-m,w:b.x1-b.x0+2*m,h:b.y1-b.y0+2*m};}
function planSVG(p, k, selId, bad, opt) {
  opt=opt||{};
  const pts=p.room.pts, n=pts.length;
  const poly=pts.map(q=>R1(q.x)+','+R1(q.y)).join(' ');
  let o=`<rect x="-100000" y="-100000" width="200000" height="200000" fill="#fff" data-bg="1"/>`;
  if (opt.grid) { const bb=bbox(pts); let g='';
    for(let x=Math.floor((bb.x0-1500)/500)*500;x<=bb.x1+1500;x+=500) g+=`M${x} ${bb.y0-1500}V${bb.y1+1500}`;
    for(let y=Math.floor((bb.y0-1500)/500)*500;y<=bb.y1+1500;y+=500) g+=`M${bb.x0-1500} ${y}H${bb.x1+1500}`;
    o+=`<path d="${g}" stroke="#d9dde3" stroke-width="1" fill="none" ${NS}/>`; }
  o+=`<polygon points="${poly}" fill="#fff" stroke="#3a3f47" stroke-width="${R1(240)}" stroke-linejoin="miter"/>`;
  o+=`<polygon points="${poly}" fill="#fbfaf6" stroke="none"/>`;
  // openings
  for (const op of p.openings) {
    const w=wall(p,op.wall), a=wpt(w,op.pos,0), b=wpt(w,op.pos+op.w,0);
    const mid=(s)=>add(add(a,mul(sub(b,a),0)),mul(w.n,s));
    const c1=add(a,mul(w.n,-60)), c2=add(b,mul(w.n,-60));
    o+=`<line x1="${R1(c1.x)}" y1="${R1(c1.y)}" x2="${R1(c2.x)}" y2="${R1(c2.y)}" stroke="#fbfaf6" stroke-width="130"/>`;
    if (op.type==='window') {
      for (const off of [-20,-60,-100]) o+=line(add(a,mul(w.n,off)),add(b,mul(w.n,off)),'#0b5cad',1);
    } else {
      const sg=op.swing==='out'?-1:1, hingeA=op.hinge!=='R';
      const H=hingeA?a:b, X=hingeA?b:a, T=add(H,mul(w.n,sg*op.w));
      o+=line(H,T,'#3a3f47',1.6);
      const cr=(X.x-H.x)*(T.y-H.y)-(X.y-H.y)*(T.x-H.x);
      o+=`<path d="M${R1(X.x)} ${R1(X.y)} A${op.w} ${op.w} 0 0 ${cr>0?1:0} ${R1(T.x)} ${R1(T.y)}" fill="none" stroke="#7b8794" stroke-width="1" stroke-dasharray="4 3" ${NS}/>`;
    }
  }
  // units: lower first
  const sorted=[...p.units].sort((a,b)=>(a.el>0)-(b.el>0));
  for (const u of sorted) {
    let P, cx, cy;
    if (isCorner(u)) P=cornerPoly(p,u);
    else { const w=wall(p,u.wall); P=[wpt(w,u.pos,u.proud),wpt(w,u.pos+u.w,u.proud),wpt(w,u.pos+u.w,u.proud+u.d),wpt(w,u.pos,u.proud+u.d)]; }
    const up=u.el>0, t=TYPES[u.type], isSel=u.id===selId, isBad=bad&&bad[u.id];
    const pp=P.map(q=>R1(q.x)+','+R1(q.y)).join(' ');
    o+=`<polygon data-u="${u.id}" points="${pp}" fill="${t.c}" fill-opacity="${up?.45:.95}" stroke="${isBad?'#d92d20':isSel?'#c8780a':'#3a3f47'}" stroke-width="${isSel||isBad?3:1.2}" ${up?'stroke-dasharray="7 4"':''} ${NS}/>`;
    cx=P.reduce((s,q)=>s+q.x,0)/P.length; cy=P.reduce((s,q)=>s+q.y,0)/P.length;
    const fs=11, minDim=Math.min(u.d,u.w);
    if (u.w/k>=58 && u.d/k>=26) {
      o+=txt(cx,cy-1*k,unitName(u),fs,k,{b:1});
      o+=txt(cx,cy+(fs+2)*k,(isCorner(u)?u.w+'/'+u.d:u.w+'×'+u.d),fs-1,k,{f:'#4b5563'});
    } else if (u.w/k>=26 && u.d/k>=14) o+=txt(cx,cy+4*k,String(u.w),10,k,{f:'#4b5563'});
    if (!isCorner(u)&&u.proud>0) {
      const w=wall(p,u.wall);
      o+=line(wpt(w,u.pos+u.w/2,0),wpt(w,u.pos+u.w/2,u.proud),'#c8780a',2);
    }
  }
  // wall dims + numbers
  for (let i=0;i<n;i++) {
    const w=wall(p,i), nn=mul(w.n,-1);
    const off=Math.max(420,45*k);
    o+=dimLine(w.P,w.Q,nn,off,String(R1(w.L)),k);
    const bp=add(wpt(w,w.L/2,0),mul(nn,off+28*k));
    o+=`<circle cx="${R1(bp.x)}" cy="${R1(bp.y)}" r="${R1(10*k)}" fill="#1f2933"/>`+txt(bp.x,bp.y+4*k,String(i+1),12,k,{f:'#fff',b:1});
  }
  // 135 room corners: angle tag
  return o;
}

/* ----- elevation ----- */
function elevBox(p,i){const w=wall(p,i),H=p.std.ceiling;return {x:-900,y:-H-450,w:w.L+1500,h:H+450+900};}
function elevSVG(p, i, k, selId, bad) {
  const w=wall(p,i), L=w.L, H=p.std.ceiling, s=p.std, wb=wallBottom(s);
  const Y=(z)=>-z;
  let o=`<rect x="-100000" y="-100000" width="200000" height="200000" fill="#fff" data-bg="1"/>`;
  o+=`<rect x="0" y="${-H}" width="${R1(L)}" height="${H}" fill="#fbfaf6" stroke="#3a3f47" stroke-width="2" ${NS}/>`;
  o+=line({x:-300,y:0},{x:L+300,y:0},'#3a3f47',2.5);
  // cornice line
  const cl=wb+s.wallH+s.cornice;
  o+=line({x:0,y:-cl},{x:L,y:-cl},'#c8780a',1,'stroke-dasharray="8 5"')+txt(L+30,-cl+4*k,'كورنيش '+cl,11,k,{a:'start',f:'#c8780a'});
  for (const op of wallOpenings(p,i)) {
    o+=`<rect x="${R1(op.pos)}" y="${R1(-(op.sill+op.h))}" width="${R1(op.w)}" height="${R1(op.h)}" fill="${op.type==='window'?'#dbeafe':'#f1e4cf'}" stroke="#0b5cad" stroke-width="1.5" ${NS}/>`;
    o+=txt(op.pos+op.w/2,-(op.sill+op.h/2),(op.type==='door'?'باب ':'شباك ')+op.w+'×'+op.h,11,k);
    if (op.sill>0) o+=txt(op.pos+op.w/2,-op.sill+14*k,'↑'+op.sill,10,k,{f:'#0b5cad'});
  }
  const items=wallUnits(p,i).sort((a,b)=>(a.u.el>0)-(b.u.el>0));
  for (const {u,ext} of items) {
    const t=TYPES[u.type], a=ext[0], wd=ext[1]-ext[0], isSel=u.id===selId, isBad=bad&&bad[u.id], up=u.el>0;
    o+=`<g data-u="${u.id}">`;
    const bodyZ=u.el+u.pl, bodyH=u.h-u.pl;
    o+=`<rect x="${R1(a)}" y="${R1(Y(u.el+u.h))}" width="${R1(wd)}" height="${R1(bodyH)}" fill="${t.c}" stroke="${isBad?'#d92d20':isSel?'#c8780a':'#3a3f47'}" stroke-width="${isSel||isBad?3:1.4}" ${NS}/>`;
    if (u.pl>0) o+=`<rect x="${R1(a)}" y="${R1(Y(u.el+u.pl))}" width="${R1(wd)}" height="${R1(u.pl)}" fill="#3a3f47" fill-opacity=".85" stroke="#1f2933" stroke-width="1" ${NS}/>`;
    if (t.wt) o+=`<rect x="${R1(a)}" y="${R1(Y(u.el+u.h+s.worktop))}" width="${R1(wd)}" height="${R1(s.worktop)}" fill="#6b7280" stroke="#1f2933" stroke-width="1" ${NS}/>`;
    // door hint line
    if (u.type==='niche') o+=`<rect x="${R1(a+wd*.12)}" y="${R1(Y(u.el+u.h-u.pl)+bodyH*.08)}" width="${R1(wd*.76)}" height="${R1(bodyH*.84)}" fill="#e6fbf7" stroke="#2a8a7c" stroke-width="1" ${NS}/>`;
    if (u.type==='hob'){ for(const f of [.3,.7]) o+=`<circle cx="${R1(a+wd*f)}" cy="${R1(Y(u.el+u.h+s.worktop)-18)}" r="${R1(Math.min(60,wd*.08))}" fill="#222"/>`; }
    if (u.type==='sink') o+=`<rect x="${R1(a+wd*.2)}" y="${R1(Y(u.el+u.h+s.worktop))}" width="${R1(wd*.6)}" height="${R1(s.worktop*.6)}" fill="#cfd6dc" stroke="#1f2933" stroke-width=".8" ${NS}/>`;
    if (u.dummyTop) o+=`<rect x="${R1(a+10)}" y="${R1(Y(u.el+u.h)+10)}" width="${R1(wd-20)}" height="120" fill="none" stroke="#b42318" stroke-dasharray="6 3" stroke-width="1.2" ${NS}/>`+txt(a+wd/2,Y(u.el+u.h)+70+4*k,'درج وهمي',10,k,{f:'#b42318'});
    const cy=Y(u.el+u.pl+bodyH/2);
    if (wd/k>24) { o+=txt(a+wd/2,cy-(u.dummyTop?-40:0)-2*k,unitName(u),12,k,{b:1}); o+=txt(a+wd/2,cy+14*k-(u.dummyTop?-40:0),u.w+'×'+u.h,10,k,{f:'#4b5563'}); }
    o+=`</g>`;
  }
  // dims: bottom unit widths
  const low=items.filter(x=>x.u.el===0).map(x=>x.ext).sort((a,b)=>a[0]-b[0]);
  const yy=260;
  low.forEach(e=>{ o+=hdim(e[0],e[1],yy,String(R1(e[1]-e[0])),k); });
  const up=items.filter(x=>x.u.el>0).map(x=>x.ext).sort((a,b)=>a[0]-b[0]);
  up.forEach(e=>{ o+=hdim(e[0],e[1],-(H)-170,String(R1(e[1]-e[0])),k); });
  o+=hdim(0,L,yy+330,String(R1(L)),k,'#1f2933');
  // gaps
  let cur=0; low.forEach(e=>{ if(e[0]-cur>1) o+=hdim(cur,e[0],yy+150,String(R1(e[0]-cur)),k,'#b42318'); cur=Math.max(cur,e[1]); });
  if (low.length && L-cur>1) o+=hdim(cur,L,yy+150,String(R1(L-cur)),k,'#b42318');
  // vertical levels at left
  const lv=[0,s.baseH+s.worktop,wb,wb+s.wallH,H];
  for (let j=0;j<lv.length-1;j++) o+=vdim(lv[j],lv[j+1],-330,String(R1(lv[j+1]-lv[j])),k);
  return o;
}
function hdim(x1,x2,y,label,k,col){
  col=col||'#0b5cad';
  let o=line({x:x1,y},{x:x2,y},col,1)+line({x:x1,y:y-6*k},{x:x1,y:y+6*k},col,.8)+line({x:x2,y:y-6*k},{x:x2,y:y+6*k},col,.8);
  for(const x of [x1,x2]) o+=line({x:x-4*k,y:y+4*k},{x:x+4*k,y:y-4*k},col,1.6);
  return o+txt((x1+x2)/2,y-5*k,label,12,k,{f:col,b:1});
}
function vdim(z1,z2,x,label,k,col){
  col=col||'#0b5cad';
  const y1=-z1,y2=-z2;
  let o=line({x,y:y1},{x,y:y2},col,1);
  for(const y of [y1,y2]){o+=line({x:x-6*k,y},{x:x+6*k,y},col,.8)+line({x:x-4*k,y:y+4*k},{x:x+4*k,y:y-4*k},col,1.6);}
  return o+txt(x-6*k,(y1+y2)/2,label,12,k,{rot:-90,f:col,b:1});
}

/* ----- export sheet ----- */
function sheetSVG(p) {
  const W=1700, M=40, IW=W-2*M; let y=0, parts='';
  const issuesMap=issues(p);
  const sec=(title,box,render)=>{
    const h=Math.min(1250, Math.round(IW*box.h/box.w));
    const iw = (IW*box.h/box.w>1250)? Math.round(1250*box.w/box.h) : IW;
    const k=box.w/iw*1.7;
    parts+=`<text x="${W-M}" y="${y+34}" font-size="30" font-weight="700" font-family='${FONT}' text-anchor="start" direction="rtl" fill="#1f2933">${esc(title)}</text>`;
    parts+=`<svg x="${M+(IW-iw)/2}" y="${y+48}" width="${iw}" height="${h}" viewBox="${R1(box.x)} ${R1(box.y)} ${R1(box.w)} ${R1(box.h)}" style="background:#fff"><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="#fff"/>${render(k)}</svg>`;
    parts+=`<rect x="${M+(IW-iw)/2}" y="${y+48}" width="${iw}" height="${h}" fill="none" stroke="#9ca3af" stroke-width="1.5"/>`;
    y+=h+48+36;
  };
  y=20;
  parts+=`<text x="${W-M}" y="${y+40}" font-size="44" font-weight="700" font-family='${FONT}' text-anchor="start" direction="rtl">${esc(p.name)}</text>`;
  parts+=`<text x="${M}" y="${y+40}" font-size="24" font-family='${FONT}' fill="#4b5563" text-anchor="start" direction="ltr">mm · ${new Date().toISOString().slice(0,10)}</text>`;
  y+=70;
  sec('المسقط (من فوق)', planBox(p), (k)=>planSVG(p,k,null,null));
  const n=p.room.pts.length;
  for (let i=0;i<n;i++) if (wallUnits(p,i).length||wallOpenings(p,i).length) sec('واجهة حيطة '+(i+1)+' — طولها '+R1(wall(p,i).L), elevBox(p,i), (k)=>elevSVG(p,i,k,null,null));
  // schedule
  parts+=`<text x="${W-M}" y="${y+34}" font-size="30" font-weight="700" font-family='${FONT}' text-anchor="start" direction="rtl">جدول الوحدات</text>`; y+=54;
  parts+=`<text x="${W-M}" y="${y+24}" font-size="21" fill="#4b5563" font-family='${FONT}' text-anchor="start" direction="rtl">الحيطة · الوحدة · العرض × الارتفاع × العمق · السوكل · البعد عن الركنة · الارتفاع من الأرض · البروز</text>`; y+=38;
  const rows=[...p.units].sort((a,b)=>(a.wall??a.vertex)-(b.wall??b.vertex)||a.el-b.el||(a.pos||0)-(b.pos||0));
  rows.forEach((u,ix)=>{
    const where=isCorner(u)?('ركنة '+(u.vertex+1)):('حيطة '+(u.wall+1));
    const line_=`${where} · ${unitName(u)} · ${u.w}×${u.h}×${u.d} · سوكل ${u.pl} · ${isCorner(u)?'—':'بعد '+R1(u.pos)} · ارتفاع ${u.el} · بروز ${u.proud||0}`;
    parts+=`<text x="${W-M}" y="${y+22}" font-size="22" font-family='${FONT}' text-anchor="start" direction="rtl" fill="${issuesMap[u.id]?'#b42318':'#1f2933'}">${esc((ix+1)+'. '+line_)}</text>`; y+=34;
  });
  p.openings.forEach((o)=>{
    parts+=`<text x="${W-M}" y="${y+22}" font-size="22" font-family='${FONT}' text-anchor="start" direction="rtl" fill="#0b5cad">${esc((o.type==='door'?'باب':'شباك')+' · حيطة '+(o.wall+1)+' · بعد '+R1(o.pos)+' · عرض '+o.w+' · ارتفاع '+o.h+' · من الأرض '+o.sill)}</text>`; y+=34;
  });
  y+=20;
  parts+=`<text x="${W-M}" y="${y+34}" font-size="30" font-weight="700" font-family='${FONT}' text-anchor="start" direction="rtl">قايمة التقطيع (هيكل ${p.std.board} مم)</text>`; y+=54;
  const cl=cutList(p);
  cl.rows.forEach(r=>{ parts+=`<text x="${W-M}" y="${y+22}" font-size="22" font-family='${FONT}' text-anchor="start" direction="rtl">${esc(r.part+' · '+r.l+' × '+r.w+(r.t?' × '+r.t:'')+' · عدد '+r.qty+' · '+r.edges)}</text>`; y+=32; });
  parts+=`<text x="${W-M}" y="${y+22}" font-size="19" fill="#6b7280" font-family='${FONT}' text-anchor="start" direction="rtl">${esc(cl.assumptions)}</text>`; y+=44;
  y+=20;
  return {svg:`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${y}" viewBox="0 0 ${W} ${y}"><rect width="${W}" height="${y}" fill="#fff"/>${parts}</svg>`, w:W, h:y};
}

function layoutData(p) {
  const n=p.room.pts.length;
  return {
    format:'kitchen-layout', version:1, units:'mm', exported:new Date().toISOString(),
    name:p.name, standards:p.std,
    room:{ vertices:p.room.pts.map(q=>({x:R1(q.x),y:R1(q.y)})),
      walls:Array.from({length:n},(_,i)=>{const w=wall(p,i);return {wall:i+1,length:R1(w.L),from:{x:R1(w.P.x),y:R1(w.P.y)},to:{x:R1(w.Q.x),y:R1(w.Q.y)},viewedFromInsideStartsAt:{x:R1(w.O.x),y:R1(w.O.y)}};}) },
    openings:p.openings.map(o=>({type:o.type,wall:o.wall+1,fromLeftOfWall:o.pos,width:o.w,height:o.h,sill:o.sill,swing:o.swing,hinge:o.hinge})),
    units:p.units.map(u=>({id:u.id,type:u.type,name:unitName(u),corner135:isCorner(u),
      wall:isCorner(u)?null:u.wall+1, vertex:isCorner(u)?u.vertex+1:null,
      fromLeftOfWall:isCorner(u)?null:u.pos, width:u.w,height:u.h,depth:u.d,plinth:u.pl,heightFromFloor:u.el,standoffFromWall:u.proud||0,
      frontProjectionFromWall:(u.proud||0)+u.d, dummyTopDrawer:!!u.dummyTop,
      planPolygon:(isCorner(u)?cornerPoly(p,u):(()=>{const w=wall(p,u.wall);return [wpt(w,u.pos,u.proud),wpt(w,u.pos+u.w,u.proud),wpt(w,u.pos+u.w,u.proud+u.d),wpt(w,u.pos,u.proud+u.d)];})()).map(q=>({x:R1(q.x),y:R1(q.y)}))})),
    cutList:(()=>{const c=cutList(p);return {assumptions:c.assumptions,notComputed:c.skipped,parts:c.rows.map(r=>({part:r.part,length:r.l,width:r.w,thickness:r.t,qty:r.qty,edgeBanding:r.edges,units:r.units}))};})(),
    note:'Wall "fromLeftOfWall" is measured as seen standing inside the room facing that wall. Plan y axis points down.'
  };
}

/* ----- cut list: standard carcass under stated assumptions (not aluminium frame doors) ----- */
const BOX = {base:1,wall:1,tall:1,sink:1,drainer:1,hob:1,trolley:1,niche:1,washer:0,fridge:0,heater:0,corner:0,wcorner:0};
function autoCfg(u) {
  const t=u.type, w=u.w;
  const doors = (t==='trolley'||t==='niche')?0 : (w<=600?1:2);
  const shelves = t==='tall' ? Math.max(0,Math.round(u.h/400)-1) : (t==='trolley'||t==='niche')?0 : (u.h-u.pl>500?1:0);
  return {doors, shelves, drawers:0};
}
function unitCfg(u){ const a=autoCfg(u); return {doors:u.doors??a.doors, shelves:u.shelves??a.shelves, drawers:u.drawers??a.drawers}; }
function cutList(p) {
  const s=p.std, t=s.board, b=s.back, gap=s.doorGap, rows=new Map(), skipped=[];
  const put=(part,L,W,th,q,edges,who)=>{
    L=Math.round(L*10)/10; W=Math.round(W*10)/10; const key=[part,L,W,th].join('|');
    const r=rows.get(key)||{part,l:L,w:W,t:th,qty:0,edges,units:[]}; r.qty+=q; if(!r.units.includes(who)) r.units.push(who); rows.set(key,r);
  };
  const order=[...p.units].sort((a,b)=>(a.wall??a.vertex)-(b.wall??b.vertex)||(a.pos||0)-(b.pos||0));
  order.forEach((u,ix)=>{
    const who=(ix+1)+'. '+unitName(u);
    if (!BOX[u.type]) { skipped.push(who+' ('+TYPES[u.type].n+')'); return; }
    const c=unitCfg(u), H=u.h-u.pl, upper=TYPES[u.type].up, tall=u.type==='tall';
    put('جنب', H, u.d, t, 2, 'حرف أمامي ×1', who);
    put('قاعدة', u.w-2*t, u.d-b, t, 1, 'حرف أمامي ×1', who);
    if (upper||tall) put('سقف', u.w-2*t, u.d-b, t, 1, 'حرف أمامي ×1', who);
    else put('رباط علوي', u.w-2*t, s.railW, t, 2, 'حرف ×1', who);
    put('ضهر', u.w-4, H-4, b, 1, '—', who);
    if (c.shelves>0) put('رف', u.w-2*t-2, u.d-b-20, t, c.shelves, 'حرف أمامي ×1', who);
    if (c.doors>0) put('درفة', H-2*gap, (u.w-gap*(c.doors+1))/c.doors, null, c.doors, 'حسب الصنف', who);
    if (c.drawers>0) put('وش درج', (H-gap*(c.drawers+1))/c.drawers, u.w-2*gap, null, c.drawers, 'حسب الصنف', who);
  });
  return {rows:[...rows.values()].sort((a,b)=>a.part.localeCompare(b.part,'ar')||b.l-a.l), skipped,
    assumptions:'ألواح '+t+' مم، ضهر '+b+' مم، فرق الدرفة '+gap+' مم، رباط علوي '+s.railW+' مم. السوكل لوحده مش داخل الحساب. الدرف والأدراج أطوالها بس (الألومنيوم والزجاج حسب الصنف). الركنات والأجهزة مش محسوبة.'};
}
