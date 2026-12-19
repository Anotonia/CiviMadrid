import {test,expect} from '@playwright/test';
for(const [width,height] of [[1440,900],[390,844]]){
  test('Palacio geodata rendering, picking and sources '+width,async({page})=>{
    test.setTimeout(150000);
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    await page.setViewportSize({width,height});
    await page.goto('/');
    await page.locator('#real').click();
    await expect(page.locator('#stats')).not.toBeEmpty({timeout:30000});
    console.log(await page.locator('#stats').innerText(),errors);
    await expect(page.locator('body')).toHaveAttribute('data-ready','true');
    await expect(page.locator('#stats')).toContainText('4,450');
    const capture=async (name:string)=>page.screenshot({path:'test-results/palacio-'+name+'-'+width+'.png'});
    await capture('home');
    const click=(name:string)=>page.getByRole('button',{name,exact:true}).click();
    await click('皇家剧院');
    await click('俯视');
    await page.mouse.click(width*(width>850?.4525:.5),height*(width>850?.525:.457));
    await capture('pick');
    console.log('Selected',await page.locator('#sub').innerText());
    await expect(page.locator('#sub')).toContainText('10030415');
    await click('西班牙广场');await click('楼高');await capture('height');
    await click('楼高');await click('塞戈维亚桥');await capture('bridge');
    await click('路网');await click('全景');await capture('roads');
    await click('数据来源');await expect(page.locator('dialog[open]:has(#sources)')).toContainText('16,501');
    await click('返回地图');
    await page.locator('#game').click();await expect(page.locator('#build')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
