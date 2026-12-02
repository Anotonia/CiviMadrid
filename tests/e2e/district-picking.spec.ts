import { expect, test, type Locator } from '@playwright/test';

async function coordinates(readout: Locator) {
  const text = await readout.innerText();
  const match = /(\d+\.\d+)° N, (\d+\.\d+)° W/.exec(text);
  expect(match, text).toBeTruthy();
  return { lat: Number(match![1]), lon: -Number(match![2]) };
}

for (const device of [
  { name: 'desktop', viewport: { width: 1440, height: 900 }, touch: false },
  { name: 'touch', viewport: { width: 390, height: 844 }, touch: true },
]) {
  test.describe(device.name, () => {
    test.use({ viewport: device.viewport, hasTouch: device.touch, isMobile: device.touch });

    test('picks two positions on the district mesh and locates the last one on the plan', async ({ page }) => {
      await page.goto('/');
      await page.getByRole('button', { name: 'Show birds-eye Madrid in 3D' }).click();
      const canvas = page.locator('.real-model-wrap canvas');
      await expect(canvas).toBeVisible();
      const box = (await canvas.boundingBox())!;
      async function pick(horizontalOffset: number) {
        const position = { x: box.width / 2 + horizontalOffset, y: box.height / 2 };
        if (device.touch) await canvas.tap({ position });
        else await canvas.click({ position });
      }

      // The pinned preview bounds are [-3.88904,40.31210,-3.51811,40.64325].
      // The bird's-eye preset aims at the middle of those bounds.
      // Allow for the lifted district surface, pointer rounding and display rounding.
      const readout = page.getByRole('status', { name: 'Picked map coordinates' });
      await expect(page.locator('.real-selection h3')).toHaveText('Centro');
      await pick(0);
      await expect(readout).toContainText('Fuencarral - El Pardo');
      await expect(readout).toContainText('DERIVED / WGS84');
      const center = await coordinates(readout);
      expect(Math.abs(center.lon - (-3.703575))).toBeLessThan(0.002);
      expect(Math.abs(center.lat - 40.477675)).toBeLessThan(0.002);

      const firstText = await readout.innerText();
      await pick(-box.height * 0.02);
      await expect(readout).not.toHaveText(firstText);
      await expect(page.locator('.real-selection h3')).toHaveText('Fuencarral - El Pardo');
      const west = await coordinates(readout);
      expect(west.lon).toBeLessThan(center.lon - 0.008);
      expect(Math.abs(west.lat - center.lat)).toBeLessThan(0.002);
      await expect(page.getByText('UNVERIFIED · LOCKED')).toBeVisible();
      const legend = (await page.locator('.real-model-truth').boundingBox())!;
      const controls = (await page.getByRole('group', { name: '3D camera presets' }).boundingBox())!;
      expect(legend.y + legend.height, '3D legend clears the camera buttons').toBeLessThanOrEqual(controls.y);
      await page.screenshot({ path: 'test-results/district-pick-' + device.name + '.png' });

      await page.getByRole('button', { name: '2D DISTRICTS' }).click();
      const plan = page.getByTestId('real-madrid-map');
      await expect(plan).toBeVisible();
      // Independent geographic reference: first vertices of the pinned Villaverde
      // and Barajas polylines. Use the actual SVG paths, without renderer internals.
      const reference = await plan.evaluate(svg => {
        const path = (name: string) =>
          svg.querySelector<SVGPathElement>('[aria-label="Select ' + name + ' official district"]')!;
        const a = path('Villaverde').getPointAtLength(0);
        const b = path('Barajas').getPointAtLength(0);
        const circle = svg.querySelector<SVGCircleElement>('.real-selected-marker circle')!;
        const point = new DOMPoint(circle.cx.baseVal.value, circle.cy.baseVal.value);
        return {
          inside: path('Fuencarral - El Pardo').isPointInFill(point),
          lon: -3.72099 + (point.x - a.x) / (b.x - a.x) * (-3.60191 + 3.72099),
          lat: 40.36479 + (point.y - a.y) / (b.y - a.y) * (40.50146 - 40.36479),
        };
      });
      expect(reference.inside).toBe(true);
      expect(Math.abs(west.lon - reference.lon)).toBeLessThan(0.00055);
      expect(Math.abs(west.lat - reference.lat)).toBeLessThan(0.00055);
      expect(await coordinates(readout)).toEqual(west);

      // Selecting a district without a geographic point must clear the old pick.
      const barajas = page.getByRole('button', { name: 'Select Barajas official district' });
      if (device.touch) await barajas.press('Enter');
      else await barajas.click();
      await expect(page.locator('.real-selection h3')).toHaveText('Barajas');
      await expect(readout).toHaveCount(0);
    });
  });
}
