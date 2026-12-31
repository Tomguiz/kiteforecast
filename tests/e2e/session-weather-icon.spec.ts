import { test, expect } from '../fixtures/auth';

test.use({ viewport: { width: 1280, height: 1400 } });

// The weather sign on a day card answers for the hours the rider will be on the
// water. A day with a cloudy rideable morning and a wet afternoon used to show
// rain on the 16-day card, next to a "3h · very good"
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
      rowSign: document.querySelectorAll('#forecastGrid .fday-head .wxa').length,
      ribbon: [...document.querySelectorAll('#tdsCols .tds-day-card .tds-sky i')].map(e => (e as HTMLElement).dataset.wx),
      fx: document.querySelector('#tdsCols .tds-day-card .tds-fx')?.className || '',
      card: (document.querySelector('#tdsCols .tds-day-card .tds-dc-wx .wxa') as HTMLElement).dataset.wx,
    };
  }, { D, rideable });
}

test('a day with a session shows the weather of the session hours', async ({ gotoApp, page }) => {
  await gotoApp('signedOut');
  const r = await seed(page, true);
  expect(r.card).toBe('cloud');
  expect(r.fx).toBe('');                    // no rain over a card whose session is dry
  // the ribbon still tells the wet afternoon, hour by hour 
  expect(r.ribbon[0]).toBe('cloud');
  expect(r.ribbon[r.ribbon.length - 1]).toBe('rain');
  expect(r.ribbon.indexOf('rain')).toBe(r.ribbon.lastIndexOf('cloud') + 1);   // one switch, at 13:00
  expect(r.rowSign).toBe(0);                // the day row carries no whole-day sign
});

test('a day with no session keeps the weather of the whole daylight', async ({ gotoApp, page }) => {
  await gotoApp('signedOut');
  const r = await seed(page, false);
  expect(r.card).toBe('rain');
  expect(r.fx).toContain('rain');           // rain falls across the whole card
});
