/** Inkscape + Pillow rasterization, real region engine, native and thumbnail sizes. */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {buildRegions} from '../js/regions.js';
import {PAGES} from '../js/pages.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const out=root+'_checks/morbidi/';mkdirSync(out,{recursive:true});
const names=['ape','astronave','balena','barca','brontosauro','coniglio','dinosauro','farfalla','fiore','gatto','gelato','granchio','macchina','maialino','mucca','pesce','polpo','pulcino','razzo','tartaruga','torta','treno','trex','triceratopo'];
const probes={
 ape:[[470,350],[400,200],[550,220]],astronave:[[480,260],[480,340],[480,510]],
 balena:[[540,350],[580,550],[410,540]],barca:[[400,350],[550,350],[490,490]],
 brontosauro:[[460,470],[365,540],[540,430]],coniglio:[[470,290],[475,455],[380,540]],
 dinosauro:[[280,350],[430,390],[530,428]],farfalla:[[338,277],[607,277],[341,423]],
 fiore:[[480,225],[450,150],[400,460]],gatto:[[470,200],[480,450],[420,620]],
 gelato:[[470,240],[470,420],[470,520]],granchio:[[457,420],[270,280],[643,280]],
 macchina:[[400,340],[530,340],[480,450]],maialino:[[465,250],[471,355],[480,450]],
 mucca:[[470,240],[470,330],[470,460]],pesce:[[570,350],[250,350],[460,370]],
 polpo:[[410,270],[200,459],[703,462]],pulcino:[[470,250],[472,365],[280,415]],
 razzo:[[540,400],[560,170],[499,313]],tartaruga:[[440,350],[690,360],[310,510]],
 torta:[[450,350],[450,440],[450,520]],treno:[[443,325],[560,430],[675,430]],
 trex:[[440,200],[430,420],[660,490]],triceratopo:[[345,345],[524,395],[500,460]]
};
// Manual semantic probes catch an opened contour even if other regions survive.
let failures=0;const report=[];
if(PAGES.length!==24||new Set(PAGES.map(p=>p.id)).size!==24||PAGES.some(p=>!p.id.endsWith('-morbidi-v1')||!p.file.startsWith('art/morbidi-v1/')))throw Error('Catalogo/versione album incoerenti');
for(const name of names)for(const w of [1820,910]){
 const stem=out+name+'-'+w;
 execFileSync('inkscape',[root+'art/morbidi-v1/'+name+'.svg','--export-filename='+stem+'.png','--export-width='+w],{stdio:'ignore'});
 execFileSync('python',['-c','from PIL import Image; import sys; open(sys.argv[2],"wb").write(Image.open(sys.argv[1]).convert("RGBA").tobytes())',stem+'.png',stem+'.rgba'],{stdio:'ignore'});
 const data=readFileSync(stem+'.rgba'),h=w*5/7;
 const R=buildRegions({width:w,height:h,getContext:()=>({getImageData:()=>({data})})});
 const bg=R.labels[0],regions=R.regions.filter(r=>r.id!==bg),small=regions.filter(r=>r.area/(w*h)<.0015);
 const pointIds=probes[name].map(([x,y])=>R.labels[Math.round(y*w/980)*w+Math.round(x*w/980)]);
 const badProbe=pointIds.some(id=>id<0||id===bg)||new Set(pointIds).size!==pointIds.length;
 const result={name,width:w,probeIds:pointIds,regions:regions.length,small:small.map(r=>({id:r.id,pct:+(r.area/(w*h)*100).toFixed(3)}))};
 if(regions.length<4||small.length||badProbe){failures++;result.fail=true;}
 report.push(result);console.log(JSON.stringify(result));
 if(w===1820)writeFileSync(stem+'.labels',Buffer.from(R.labels.buffer));
}
writeFileSync(out+'validation.json',JSON.stringify({failures,report},null,2));
process.exitCode=failures?1:0;
