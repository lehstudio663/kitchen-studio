import puppeteer from 'puppeteer-core';
import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
const dir='/tmp/x4'; mkdirSync(dir,{recursive:true});
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,protocolTimeout:900000,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage(); await p.setViewport({width:1400,height:1000});
const cdp=await p.target().createCDPSession();
await cdp.send('Page.setDownloadBehavior',{behavior:'allow',downloadPath:dir});
p.on('dialog',async d=>{await d.accept();});
await p.goto('http://localhost:8099/',{waitUntil:'domcontentloaded'}); await new Promise(r=>setTimeout(r,2000));
const n=await p.$('[data-testid="notice-ok"]'); if(n) await n.click();
await p.evaluate(()=>document.querySelector('[data-testid="projects-btn"]').click()); await new Promise(r=>setTimeout(r,400));
const i=await p.$('[data-testid="import-file"]'); await i.uploadFile('/tmp/fx-ov.kcad.json'); await new Promise(r=>setTimeout(r,3000));
await p.evaluate(()=>document.querySelector('[data-testid="tab-export"]').click()); await new Promise(r=>setTimeout(r,800));
await p.evaluate(()=>document.querySelector('[data-testid="export-pdf"]').click());
let got=null;
for(let k=0;k<600;k++){ await new Promise(r=>setTimeout(r,1000)); const f=readdirSync(dir).filter(x=>x.endsWith('.pdf'));
  if(f.length){ const s=statSync(dir+'/'+f[0]).size; if(s>1000){ await new Promise(r=>setTimeout(r,1500)); if(s===statSync(dir+'/'+f[0]).size){ got=[f[0],s,k+1]; break; } } } }
writeFileSync('/tmp/x4/result.json', JSON.stringify({got}));
await b.close();
