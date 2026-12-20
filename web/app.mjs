import {sample,reconcile,verifyManifest} from './engine.mjs';
const $=id=>document.getElementById(id);
let dataset,manifest,decisions=new Map();
const format=(value,currency)=>value===null?'Not comparable':new Intl.NumberFormat('en-US',{style:'currency',currency}).format(value/100);
function load(count,broken){dataset=sample(count,broken);manifest=dataset.posted.map(x=>x.id);decisions.clear();render();}
function render(){
 const report=reconcile(dataset),check=verifyManifest(manifest,dataset.posted);
 $('count').textContent=report.charges.toLocaleString();$('posted').textContent=report.invoices.toLocaleString();$('flagged').textContent=report.findings.length.toLocaleString();
 $('control').className=check.passed?'':'fail';
 $('control').textContent=check.passed?'Ingestion control passed: every expected invoice is present.':'Ingestion control FAILED — missing: '+check.missing.join(', ');
 $('totals').replaceChildren(...Object.entries(report.totals).map(([curr,t])=>{const p=document.createElement('p');p.textContent=curr+' · Expected '+format(t.expected,curr)+' · Posted '+format(t.posted,curr);return p;}));
 $('rows').replaceChildren();$('detail').textContent='Select a charge to review the evidence.';
 for(const f of report.findings){const tr=document.createElement('tr');const td=document.createElement('td');const btn=document.createElement('button');btn.textContent=f.charge;btn.onclick=()=>inspect(f);td.append(btn);tr.append(td);
 for(const v of [f.rule,f.currency,format(f.expected,f.currency),format(f.actual,f.currency)]){const cell=document.createElement('td');cell.textContent=v;tr.append(cell);} $('rows').append(tr);}
 if(!report.findings.length){const row=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=5;cell.textContent='No discrepancies';row.append(cell);$('rows').append(row);}
}
function inspect(f){
 const k=f.charge+'|'+f.rule;const box=$('detail');box.replaceChildren();
 const heading=document.createElement('h3');heading.textContent=f.rule;box.append(heading);
 for(const line of [f.charge,f.detail,'Expected '+format(f.expected,f.currency),'Posted '+format(f.actual,f.currency),'Review: '+(decisions.get(k)||'Pending')]){const p=document.createElement('p');p.textContent=line;box.append(p);}
 for(const choice of ['Needs investigation','Reviewed']){const button=document.createElement('button');button.textContent=choice;button.onclick=()=>{decisions.set(k,choice);inspect(f);};box.append(button);}
}
$('clean').onclick=()=>load(12,false);$('broken').onclick=()=>load(12,true);$('large').onclick=()=>load(5000,true);$('drop').onclick=()=>{if(dataset.posted.length)dataset.posted.pop();render();};load(12,true);
