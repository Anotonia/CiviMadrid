import {test,expect} from '@playwright/test';

for(const [width,height] of [[1440,900],[390,844]]){
  test('Río construction, save, replay and shortage '+width,async({page})=>{
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewportSize({width,height});
    test.setTimeout(120000);await page.goto('/');
    const click=(id:string)=>page.locator('#'+id).click();
    const button=(name:string)=>page.getByRole('button',{name,exact:true}).click();
    await expect(page.locator('.pin')).toHaveCount(9);
    await page.screenshot({path:'test-results/rio-'+width+'.png'});
    await click('motion');await click('right');await click('plus');await click('home');
    await click('p3');await click('build');
    await click('c1');await click('build');
    await click('c2');await click('build');
    await click('advance');await click('advance');
    await page.reload();await click('motion');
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

test('Río optional two-bank objective, camera tour and classic link',async({page})=>{
  test.setTimeout(120000);
  await page.goto('/');
  const click=(id:string)=>page.locator('#'+id).click();
  await click('tour');
  await expect(page.locator('.panel')).toBeHidden();
  await page.screenshot({path:'test-results/rio-tour.png'});
  await page.keyboard.press('Escape');
  await expect(page.locator('.panel')).toBeVisible();
  await click('motion');
  await click('menu');
  await expect(page.locator('dialog a')).toHaveAttribute('href','./classic.html');
  await page.keyboard.press('Escape');
  // East and west each have water, solar and homes. An extra plant serves both.
  for(const [site,kind] of [[0,0],[1,0],[4,0],[2,1],[3,1],[5,2],[6,2]]){
    await click('p'+site);await click('c'+kind);await click('build');
  }
  await click('advance');await click('advance');
  await expect(page.locator('#homes')).toHaveText('120 / 40');
  for(let i=2;i<12;i++)await click('advance');
  await expect(page.locator('dialog')).toContainText('已获得勋章');
});

test('Río real-time camera and construction capture',async({browser,baseURL})=>{
  test.setTimeout(120000);
  const size={width:1152,height:720};
  const context=await browser.newContext({baseURL,viewport:size,recordVideo:{dir:'test-results/rio-video',size}});
  const page=await context.newPage();
  try{
    await page.goto('/');
    const click=(id:string)=>page.locator('#'+id).click();
    await expect(page.locator('#build')).toBeVisible();
    await click('tour');
    await page.waitForTimeout(3800);
    await click('tour');
    await click('p3');await click('focus');await click('c2');
    await page.waitForTimeout(1000);
    await click('build');await click('home');await click('p3');await click('focus');
    await page.waitForTimeout(1000);
    await click('advance');
    await page.waitForTimeout(1100);
    await click('home');await click('night');
    await page.waitForTimeout(1800);
    await expect(page.locator('#water')).toHaveText('-50');
  }finally{await context.close()}
});
