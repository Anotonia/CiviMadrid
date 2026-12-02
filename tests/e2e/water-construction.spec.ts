import { expect, test, type Page } from '@playwright/test';

async function changedFraction(page: Page, before: Buffer, after: Buffer) {
  return page.evaluate(async ([a, b]) => {
    async function pixels(encoded: string) {
      const img = new Image();
      img.src = 'data:image/png;base64,' + encoded;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const context = canvas.getContext('2d')!;
      context.drawImage(img, 0, 0);
      return context.getImageData(0, 0, img.width, img.height).data;
    }
    const [left, right] = await Promise.all([pixels(a), pixels(b)]);
    let changed = 0;
    for (let i = 0; i < left.length; i += 4) {
      if (Math.max(Math.abs(left[i] - right[i]), Math.abs(left[i + 1] - right[i + 1]),
                   Math.abs(left[i + 2] - right[i + 2])) > 25) changed++;
    }
    return changed / (left.length / 4);
  }, [before.toString('base64'), after.toString('base64')]);
}

test('water construction changes the rendered tank before service and restores the dry tank on replay', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Play synthetic' }).click();
  await page.getByRole('button', { name: 'Select buildable site' }).click();
  await page.getByRole('button', { name: 'Build Water recovery' }).click();
  const card = page.getByTestId('world-build-card');
  const water = page.locator('.game-stat').filter({ hasText: 'WATER' }).locator('b');
  const advance = page.getByRole('button', { name: /ADVANCE QUARTER/ });
  const canvas = page.locator('.world canvas');
  const box = (await canvas.boundingBox())!;
  await canvas.hover({ position: { x: box.width * 0.72, y: box.height * 0.5 } });
  for (let i = 0; i < 28; i++) await page.mouse.wheel(0, -100);
  // The chosen starting site is at the center of the unpanned camera. At the
  // near zoom limit this crop covers its tank, above the animated ground halo.
  const clip = {
    x: Math.round(box.x + box.width / 2 - box.height * 0.022),
    y: Math.round(box.y + box.height * 0.410),
    width: Math.round(box.height * 0.044), height: Math.round(box.height * 0.045),
  };
  async function capture(stage: string) {
    await expect(card).toContainText(stage);
    const rect = (await card.boundingBox())!;
    expect(rect.y + rect.height, 'HUD clears the sampled 3D tank').toBeLessThan(clip.y);
    await page.screenshot({ path: 'test-results/water-' + stage.replaceAll(' ', '-').toLowerCase() + '.png' });
    return page.screenshot({ clip });
  }

  await expect(water).toHaveText('40 m³/day');
  const ground = await capture('Groundworks');
  await advance.click();
  await expect(water).toHaveText('40 m³/day');
  const dry = await capture('Tank installation');
  expect(await changedFraction(page, ground, dry), 'dry tank is visible inside the scaffold').toBeGreaterThan(0.10);
  await page.getByRole('button', { name: 'Export replay' }).click();

  await advance.click();
  await expect(water).toHaveText('105 m³/day');
  const wet = await capture('In service');
  expect(await changedFraction(page, dry, wet), 'water surface appears on completion').toBeGreaterThan(0.10);

  await page.getByRole('button', { name: 'Load replay' }).click();
  await expect(page.locator('.event-panel')).toContainText('Replay restored and verified');
  await expect(page.locator('.game-hud-title')).toContainText('QUARTER 1 OF 12');
  await expect(water).toHaveText('40 m³/day');
  await expect(card).toContainText('Tank installation');
  const restored = await page.screenshot({ clip });
  expect(await changedFraction(page, dry, restored), 'replay restores the same visible tank').toBeLessThan(0.04);
});
