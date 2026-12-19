import {test,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';

test('Palacio portable file and back to synthetic campaign without network',async({browser})=>{
  test.setTimeout(150000);
  const dir=mkdtempSync(resolve(tmpdir(),'palacio-'));
  const dest=resolve(dir,'CiviMadrid-Palacio-3D.html');
  const hash=execFileSync('python3',['../../apps/web/pack.py',dest],{encoding:'utf8'}).trim();
  console.log('Portable SHA256',hash);
  const size={width:1280,height:800};
  const context=await browser.newContext({offline:true,viewport:size,recordVideo:{dir:'test-results/palacio-video',size}});
  const page=await context.newPage();
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.goto(pathToFileURL(dest).href);
    await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:30000});
    const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
    await click('环绕');
    await page.waitForTimeout(5000);
    await click('环绕');
    await click('皇家剧院');
    await page.waitForTimeout(1100);
    await click('西班牙广场');await click('楼高');
    await page.waitForTimeout(1900);
    await click('楼高');await click('塞戈维亚桥');
    await page.waitForTimeout(1800);
    await click('全景');await click('路网');
    await page.waitForTimeout(1600);
    await page.locator('#game').click();
    await expect(page.locator('#build')).toBeVisible({timeout:20000});
    await page.locator('#build').click();
    await expect(page.locator('#cash')).toHaveText('900');
    await page.locator('#real').click();
    await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:30000});
    expect(errors).toEqual([]);
  }finally{await context.close();rmSync(dir,{recursive:true,force:true})}
});
