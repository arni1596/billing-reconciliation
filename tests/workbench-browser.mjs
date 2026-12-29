import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import bundledChromium from '@sparticuz/chromium';
import {fixture,reconcile,controlTieOut,newWorkflow} from '../web/workbench/model.mjs';
const b=await chromium.launch({executablePath:await bundledChromium.executablePath(),args:bundledChromium.args});
const url='http://127.0.0.1:8765/projects/billing-reconciliation/workbench/';
try{
 const staticPage=await b.newPage({javaScriptEnabled:false});
 await staticPage.goto(url);assert.equal(await staticPage.locator('#rows tr').count(),10);
 assert.match(await staticPage.locator('#detail').textContent(),/C-000004/);
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});p.on('requestfailed',r=>errors.push(r.url()));p.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status());});
 await p.goto(url);
 assert.equal(await p.locator('#rows tr').count(),10);assert.equal(await p.locator('#rows .selected button').textContent(),'C-000004');
 assert.equal(await p.locator('#detail').isVisible(),true);assert.equal(await p.locator('#proposal').isVisible(),true);assert.equal(await p.locator('#batch').isVisible(),false);
 const rec=reconcile(fixture()),tie=controlTieOut(rec.cases,new Map(rec.cases.map(c=>[c.id,newWorkflow(c)]))).all;
 const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n/100);
 assert.equal(await p.locator('#tie-expected strong').textContent(),money(rec.totals.contracted));
 assert.equal(await p.locator('#tie-posted strong').textContent(),money(rec.totals.posted));
 assert.equal(await p.locator('#tie-open strong').textContent(),'+'+money(tie.net));
 assert.equal(await p.locator('#chips [data-category=""] b').textContent(),'10');
 await p.locator('[data-scenario="duplicate"]').click();assert.match(await p.locator('#detail').textContent(),/Valid co-term/);assert.equal(await p.locator('#rows tr').count(),1);
 await p.locator('[data-scenario="credit"]').click();assert.match(await p.locator('#detail').textContent(),/C-000008/);
 await p.locator('[data-category="Order discrepancy"]').click();assert.equal(await p.locator('#rows tr').count(),1);
 await p.locator('[data-scenario="proration"]').click();assert.match(await p.locator('#detail .formula').textContent(),/Actual\/366/);
 const posted=await p.locator('#tie-posted strong').textContent();
 for(const note of ['Half correction','Remaining correction']){
   await p.locator('#amount').fill('-5.00');await p.locator('#note').fill(note);
   await p.locator('#proposal button').click();assert.match(await p.locator('#resolution').textContent(),/Pending Verification/);
   await p.locator('#approve').click();await p.locator('#apply').click();
   assert.match(await p.locator('#resolution').textContent(),/Pending Verification/);await p.locator('#verify').click();
   assert.match(await p.locator('#resolution').textContent(),note==='Half correction'?/Pending Verification/:/Verified Closed/);
 }
 assert.equal(await p.locator('#tie-posted strong').textContent(),posted);
 assert.equal(await p.locator('#tie-closed strong').textContent(),'$10.00');
 assert.equal(await p.locator('#tie-open strong').textContent(),'+'+money(tie.net-1000));
 await p.getByRole('button',{name:'Batch & controls'}).click();assert.equal(await p.locator('#queue').isVisible(),false);
 await p.locator('#policy').fill('0.00');await p.locator('#savePolicy').click();assert.match(await p.locator('#batchcontent').textContent(),/0 rounding candidates/);
 const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#export').click()]);
 assert.equal(download.suggestedFilename(),'billing-review-workpaper.xlsx');
 await p.locator('#mode').selectOption('enterprise');assert.match(await p.locator('#status').textContent(),/50,000/);
 await p.getByRole('button',{name:'Exception queue'}).click();await p.screenshot({path:'billing-workbench.png',fullPage:true});
 await p.setViewportSize({width:390,height:844});await p.screenshot({path:'billing-workbench-mobile.png',fullPage:true});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errors,[]);
}finally{await b.close();}
