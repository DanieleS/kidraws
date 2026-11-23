/**
 * Morbidi amici v2: rasterizza ogni disegno in Chromium (1820 e 910 px), fa
 * girare il vero riconoscimento delle aree e boccia schegge (< 0,15% del
 * foglio) o disegni con meno di 4 aree. Uso: npm run verify:morbidi-v2
 */
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {PAGES} from '../js/pages.js';
import {MORBIDI_V2_PAGES} from '../js/morbidi-v2-pages.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const out=root+'_checks/morbidi-v2/';mkdirSync(out,{recursive:true});
if(new Set(PAGES.map(p=>p.id)).size!==PAGES.length||MORBIDI_V2_PAGES.some(e=>!PAGES.some(p=>p.id===e.id)))throw Error('Catalogo v2 incoerente');
const browser=await chromium.launch();const page=await browser.newPage();
// il motore vero delle aree, caricato nella pagina cosi' i pixel non escono dal browser
await page.addScriptTag({content:readFileSync(root+'js/regions.js','utf8').replace(/export /g,'')+';window.buildRegions=buildRegions;'});
let failures=0;const report=[];
for(const entry of MORBIDI_V2_PAGES)for(const w of [1820,910]){
 const h=w*5/7,svg=readFileSync(root+entry.file,'utf8');
 const result=await page.evaluate(async({svg,w,h,name})=>{
  const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await img.decode();
  const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(img,0,0,w,h);
  const R=window.buildRegions(c),bg=R.labels[0],regions=R.regions.filter(r=>r.id!==bg);
  const small=regions.filter(r=>r.area/(w*h)<.0015).map(r=>({pct:+(r.area/(w*h)*100).toFixed(3),
   at:[Math.round((r.minX+r.maxX)/2*980/w),Math.round((r.minY+r.maxY)/2*980/w)]}));
  return {name,width:w,regions:regions.length,small};
 },{svg,w,h,name:entry.id});
 if(result.regions<4||result.small.length){result.fail=true;failures++;}
 report.push(result);console.log(JSON.stringify(result));
}
await browser.close();
writeFileSync(out+'validation.json',JSON.stringify({failures,report},null,2)+'\n');
console.log(failures?`${failures} controlli falliti`:'tutto ok');process.exitCode=failures?1:0;
