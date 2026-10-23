/** Validate the raster-to-SVG trace against the real app's region engine. */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {buildRegions} from '../js/regions.js';
import {PAGES} from '../js/pages.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const out=root+'_checks/morbidi-extra/';mkdirSync(out,{recursive:true});
const manifest=JSON.parse(readFileSync(root+'art-sources/morbidi-extra-v1/manifest.json'));
if(PAGES.length!==44||new Set(PAGES.map(p=>p.id)).size!==44||manifest.some(e=>!PAGES.some(p=>p.file===e.file)))throw Error('Extra catalog mismatch');
let failures=0;const report=[];
for(const entry of manifest){
 execFileSync('python',[root+'tools/raster/source_probes.py',root+entry.source,out+entry.id+'-probes.json',String(entry.min_area_fraction),String(entry.closing)],{stdio:'ignore'});
 const source=JSON.parse(readFileSync(out+entry.id+'-probes.json'));
 for(const w of [1820,910]){
  const stem=out+entry.id+'-'+w;
  execFileSync('inkscape',[root+entry.file,'--export-filename='+stem+'.png','--export-width='+w],{stdio:'ignore'});
  execFileSync('python',['-c','from PIL import Image;import sys;open(sys.argv[2],"wb").write(Image.open(sys.argv[1]).convert("RGBA").tobytes())',stem+'.png',stem+'.rgba'],{stdio:'ignore'});
  const data=readFileSync(stem+'.rgba'),h=w*5/7;
  const R=buildRegions({width:w,height:h,getContext:()=>({getImageData:()=>({data})})});
  const bg=R.labels[0],regions=R.regions.filter(r=>r.id!==bg),small=regions.filter(r=>r.area/(w*h)<.0015);
  const scale=Math.min(1560/entry.width,1118/entry.height),tx=(1820-entry.width*scale)/2,ty=(1300-entry.height*scale)/2;
  const points=source.probes.map(([x,y])=>[Math.round((tx+x*scale)*w/1820),Math.round((ty+y*scale)*w/1820)]);
  const ids=points.map(([x,y])=>R.labels[y*w+x]);
  const lost=ids.some(id=>id<0||id===bg)||new Set(ids).size!==ids.length;
  const result={name:entry.id,width:w,sourceRegions:source.probes.length,regions:regions.length,small:small.length,probeIds:ids};
  if(lost||regions.length<(entry.id==='chiocciola'?3:4)||small.length||regions.length!==source.probes.length){result.fail=true;failures++;}
  report.push(result);console.log(JSON.stringify(result));
  if(w===1820)writeFileSync(stem+'.labels',Buffer.from(R.labels.buffer));
 }
}
writeFileSync(out+'validation.json',JSON.stringify({failures,report},null,2)+'\n');process.exitCode=failures?1:0;
