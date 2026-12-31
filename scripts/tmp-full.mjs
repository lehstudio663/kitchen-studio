import puppeteer from 'puppeteer-core';
import { mkdirSync, existsSync, readdirSync } from 'node:fs';
mkdirSync('/downloads/shots4',{recursive:true}); mkdirSync('/downloads/dl0072',{recursive:true});
const b = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:true, args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const p = await b.newPage(); await p.setViewport({width:1100,height:1500,deviceScaleFactor:2});
p.on('dialog',(d)=>{void d.accept();});
const cdp = await p.createCDPSession();
await cdp.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:'/downloads/dl0072'});
const log=(...a)=>console.log(...a);
const t0=Date.now();
try{
  await p.goto('http://localhost:8099/',{waitUntil:'networkidle0',timeout:30000});
  const ok=await p.$('[data-testid="notice-ok"]'); if(ok) await ok.click();
  await p.locator('[data-testid="projects-btn"]').click();
  const fi=await p.waitForSelector('[data-testid="import-file"]',{timeout:20000});
  await fi.uploadFile('/workspace/ks-paper/test/fixtures/user-kitchen-4100x3600.kcad.json');
  await new Promise(r=>setTimeout(r,4000));
  await p.evaluate(()=>{const x=[...document.querySelectorAll('button')].find(y=>(y.textContent||'').trim()==='3D'); if(x) x.click();});
  await p.waitForSelector('[data-testid="viewmode-bar"]',{timeout:30000});
  await new Promise(r=>setTimeout(r,7000));
  await p.screenshot({path:'/downloads/shots4/1-eng-closed.png'}); log('1 closed',Date.now()-t0);
  await p.evaluate(()=>{document.querySelector('[data-testid="toggle-swing-all"]').click();});
  await new Promise(r=>setTimeout(r,5000));
  await p.screenshot({path:'/downloads/shots4/2-eng-open.png'}); log('2 open',Date.now()-t0);
  await p.evaluate(()=>{document.querySelector('[data-testid="viewmode-flat"]').click();});
  await new Promise(r=>setTimeout(r,6000));
  await p.screenshot({path:'/downloads/shots4/3-flat.png'}); log('3 flat',Date.now()-t0);
  await p.evaluate(()=>{document.querySelector('[data-testid="tab-export"]').click();});
  await new Promise(r=>setTimeout(r,2500));
  await p.evaluate(()=>{const e=document.querySelector('[data-testid="export-pdf"]'); if(e){e.scrollIntoView({block:'center'}); e.click();}});
  log('export clicked',Date.now()-t0);
  for(let i=0;i<70;i++){
    await new Promise(r=>setTimeout(r,1000));
    const f=readdirSync('/downloads/dl0072').filter(x=>x.endsWith('.pdf')&&!x.endsWith('.crdownload'));
    if(f.length){ await new Promise(r=>setTimeout(r,2500)); const g=readdirSync('/downloads/dl0072').filter(x=>x.endsWith('.pdf')); log('PDF',g.join(',')); break; }
    if(i%10===9) log('waiting',i+1);
  }
  log('done',Date.now()-t0);
}catch(e){log('FAILED',String(e?.message??e));} finally { await b.close(); }
