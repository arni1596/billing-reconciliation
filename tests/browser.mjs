import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import bundledChromium from '@sparticuz/chromium';
const b=await chromium.launch({executablePath:await bundledChromium.executablePath(),args:bundledChromium.args});
try{
 for(const width of [1440,390]){
  const p=await b.newPage({viewport:{width,height:900}});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  await p.goto('http://127.0.0.1:8765/web/');
  await p.waitForFunction(()=>document.querySelector('#flagged').textContent==='4');
  await p.locator('#rows button').first().click();
  await p.getByRole('button',{name:'Reviewed',exact:true}).click();
  assert.match(await p.locator('#detail').textContent(),/Review: Reviewed/);
  await p.locator('#clean').click();assert.equal(await p.locator('#flagged').textContent(),'0');
  await p.locator('#drop').click();assert.match(await p.locator('#control').textContent(),/FAILED/);
  await p.locator('#large').click();assert.equal(await p.locator('#count').textContent(),'5,000');
  await p.locator('#broken').click();assert.equal(await p.locator('#flagged').textContent(),'4');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  if(width===1440)await p.screenshot({path:'billing-demo.png',fullPage:true});
  await p.close();
 }
}finally{await b.close();}
