import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const ready = (page: Page) => expect(page.locator('body')).toHaveClass(/ready/, { timeout: 90_000 });
const row = (page: Page, name: string) => page.locator('.reading').filter({ has: page.locator('dt', { hasText: new RegExp(`^${name}$`) }) });

test.beforeEach(async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  (page as Page & { errors?: string[] }).errors = errors;
});
test.afterEach(async ({ page }) => {
  expect((page as Page & { errors?: string[] }).errors).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('winds to a birthday, with the crank animated', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.locator('#day').fill('14');
  await page.locator('#month').selectOption('March');
  await page.locator('#year').fill('1987');
  await page.getByRole('button', { name: 'Turn the crank' }).click();
  await expect(page.locator('#date')).toHaveText('14 March 1987', { timeout: 60_000 });
  await expect(page.locator('#headline')).toHaveText('The machine puts the Sun in Pisces and a full Moon in Virgo.');
  await expect(page).toHaveURL(/#d=2446869$/);
});

test('refuses dates that never were', async ({ page }) => {
  await page.goto('/');
  const go = page.getByRole('button', { name: 'Turn the crank' });
  await go.click();
  await expect(page.locator('#error')).toHaveText('Fill in the day, the month and the year.');
  await page.locator('#day').fill('30');
  await page.locator('#month').selectOption('February');
  await page.locator('#year').fill('1987');
  await go.click();
  await expect(page.locator('#error')).toHaveText('February 1987 has no day 30.');
  await page.locator('#year').fill('1066');
  await go.click();
  await expect(page.locator('#error')).toContainText('from 1800 to 2199');
});

test.describe('without animation', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('pulls a wheel, watches the dial stop, and repairs it', async ({ page }) => {
    await page.goto('/#d=1987-03-14');
    await ready(page);
    await page.getByRole('button', { name: 'Wheel m3, 27 teeth' }).click();
    await page.getByRole('button', { name: 'Pull it out' }).click();
    await page.locator('#strip').focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press('PageUp');
    await expect(row(page, 'Eclipses')).toContainText('Stopped on 14 March 1987');
    await expect(row(page, '19 years')).not.toContainText('Stopped');
    await expect(page.locator('#next')).toBeDisabled();
    await expect(page.locator('#broken')).toContainText('Taken out: m3');

    await expect(page).toHaveURL(/d=2447229&w=om3\.244686900/);
    const said = await page.locator('#readings').innerText();
    await page.reload();
    await ready(page);
    expect(await page.locator('#readings').innerText()).toBe(said);

    await page.getByRole('button', { name: 'Repair and reset everything' }).click();
    await expect(row(page, 'Eclipses')).not.toContainText('Stopped');
    await expect(page.locator('#broken')).toBeHidden();
  });

  test('taps a wheel in the drawing itself', async ({ page }) => {
    await page.goto('/#d=1987-03-14');
    await ready(page);
    await page.getByRole('button', { name: 'Wheels', exact: true }).click();
    await page.waitForTimeout(800);
    const box = await page.locator('#machine').boundingBox();
    if (!box) throw new Error('no canvas');
    for (let i = 0; i < 40 && (await page.locator('#card').isHidden()); i++) {
      await page.mouse.click(box.x + box.width * (0.3 + 0.01 * i), box.y + box.height * 0.48);
    }
    await expect(page.locator('#card h3')).toContainText('Wheel');
  });

  test('finds the next eclipse sign, and the sky agrees', async ({ page }) => {
    await page.goto('/#d=2026-08-01');
    await page.locator('#next').click();
    await expect(page.locator('#eclipse')).toContainText('total eclipse of the Sun on 12 August 2026');
  });
});

test('runs and stops', async ({ page }) => {
  await page.goto('/#d=1987-03-14');
  await ready(page);
  await page.getByRole('button', { name: 'Let it run' }).click();
  await expect(page.locator('#date')).not.toHaveText('14 March 1987');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  const date = await page.locator('#date').innerText();
  await page.waitForTimeout(500);
  await expect(page.locator('#date')).toHaveText(date);
});

test('still reads the sky when the browser cannot draw', async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/#d=1987-03-14');
  await expect(page.locator('#loading')).toContainText('cannot draw');
  await expect(page.locator('#headline')).toContainText('full Moon in Virgo');
});
