import {readFileSync,writeFileSync} from 'node:fs';
import * as model from '../web/workbench/model.mjs';
import * as presentation from '../web/workbench/presentation.mjs';
const root=new URL('../web/workbench/',import.meta.url);
const read=f=>readFileSync(new URL(f,root),'utf8');
const strip=s=>s.replace(/^import .*;\s*$/gm,'').replace(/^export\s+/gm,'');
const ns=(file,names,imports='')=>'(()=>{'+imports+'\n'+strip(read(file))+'\nreturn {'+names.join(',')+'};})()';
const m=Object.keys(model), p=Object.keys(presentation);
const script='(()=>{"use strict";const model='+ns('model.mjs',m)+';const presentation='+ns('presentation.mjs',p,'const {'+m.join(',')+'}=model;')+';const xlsx='+ns('xlsx.mjs',['workbook'])+';{const {'+m.join(',')+'}=model;const {'+p.join(',')+'}=presentation;const {workbook}=xlsx;'+strip(read('workbench.mjs'))+'}})();';
const rows=model.fixture(),result=model.reconcile(rows),lookup=new Map(rows.map(r=>[r.id,r])),workflows=new Map(result.cases.map(c=>[c.id,model.newWorkflow(c)]));
const sorted=result.cases.slice().sort(presentation.SORT),c=sorted[0],r=lookup.get(c.id),w=workflows.get(c.id);
const tokens={STYLE:read('workbench.css'),SCRIPT:script,SUMMARY:presentation.tieMarkup(result,workflows),STATUS:rows.length+' source records · '+result.cases.length+' findings',CHIPS:presentation.chipsMarkup(result,workflows,''),ROWS:presentation.queueMarkup(sorted.slice(0,16),lookup,workflows,c.id,500),PAGE:'Page 1 of '+Math.ceil(sorted.length/16)+' · '+sorted.length+' cases',DETAIL:presentation.evidenceMarkup(c,r,w),RESOLUTION:presentation.resolutionMarkup(c,r,w,500)};
const html=read('index.template.html').replace(/__(\w+)__/g,(token,key)=>{if(!(key in tokens))throw Error('Unknown token '+token);return tokens[key];});
if(process.argv.includes('--check')){if(read('index.html')!==html)throw Error('Generated HTML is stale: run node scripts/build_workbench.mjs');}
else writeFileSync(new URL('index.html',root),html);
