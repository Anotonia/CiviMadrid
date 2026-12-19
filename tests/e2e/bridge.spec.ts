import {test,expect} from '@playwright/test';

for(const [width,height] of [[1440,900],[390,844]]){
  test('Segovia traffic and geometry '+width,async({page})=>{
    test.setTimeout(150000);
    const errors:string[]=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|WebGL: INVALID/.test(m.text()))errors.push(m.text())});
    await page.setViewportSize({width,height});
    await page.goto('/palacio.html');
    await expect(page.locator('body')).toHaveAttribute('data-ready','true',{timeout:30000});
    const click=(id:string)=>page.locator('#'+id).click();
    const shot=(name:string)=>page.screenshot({path:'test-results/segovia-'+name+'-'+width+'.png'});
    await page.getByRole('button',{name:'塞戈维亚桥'}).click();
    await expect(page.locator('#dispatch')).toBeVisible();
    await shot('deck');
    await click('pause');await click('arch');await shot('arch');
    await click('rules');await expect(page.locator('#guide')).toBeVisible();await click('guideClose');
    await click('home');
    for(let i=0;i<3;i++)await click('decide');
    await expect(page.locator('#demand')).toHaveText('调度未达标');
    await expect(page.locator('#forecast')).toContainText('1250');
    await click('again');await click('policy1');await click('decide');
    await click('policy2');await shot('bus');await click('decide');
    await expect(page.locator('#policy1')).toBeDisabled();
    await click('undo');await expect(page.locator('#policy2')).toBeEnabled();
    await click('decide');await click('decide');
    await expect(page.locator('#demand')).toHaveText('调度达标');
    await expect(page.locator('#forecast')).toContainText('250');
    await page.getByRole('button',{name:'王宫'}).click();
    await expect(page.locator('#dispatch')).toBeHidden();
    await page.getByRole('button',{name:'塞戈维亚桥'}).click();
    await expect(page.locator('#demand')).toHaveText('调度达标');
    expect(errors).toEqual([]);
  });
}
