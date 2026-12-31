import { test, expect } from '../fixtures/auth';

test.use({ viewport: { width: 1280, height: 1400 } });

// The weather icon on a day answers for the hours the rider will be on the
// water. A day with a cloudy rideable morning and a wet afternoon used to show
// rain on both the day row and the 16-day card, next to a "3h · very good"
// badge: the icon took the worst code of the whole daylight, session or not.

const D = '2026-08-29';
function seed(page: import('@playwright/test').Page, rideable: boolean) {
  return page.evaluate(({ D, rideable }) => {
    windDirs = new Set([180]);
    const m = new Map<number, any>();
    for (let h = 6; h <= 20; h++) {
      const morning = h >= 8 && h <= 10;
      m.set(h, {
        kn: morning && rideable ? 22 : 9, gustKn: morning && rideable ? 30 : 12, dir: 180, temp: 12,
        code: h >= 13 ? 63 : 3,          // overcast until 13:00, rain after
      });
    }
    cachedHrMap = new Map([[D, m]]);
    cachedLoc = { name: 'T', latitude: 51.35, longitude: 3.28, country: 'BE' };
    cachedWx = { daily: {
      time: [D], weather_code: [63], temperature_2m_max: [14], temperature_2m_min: [9],
      windgusts_10m_max: [16], sunrise: [`${D}T06:00`], sunset: [`${D}T20:30`] } };
    renderGrid();
    return {
      row: document.querySelector('#forecastGrid .fday .wx-icon')!.textContent,
      card: document.querySelector('#tdsCols .tds-day-card .tds-dc-wx')!.textContent,
      overcast: wmoInfo(3)[0], rain: wmoInfo(63)[0],
    };
  }, { D, rideable });
}

test('a day with a session shows the weather of the session hours', async ({ gotoApp, page }) => {
  await gotoApp('signedOut');
  const r = await seed(page, true);
  expect(r.row).toBe(r.overcast);
  expect(r.card).toBe(r.overcast);
});

test('a day with no session keeps the weather of the whole daylight', async ({ gotoApp, page }) => {
  await gotoApp('signedOut');
  const r = await seed(page, false);
  expect(r.row).toBe(r.rain);
  expect(r.card).toBe(r.rain);
});
