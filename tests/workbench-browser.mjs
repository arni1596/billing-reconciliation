import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import bundledChromium from '@sparticuz/chromium';
const b=await chromium.launch({executablePath:await bundledChromium.executablePath(),args:bundledChromium.args});
try{
 const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.goto('http://127.0.0.1:8765/web/workbench/');
 await p.locator('#search').fill('Amendment proration');await p.locator('#rows button').first().click();
 await p.getByRole('button',{name:'Inspect evidence'}).click();
 assert.match(await p.locator('#detail .formula').textContent(),/ACT\/366/);
 await p.getByRole('button',{name:'Review resolution'}).click();await p.locator('#investigate').click();
 for(const note of ['Half correction','Remaining correction']){
   await p.locator('#amount').fill('-5.00');await p.locator('#note').fill(note);
   await p.locator('#proposal button').click();await p.locator('#approve').click();await p.locator('#apply').click();await p.locator('#verify').click();
   assert.match(await p.locator('#resolution').textContent(),note==='Half correction'?/Pending Verification/:/Verified Closed/);
 }
 await p.getByRole('button',{name:'Batch & controls'}).click();
 await p.locator('#policy').fill('0.00');await p.locator('#savePolicy').click();assert.match(await p.locator('#batchcontent').textContent(),/0 rounding candidates/);
 const [download]=await Promise.all([p.waitForEvent('download'),p.locator('#export').click()]);
 assert.equal(download.suggestedFilename(),'billing-review-workpaper.xlsx');
 await p.locator('#mode').selectOption('enterprise');assert.match(await p.locator('#status').textContent(),/50,000/);
 await p.getByRole('button',{name:'Exception queue'}).click();
 await p.screenshot({path:'billing-workbench.png',fullPage:true});
 await p.setViewportSize({width:390,height:844});await p.screenshot({path:'billing-workbench-mobile.png',fullPage:true});assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errors,[]);
}finally{await b.close();}
