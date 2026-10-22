import { expect, type Locator, type Page } from '@playwright/test';

/** Stack screens stay mounted, so always target the visible instance. */
export const tid = (page: Page, id: string): Locator =>
  page.locator(`[data-testid="${id}"]:visible`).last();

export async function step(page: Page, heading: string) {
  await expect(page.getByRole('heading', { name: heading })).toBeVisible();
}

export const uniqueName = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${Math.floor(Math.random() * 36 ** 2).toString(36)}`.slice(
    0,
    20,
  );

/** Email sign-in + the six onboarding steps, landing on the home feed. */
export async function onboard(
  page: Page,
  username: string,
  { country = 'Indonesia', followTop5 = true }: { country?: string; followTop5?: boolean } = {},
) {
  await page.goto('/');
  await tid(page, 'continue-email').click();
  await step(page, "what's your email?");
  await tid(page, 'email-input').fill(`${username}@example.com`);
  await tid(page, 'send-code').click();
  await step(page, 'check your inbox');
  await tid(page, 'otp-0').fill('123456');
  await step(page, 'pick your username');
  await tid(page, 'username-input').fill(username);
  await expect(page.getByText(`@${username} is available`)).toBeVisible();
  await tid(page, 'onboarding-next').click();
  await step(page, 'set up your profile');
  await tid(page, 'onboarding-next').click();
  await step(page, 'what are you into?');
  await tid(page, 'interest-memecoins').click();
  await tid(page, 'onboarding-next').click();
  await step(page, 'where are you trading from?');
  if (country !== 'Indonesia') await page.getByLabel(/search countries/i).fill(country);
  await page.getByText(country, { exact: true }).last().click();
  await tid(page, 'birth-year-input').fill('1995');
  await tid(page, 'onboarding-next').click();
  await step(page, 'Before you trade');
  await tid(page, 'risk-checkbox').scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 4000);
  await tid(page, 'risk-checkbox').click();
  await tid(page, 'risk-continue').click();
  await step(page, 'follow some legends');
  if (followTop5) {
    await tid(page, 'follow-top5').click();
    await page.waitForTimeout(1500);
  }
  await tid(page, 'onboarding-finish').click();
  await expect(page.getByText('legends are buying 🔥')).toBeVisible();
}

/** Client-side navigation keeps the in-memory demo session warm (no full reload). */
export async function go(page: Page, path: string) {
  await page.evaluate((p) => {
    window.history.pushState({}, '', p);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

/**
 * Confirms the open order sheet and waits for a fill. Retries the outcomes a
 * real user would retry: simulated network failures, and a quote that expired
 * right as they tapped (the sheet then loads a fresh quote and stays open).
 */
export async function placeOrder(page: Page) {
  for (let attempt = 0; attempt < 4; attempt++) {
    await tid(page, 'order-confirm').click();
    const outcome = await Promise.race([
      tid(page, 'order-success')
        .waitFor({ timeout: 30_000 })
        .then(() => 'ok' as const),
      tid(page, 'order-failure')
        .waitFor({ timeout: 30_000 })
        .then(() => 'fail' as const),
      page
        .getByText(/quote expired/i)
        .last()
        .waitFor({ timeout: 30_000 })
        .then(() => 'expired' as const),
    ]).catch(() => 'timeout' as const);
    if (outcome === 'ok') return;
    if (outcome === 'fail')
      await page
        .getByRole('button', { name: /try again/i })
        .last()
        .click();
  }
  throw new Error('order never filled');
}
