import { expect, test } from '@playwright/test';

test('메뉴에서 자유 비행과 링 코스로 들어간다', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/gesture-drone-sim/');
  await expect(page.getByRole('heading', { name: '손끝으로 날리는 드론' })).toBeVisible();
  await expect(page.getByText('영상은 이 기기를 떠나지 않습니다')).toBeVisible();

  await page.getByRole('button', { name: '자유 비행' }).click();
  await expect(page.getByTestId('hud')).toBeVisible();
  await expect(page.locator('canvas').first()).toBeVisible();
  await expect(page.getByText('속도')).toBeVisible();
  await expect(page.getByText('고도')).toBeVisible();

  await page.keyboard.down('ArrowUp');
  await expect
    .poll(async () => Number(await page.getByTestId('altitude').innerText()), { timeout: 8_000 })
    .toBeGreaterThan(0.4);
  await page.keyboard.up('ArrowUp');

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: '메뉴로' }).click();
  await expect(page.getByRole('heading', { name: '손끝으로 날리는 드론' })).toBeVisible();

  await page.getByRole('button', { name: '링 코스' }).click();
  await expect(page.getByTestId('course-timer')).toBeVisible();
  await expect(page.getByText('1 / 8')).toBeVisible();

  expect(errors).toEqual([]);
});
