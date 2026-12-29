import {mkdir,readFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import bundledChromium from '@sparticuz/chromium';

const dir=resolve(process.env.WORKBENCH_SCREENSHOT_DIR||'docs/images');
const url='http://127.0.0.1:8765/projects/billing-reconciliation/workbench/';
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({executablePath:await bundledChromium.executablePath(),args:bundledChromium.args});
try {
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2});
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  page.on('requestfailed',request=>errors.push(request.url()));
  page.on('response',response=>{if(response.status()>=400)errors.push(response.url()+' '+response.status());});
  await page.goto(url);
  await page.locator('#proposal').waitFor({state:'visible'});
  const metric=id=>page.locator('#'+id+' .metric-value').innerText();
  assert.equal(await page.locator('#mode option:checked').innerText(),'Validation (12 rows)');
  assert.equal(await page.locator('#rows .selected button').innerText(),'C-000004');
  assert.equal(await page.locator('#rows tr').count(),10);
  assert.equal(await metric('tie-expected'),'$28,077.86');
  assert.equal(await metric('tie-posted'),'$32,566.08');
  assert.equal(await metric('tie-open'),'+$6,255.05');
  assert.equal(await metric('tie-closed'),'$0.00');
  assert.equal(await page.locator('#batch').isVisible(),false);
  assert.doesNotMatch(await page.locator('body').innerText(),/Interactive resolution requires JavaScript|Batch reconciliation & controls|Review workload model/);
  assert.match(await page.locator('#resolution .history summary').innerText(),/Session event history \(0\)/);

  async function capture(name){
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.evaluate(()=>document.fonts.ready);
    const path=join(dir,name);
    await page.screenshot({path,fullPage:false,scale:'device',animations:'disabled',caret:'hide'});
    const png=await readFile(path);
    assert.equal(png.readUInt32BE(16),2880);assert.equal(png.readUInt32BE(20),1800);
    console.log(name+' — 2880 × 1800');
  }
  await capture('workbench-overview.png');

  await page.locator('#action').selectOption('Credit memo');
  await page.locator('#amount').fill('-5000.00');
  await page.locator('#reasonCode').selectOption('BILLING_CORRECTION');
  await page.locator('#note').fill('Repeated charge reference CH-C-000004.');
  await page.locator('#proposal button').click();
  assert.match(await page.locator('#resolution').innerText(),/Pending Verification/);
  assert.equal(await metric('tie-open'),'+$6,255.05');
  await page.locator('#approve').click();
  await page.locator('#apply').click();
  assert.match(await page.locator('#resolution').innerText(),/Pending Verification/);
  await page.locator('#verify').click();
  assert.match(await page.locator('#resolution').innerText(),/Verified Closed/);
  assert.equal(await page.locator('#rows .selected button').innerText(),'C-000004');
  assert.equal(await metric('tie-expected'),'$28,077.86');
  assert.equal(await metric('tie-posted'),'$32,566.08');
  assert.equal(await metric('tie-open'),'+$1,255.05');
  assert.equal(await metric('tie-closed'),'$5,000.00');
  assert.equal(await page.locator('#batch').isVisible(),false);
  await capture('workbench-verified-closed.png');
  assert.equal(await page.locator('#batch').count(),1);
  await page.getByRole('button',{name:'Batch & controls'}).click();
  assert.equal(await page.locator('#batch').isVisible(),true);
  assert.equal(await page.locator('#queue').isVisible(),false);
  for(const name of ['Evidence inspector','Resolution workflow','Exception queue']){
    await page.getByRole('button',{name}).click();
    assert.equal(await page.locator('#batch').isVisible(),false);
    assert.equal(await page.locator('#queue').isVisible(),true);
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
