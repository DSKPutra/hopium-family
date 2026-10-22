import { expect, test } from '@playwright/test';

import { go, onboard, placeOrder, step, tid, uniqueName } from './helpers';

/**
 * Feature sweep: every major surface beyond the happy path. Each test signs up
 * its own demo user so tests stay independent. Runs on desktop web only — the
 * mobile project covers the layout-sensitive happy path.
 */
test.skip(({ isMobile }) => isMobile, 'desktop feature sweep');

test('trading: buy then sell with max, receipt, orders and history', async ({ page }) => {
  await onboard(page, uniqueName('trd'));
  await go(page, '/asset/FAM');
  await expect(tid(page, 'asset-price')).toBeVisible();

  await tid(page, 'asset-buy').click();
  await tid(page, 'chip-50').click();
  await expect(tid(page, 'quote-breakdown')).toBeVisible();
  await expect(tid(page, 'quote-total')).toContainText('$');
  await placeOrder(page);
  await expect(page.getByText('order filled')).toBeVisible();
  await tid(page, 'order-done').click();
  await expect(tid(page, 'your-position')).toBeVisible();

  await tid(page, 'asset-sell').click();
  await tid(page, 'chip-max').click();
  await placeOrder(page);
  await tid(page, 'order-done').click();

  await go(page, '/orders');
  await expect(page.getByText(/sold|sell/i).first()).toBeVisible();
  await go(page, '/wallet/history');
  await page.getByRole('button', { name: 'trades', exact: true }).last().click();
  await expect(page.getByText(/FAM/).first()).toBeVisible();
});

test('social: like, comment, follow, trade alerts, block', async ({ page }) => {
  await onboard(page, uniqueName('soc'));

  // Like and comment on the first feed post; counts move by exactly one.
  const like = page.locator('[data-testid^="like-"]:visible').first();
  const before = Number(await like.innerText());
  await like.click();
  await expect(like).toHaveText(String(before + 1));
  const postId = (await like.getAttribute('data-testid'))!.slice('like-'.length);
  await go(page, `/post/${postId}`);
  await tid(page, 'comment-input').fill('solid entry, watching this one');
  await tid(page, 'comment-send').click();
  await expect(page.getByText('solid entry, watching this one')).toBeVisible();

  // Follow a trader, turn on trade alerts, then block them.
  await go(page, '/user/moonmaxi');
  await expect(page.getByText('@moonmaxi').first()).toBeVisible();
  const follow = tid(page, 'profile-follow');
  if ((await follow.innerText()).trim() === 'follow') await follow.click();
  await expect(follow).toHaveText('following');
  await page.getByRole('button', { name: 'Get alerts when they trade' }).last().click();
  await expect(page.getByRole('button', { name: 'Turn off trade alerts' }).last()).toBeVisible();
  await page.getByRole('button', { name: 'More actions' }).last().click();
  await page.getByRole('button', { name: 'block user' }).last().click();
  await go(page, '/search');
  await tid(page, 'search-input').fill('moonmaxi');
  await page.waitForTimeout(800);
  await expect(page.locator('text=@moonmaxi:visible')).toHaveCount(0);
});

test('wallet: deposit, KYC, withdraw, signed history', async ({ page }) => {
  await onboard(page, uniqueName('wal'));
  await go(page, '/wallet/deposit');
  await expect(tid(page, 'deposit-quote')).toBeVisible();
  await tid(page, 'deposit-pay').click();
  await expect(tid(page, 'deposit-success')).toBeVisible();

  // Withdrawals need identity verification first (demo approves in ~3 s).
  await go(page, '/settings/kyc');
  await tid(page, 'kyc-start').click();
  await expect(tid(page, 'kyc-status')).toHaveText(/verified/i, { timeout: 15_000 });

  await go(page, '/wallet/withdraw');
  await tid(page, 'withdraw-address').fill('7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU');
  await tid(page, 'withdraw-amount').fill('5');
  await tid(page, 'withdraw-review').click();
  await tid(page, 'withdraw-confirm').click();
  await expect(page).toHaveURL(/\/wallet\/history/);
  await expect(page.getByText('−$5.00').first()).toBeVisible();
  await expect(page.getByText(/^\+\$/).first()).toBeVisible();
});

