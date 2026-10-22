import { expect, test } from '@playwright/test';

import { onboard, placeOrder, tid } from './helpers';

test('onboarding → follow → buy $HOPE → profile → thesis → language', async ({ page }) => {
  const username = `e2e_${Date.now().toString(36)}`;
  await onboard(page, username);

  // Buy $25 of $HOPE (placeOrder retries simulated failures and expired quotes).
  await page.goto('/asset/HOPE');
  await expect(tid(page, 'asset-price')).toBeVisible();
  await tid(page, 'asset-buy').click();
  await tid(page, 'chip-25').click();
  await expect(tid(page, 'quote-breakdown')).toBeVisible();
  await placeOrder(page);
  await expect(page.getByText('order filled')).toBeVisible();
  await tid(page, 'order-done').click();

  // Trade appears on own profile.
  await page.goto('/profile');
  await expect(tid(page, 'profile-trades').getByText('HOPE')).toBeVisible();

  // Post a thesis and see it in the theses tab.
  await page.goto('/thesis/new?asset=fam');
  const entryText = await page.getByText(/entry \(current price\)/).textContent();
  const entry = Number((entryText ?? '').replace(/[^0-9.]/g, ''));
  await tid(page, 'thesis-target').fill((entry * 1.5).toFixed(6));
  await tid(page, 'thesis-invalidation').fill((entry * 0.8).toFixed(6));
  await tid(page, 'thesis-body').fill('fam season is loading. community keeps growing every week.');
  await tid(page, 'thesis-preview').click();
  await tid(page, 'thesis-publish').click();
  await expect(page.getByText('thesis', { exact: true }).first()).toBeVisible();
  await page.goto('/');
  await tid(page, 'segment-theses').click();
  await expect(page.getByText(`@${username}`).first()).toBeVisible();

  // Switch to Bahasa Indonesia.
  await page.goto('/settings/language');
  await tid(page, 'language-id').click();
  await page.goto('/');
  await expect(page.getByText('para legend lagi beli 🔥')).toBeVisible();
  await expect(tid(page, 'segment-following')).toHaveText('diikuti');
});

test('perps: open a 3× long with TP/SL, then close it', async ({ page }) => {
  await onboard(page, `perp_${Date.now().toString(36)}`);
  await page.goto('/perps/sol-perp');
  const mark = Number(((await tid(page, 'perp-mark').textContent()) ?? '').replace(/[^0-9.]/g, ''));
  await tid(page, 'perp-margin').fill('100');
  await tid(page, 'tick-3').click();
  await tid(page, 'perp-tp').fill((mark * 1.2).toFixed(2));
  await tid(page, 'perp-sl').fill((mark * 0.9).toFixed(2));
  await expect(tid(page, 'perp-liq')).not.toHaveText('—');
  // Mock execution fails ~3% of the time by design; retry until one position opens.
  for (let attempt = 0; attempt < 3; attempt++) {
    await tid(page, 'perp-open').click();
    const opened = await tid(page, 'position-SOL-PERP')
      .waitFor({ state: 'visible', timeout: 6000 })
      .then(() => true)
      .catch(() => false);
    if (opened) break;
  }
  await expect(tid(page, 'position-SOL-PERP')).toBeVisible();
  await tid(page, 'close-100').click();
  await expect(page.locator('[data-testid="position-SOL-PERP"]:visible')).toHaveCount(0);
});

test('high leverage requires acknowledgement', async ({ page }) => {
  await onboard(page, `lev_${Date.now().toString(36)}`);
  await page.goto('/perps/btc-perp');
  await tid(page, 'tick-20').click();
  await expect(tid(page, 'high-leverage-warning')).toBeVisible();
  await expect(tid(page, 'perp-open')).toBeDisabled();
  await tid(page, 'high-leverage-ack').click();
  await expect(tid(page, 'perp-open')).toBeEnabled();
});
