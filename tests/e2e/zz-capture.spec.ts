import { test } from '../fixtures/auth';
test.use({ deviceScaleFactor: 4 });
const OUT = '/private/tmp/claude-501/s/437647569347/scratchpad/shots';
async function seed(page: any) {
  await page.evaluate(() => {
    const D0 = new Date(); const dd: string[] = [];
    for (let i = 0; i < 16; i++) { const d = new Date(D0); d.setDate(d.getDate() + i);
      dd.push(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`); }
    cachedLoc = { name: 'Tarifa', latitude: 36.01, longitude: -5.6, country: 'ES' };
    // per day: [base kn profile by hour 8..19], rain-from hour (0 = never), cloud code
    const P: any[] = [
      [[24,18,20,22,25,14,21,22,13,12,11,10], 0, 2],
      [[24,18,20,20,16,17,15,16,16,14,12,10], 13, 3],
      [[17,18,18,21,22,14,23,24,22,21,20,19], 0, 3],
      [[9,10,11,12,21,22,23,22,21,18,17,15], 0, 1],
      [[5,5,6,6,7,7,6,6,5,5,4,4], 0, 45],
      [[10,11,12,12,13,12,12,11,10,10,9,8], 8, 63],
      [[6,6,7,7,8,8,7,7,6,6,5,5], 8, 73],
      [[12,13,14,14,13,12,12,11,10,10,9,8], 8, 95],
      [[8,9,10,11,12,13,16,17,18,18,17,16], 0, 0],
      [[16,17,17,18,18,19,19,18,18,17,17,16], 0, 1],
      [[26,28,30,31,29,27,26,25,24,22,20,18], 0, 2],
      [[8,8,9,9,10,10,9,9,8,8,7,7], 0, 0],
    ];
    const hr = new Map();
    dd.forEach((d, i) => { const p = P[i % P.length]; const m = new Map();
      for (let h = 0; h < 24; h++) { const k = h >= 8 && h <= 19 ? p[0][h-8] : 6;
        const g = Math.round(k * 1.38) + (h % 3);
        m.set(h, { kn: k, gustKn: g, dir: 90, temp: 16, code: p[1] && h >= p[1] ? (p[2] > 50 ? p[2] : 63) : (p[2] > 50 ? 3 : p[2]) }); }
      hr.set(d, m); });
    cachedHrMap = hr;
    cachedWx = { daily: { time: dd, weather_code: dd.map((_, i) => P[i % P.length][1] ? (P[i % P.length][2] > 50 ? P[i % P.length][2] : 63) : P[i % P.length][2]),
      temperature_2m_max: dd.map(() => 17), temperature_2m_min: dd.map(() => 11),
      windgusts_10m_max: dd.map(() => 18), sunrise: dd.map(d => `${d}T08:10`), sunset: dd.map(d => `${d}T19:20`) } };
    windDirs = new Set([90, 270]);
    const pf = loadProfile(); pf.weightKg = 80; pf.kiteLevel = 'Advanced'; pf.powerPref = 'overpowered'; saveProfile(pf);
    renderGrid();
    const d2 = dd[1]; toggleForecastDay(d2, 1);
  });
}
test('capture desktop', async ({ gotoApp, page }) => {
  await page.setViewportSize({ width: 1280, height: 1500 });
  await gotoApp('signedOut'); await seed(page); await page.waitForTimeout(700);
  await page.locator('#tenDayStripWrap').screenshot({ path: `${OUT}/real-cards.png` });
  await page.locator('#tenDayStripWrap').screenshot({ path: `${OUT}/real-cards-zoom.png`, scale: 'device' });
  await page.locator('#forecastGrid .fday').nth(3).locator('.fday-head').hover();
  await page.locator('#forecastGrid .fday').nth(1).screenshot({ path: `${OUT}/real-day-open.png` });
  await page.locator('#forecastGrid').screenshot({ path: `${OUT}/real-list.png` });
});
test('capture mobile', async ({ gotoApp, page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await gotoApp('signedOut'); await seed(page);
  await page.locator('#tenDayStripWrap').screenshot({ path: `${OUT}/real-cards-mobile.png` });
  await page.locator('#forecastGrid').screenshot({ path: `${OUT}/real-list-mobile.png` });
});

test('capture zoomcard', async ({ gotoApp, page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await gotoApp('signedOut'); await seed(page); await page.waitForTimeout(900);
  const info = await page.evaluate(() => [5,6,7].map(n => { const c = document.querySelectorAll('#tdsCols .tds-day-card')[n] as HTMLElement;
    const fx = c.querySelector('.tds-fx') as HTMLElement; const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, ov: fx && getComputedStyle(fx).overflow, pos: fx && getComputedStyle(fx).position, fxr: fx && fx.getBoundingClientRect().toJSON() }; }));
  console.log(JSON.stringify(info));
  const a = info[0], b = info[2];
  await page.screenshot({ path: `${OUT}/zoom-precip.png`, clip: { x: a.x - 8, y: a.y - 8, width: b.x + b.w - a.x + 16, height: a.h + 16 } });
});