test('settings: light theme, IDR, Bahasa Indonesia, notifications, price alert', async ({
  page,
}) => {
  await onboard(page, uniqueName('set'));

  await go(page, '/settings/appearance');
  await tid(page, 'segment-light').click();
  await tid(page, 'segment-IDR').click();
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor))
    .toBe('rgb(250, 249, 255)');

  await go(page, '/wallet');
  await expect(tid(page, 'wallet-total')).toContainText('IDR');

  await go(page, '/settings/language');
  await tid(page, 'language-id').click();
  await go(page, '/');
  await expect(page.getByText('para legend lagi beli 🔥')).toBeVisible();
  await go(page, '/wallet');
  await expect(tid(page, 'wallet-total')).toContainText('Rp');

  await go(page, '/notifications');
  await expect(tid(page, 'notification-list')).toBeVisible();
  await tid(page, 'mark-all-read').click();
  await expect(page.locator('[aria-label="unread"]:visible')).toHaveCount(0);

  await go(page, '/asset/BTC');
  await page
    .getByRole('button', { name: /price alert|alert harga/i })
    .last()
    .click();
  await page
    .getByLabel(/value|nilai/i)
    .last()
    .fill('1');
  await page
    .getByRole('tab', { name: /^(below|di bawah)$/i })
    .last()
    .click();
  await page
    .getByRole('button', { name: /create alert|buat alert/i })
    .last()
    .click();
  await expect(page.getByText(/(below|di bawah) (\$|Rp)/).first()).toBeVisible();
});

test('discovery: search groups, leaderboard metrics, discover filters, price sources', async ({
  page,
}) => {
  await onboard(page, uniqueName('dsc'));

  await go(page, '/search');
  await tid(page, 'search-input').fill('do');
  await expect(page.getByText(/^assets$/i).first()).toBeVisible();
  await expect(page.getByText(/^people$/i).first()).toBeVisible();

  await go(page, '/leaderboard');
  for (const metric of ['thesis accuracy', 'most copied', 'PnL %'])
    await page.getByRole('tab', { name: metric }).last().click();
  for (const period of ['today', 'season', 'all time'])
    await page.getByRole('tab', { name: period }).last().click();
  await expect(tid(page, 'my-rank')).toBeVisible();

  await go(page, '/discover');
  await expect(tid(page, 'discover-screen')).toBeVisible();
  await tid(page, 'filter-stocks').click();
  await expect(page.locator('[data-testid^="asset-row-"]:visible').first()).toContainText('x');

  // Real assets show a price source; fictional demo tokens are always simulated.
  await go(page, '/asset/BTC');
  await expect(tid(page, 'price-source')).toHaveText(/live market price|simulated price/);
  await go(page, '/asset/HOPE');
  await expect(tid(page, 'price-source')).toHaveText('simulated price · demo token');
});

test('compliance: US region blocks perps and stock tokens; adults only', async ({ page }) => {
  await onboard(page, uniqueName('us'), { country: 'United States', followTop5: false });
  await go(page, '/perps/BTC-PERP');
  await expect(page.getByText('Not available in your region').first()).toBeVisible();
  await go(page, '/asset/AAPLx');
  await tid(page, 'asset-buy').click();
  await expect(page.getByText(/aren't available in your region/i).first()).toBeVisible();
});

test('onboarding blocks under-18 sign-ups', async ({ page }) => {
  const username = uniqueName('kid');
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
  await page.getByText('Indonesia', { exact: true }).click();
  await tid(page, 'birth-year-input').fill(String(new Date().getFullYear() - 15));
  await tid(page, 'onboarding-next').click();
  await expect(page.getByText(/only for adults 18\+/i).first()).toBeVisible();
});

test('session and trades survive a full reload', async ({ page }) => {
  await onboard(page, uniqueName('per'));
  await page.goto('/asset/HOPE');
  await tid(page, 'asset-buy').click();
  await tid(page, 'chip-25').click();
  await placeOrder(page);
  await page.reload();
  await expect(page.getByText('legends are buying 🔥').or(tid(page, 'asset-price'))).toBeVisible();
  await go(page, '/wallet');
  await expect(page.getByText('HOPE').first()).toBeVisible();
});

test('public pages: get the app, legal, credit, 404, share metadata', async ({ page }) => {
  await page.goto('/get-app');
  await step(page, 'get the app');
  await expect(tid(page, 'get-app-android')).toBeVisible();
  await expect(tid(page, 'get-app-ios')).toBeVisible();
  await expect(tid(page, 'creator-credit')).toContainText('Dea Saka Kurnia Putra');
  // The APK button opens the GitHub release download (intercepted, not downloaded).
  await page
    .context()
    .route('https://github.com/**', (route) => route.fulfill({ status: 204, body: '' }));
  const [apkRequest] = await Promise.all([
    page.context().waitForEvent('request', (r) => r.url().includes('/releases/')),
    tid(page, 'download-apk').click(),
  ]);
  expect(apkRequest.url()).toBe(
    'https://github.com/DSKPutra/hopium-family/releases/latest/download/hopium-family.apk',
  );
  await page.goto('/get-app');

  await page.goto('/legal/terms');
  await expect(page.getByText(/must be reviewed by a qualified lawyer/i).first()).toBeVisible();
  await page.goto('/this-page-does-not-exist');
  await expect(page).toHaveTitle(/page not found/);

  await page.goto('/welcome');
  await expect(tid(page, 'creator-credit')).toContainText('© ');
  expect(await page.locator('link[rel="manifest"]').getAttribute('href')).toBe('/manifest.json');
  const share = await page.request.get('/a/HOPE');
  expect(await share.text()).toContain('og:image');
});
