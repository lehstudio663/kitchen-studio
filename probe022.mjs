import puppeteer from 'puppeteer-core';
const BASE='http://localhost:8234/';
const FIX='/workspace/ks-paper/test/fixtures/user-kitchen-4100x3600.kcad.json';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,protocolTimeout:300000,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
async function at(w,h,dpr,tag){
  const p=await b.newPage();
  await p.setViewport({width:w,height:h,deviceScaleFactor:dpr,isMobile:true,hasTouch:true});
  await p.goto(BASE,{waitUntil:'networkidle0',timeout:30000});
  await p.evaluate(()=>{const o=document.querySelector('[data-testid="notice-ok"]'); if(o) o.click();});
  await p.locator('[data-testid="projects-btn"]').click();
  const i=await p.waitForSelector('[data-testid="import-file"]',{timeout:30000});
  await i.uploadFile(FIX);
  await new Promise(r=>setTimeout(r,4000));
  // select a unit
  await p.evaluate(()=>{document.querySelector('[data-testid="tab-units"]').click();});
  await new Promise(r=>setTimeout(r,800));
  const picked=await p.evaluate(()=>{const c=[...document.querySelectorAll('.panel .card')].find(e=>e.textContent.trim().length>0); if(!c) return null; const t=c.textContent.trim().slice(0,26); c.click(); return t;});
  await new Promise(r=>setTimeout(r,900));
  await p.evaluate(()=>{document.querySelector('[data-testid="tab-room"]').click();});
  await new Promise(r=>setTimeout(r,2200));
  await p.screenshot({path:`/downloads/022-${tag}.png`});
  const R=s=>p.evaluate(sel=>{const e=document.querySelector(sel); if(!e) return null; const r=e.getBoundingClientRect(); const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),b:Math.round(r.bottom),self:!!hit&&(hit===e||e.contains(hit))};},s);
  const panel=await R('.panel'), tabs=await R('.tabs'), stage=await R('.stage'), info=await R('[data-testid="plan-info"]');
  const sum=await p.evaluate(()=>{const e=document.querySelector('[data-testid="unit-summary"]')||document.querySelector('.pi-summary'); if(!e) return null; const r=e.getBoundingClientRect(); return {txt:e.textContent.trim().slice(0,60),x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),b:Math.round(r.bottom),inView:r.top>=0&&r.bottom<=innerHeight};});
  let over=0; if(panel&&tabs){const ww=Math.min(panel.x+panel.w,tabs.x+tabs.w)-Math.max(panel.x,tabs.x); const hh=Math.min(panel.b,tabs.b)-Math.max(panel.y,tabs.y); over=(ww>0&&hh>0)?Math.round(ww*hh):0;}
  const stageShare=stage?Math.round((stage.h/(h-stage.y-(tabs?tabs.h:0)))*1000)/10:null;
  const tabsList=await p.evaluate(()=>[...document.querySelectorAll('.tabs button')].map(bb=>{const r=bb.getBoundingClientRect(); return {id:bb.getAttribute('data-testid'),x:r.x+r.width/2,y:r.y+r.height/2};}));
  let ok=0; for(const t of tabsList){const other=tabsList.find(x=>x.id!==t.id); await p.evaluate(id=>{const el=document.querySelector(`[data-testid="${id}"]`); if(el) el.click();},other.id); await new Promise(r=>setTimeout(r,220)); try{await p.touchscreen.tap(t.x,t.y);}catch{} await new Promise(r=>setTimeout(r,380)); const a=await p.evaluate(()=>[...document.querySelectorAll('.tabs button')].find(x=>x.classList.contains('on'))?.getAttribute('data-testid')); if(a===t.id) ok++;}
  await p.close();
  return {size:`${w}x${h} CSS @DPR${dpr}`, picked, panel, tabs, stage, info, summary:sum, drawerOverTabs:over, stageShare, stageWidthShare: stage?Math.round(stage.w/w*1000)/10:null, tabsTapped:`${ok}/${tabsList.length}`};
}
const out=[await at(360,800,2,'360x800'),await at(800,360,2,'800x360'),await at(1280,800,1,'1280x800')];
console.log(JSON.stringify(out));
await b.close();
