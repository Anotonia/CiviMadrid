import {test,expect} from '@playwright/test';

for(const [width,height] of [[1440,900],[390,844]]){
  test('Río construction, save, replay and shortage '+width,async({page})=>{
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewportSize({width,height});
    await page.goto('/rio.html');
    const click=(id:string)=>page.locator('#'+id).click();
    const button=(name:string)=>page.getByRole('button',{name,exact:true}).click();
    await expect(page.locator('.pin')).toHaveCount(9);
    await page.screenshot({path:'test-results/rio-'+width+'.png'});
    await click('right');await click('plus');await click('home');
    await click('p3');await click('build');
    await click('c1');await click('build');
    await click('c2');await click('build');
    await click('advance');await click('advance');
    await page.reload();
    await expect(page.locator('#homes')).toHaveText('60 / 40');
    await expect(page.locator('#cash')).toHaveText('700');
    await expect(page.locator('#water')).toHaveText('+15');
    await expect(page.locator('#power')).toHaveText('+51');
    await page.screenshot({path:'test-results/rio-built-'+width+'.png'});
    for(let i=2;i<12;i++)await click('advance');
    await expect(page.locator('dialog')).toContainText('河畔新城达标');
    await button('回放');await button('下一步');await button('退出回放');
    await expect(page.locator('#turn')).toHaveText('季度 12 / 12');
    await click('advance');await button('新一局');await button('确认重开');
    await click('c2');await click('build');
    for(let i=0;i<3;i++)await click('advance');
    await expect(page.locator('dialog')).toContainText('连续三季水电短缺');
    expect(errors).toEqual([]);
  });
}

test('Río 3D camera, keyboard construction, lighting and project register',async({page})=>{
  const errors:string[]=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/rio.html');
  await expect(page.locator('.pin:visible')).toHaveCount(9);
  await page.locator('#motion').click();
  await page.keyboard.press('2');
  await expect(page.locator('#site')).toContainText('2 号地');
  await page.locator('#focus').click();
  await page.locator('#c2').click();
  await page.screenshot({path:'test-results/rio-near.png'});
  await page.locator('#build').click();
  await page.locator('#home').click();
  await page.locator('#queue').click();
  await expect(page.locator('dialog')).toContainText('住宅街区');
  await page.keyboard.press('Escape');
  await page.locator('#night').click();
  await page.screenshot({path:'test-results/rio-night.png'});
  await page.locator('#advance').click();
  await expect(page.locator('#water')).toHaveText('-50');
  expect(errors).toEqual([]);
});
