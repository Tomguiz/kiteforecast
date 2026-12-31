import { test, expect } from '../fixtures/auth';

// An alert the rider creates is not news to them. It used to put a number on
// the profile picture that no click from there explained or cleared.
test('creating an alert puts no number on the profile picture', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');

  // Seed an unseen alert directly via the app's storage + recompute (simulates
  // following a spot: a fresh 'spot' notif created after the last seen time).
  await page.evaluate(() => {
    // ensure "last seen" is in the past so the new alert counts as unseen
    localStorage.setItem('kf_notifsSeenAt', '1');
    const notifs = [{
      id: 'n1', type: 'spot', spotName: 'Test Spot', spotLat: 1, spotLon: 1,
      label: 'All sessions', createdAt: new Date().toISOString(),
    }];
    localStorage.setItem('kf_notifs', JSON.stringify(notifs));
    // @ts-expect-error app global
    if (typeof updateTabBadges === 'function') updateTabBadges();
  });

  // The rider made that alert themselves: it is not news, so nothing is badged.
  await expect(page.locator('#ppNotifCount')).toBeHidden();
  await expect(page.locator('#profileDot')).not.toHaveClass(/visible/);
});
