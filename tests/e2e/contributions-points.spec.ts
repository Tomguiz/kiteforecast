import { test, expect } from '../fixtures/auth';
import { profileRow, TEST_EMAIL } from '../fixtures/seed-data';

// The Contributions page showed the points kept on the phone at sign-in, so a
// reward granted later was missing: 20 pts on screen, 25 on the server.
const open = async (page: any, row: Record<string, unknown>, stale: Record<string, unknown>) => {
  await page.route(/\/rest\/v1\/profiles\?/, (r: any) => {
    const one = profileRow({ email: TEST_EMAIL, ...row });
    const obj = (r.request().headers()['accept'] || '').includes('vnd.pgrst.object');
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(obj ? one : [one]) });
  });
  await page.route(/\/rest\/v1\/spot_suggestions\?/, (r: any) => r.fulfill({
    status: 200, contentType: 'application/json',
    body: JSON.stringify([{ id: 1, suggested_name: 'waterloo', reviewed: true, approved: true, created_at: '2026-12-31T12:05:01Z' }]),
  }));
  await page.evaluate((st: Record<string, unknown>) => {
    const w = window as any;
    const p = w.loadProfile(); Object.assign(p, st); w.saveProfile(p);
    return w.renderMyContributions();
  }, stale);
};

test('the total is the server total, not the one kept on the phone', async ({ gotoApp, page }) => {
  await gotoApp();
  await open(page, { contribution_points: 25, premium_until: '2099-01-31T12:00:00Z' },
    { contributionPoints: 20, premiumUntil: '2026-10-08T12:00:00Z', isPremium: false });
  await expect(page.locator('#ppContribPts')).toContainText('25 pts');
  await expect(page.locator('#ppContribContent')).toContainText('5 free months earned');
  await expect(page.locator('#ppContribPremiumNote')).toHaveText(' · Premium until Jan 31, 2099');
});

test('a lifetime account shows no end date', async ({ gotoApp, page }) => {
  await gotoApp();
  await open(page, { contribution_points: 25, premium_until: '2027-01-31T12:00:00Z', is_premium: true },
    { contributionPoints: 20, premiumUntil: '2026-10-08T12:00:00Z' });
  await expect(page.locator('#ppContribPremiumNote')).toHaveText(' · Lifetime premium');
});

test('free months that ran out are shown as ended', async ({ gotoApp, page }) => {
  await gotoApp();
  await open(page, { contribution_points: 20, premium_until: '2026-10-08T12:00:00Z' }, { contributionPoints: 0 });
  await expect(page.locator('#ppContribPremiumNote')).toHaveText(' · Premium ended Oct 8, 2026');
});
