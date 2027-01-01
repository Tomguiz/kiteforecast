import { test, expect } from '../fixtures/auth';

// Two things the favourite card was not saying:
//
//  1. that "17 kn" is a LIVE measurement. On a card whose other numbers are all
//     forecast, an icon alone did not carry it — hence a spelled-out LIVE pill,
//     reusing .webcam-dot, the pulse the app already uses for live content.
//  2. that the spot has a webcam at all. The button opens the spot with its
//     info panel already unfolded and the cam scrolled to, because that panel
//     renders collapsed and the rider would otherwise land on a folded card.

const RW = { name: 'Riverwoods Beachclub', label: 'Riverwoods', lat: 51.3627, lon: 3.3062 };
const OD = { name: 'Oostduinkerke', label: 'Oostduinkerke', lat: 51.142, lon: 2.6976 };

test.beforeEach(async ({ page }) => {
  await page.route(/api\.open-meteo\.com/, r => r.abort());
});

async function render(page: any, o: { live?: any; cams?: Record<string, string> } = {}) {
  await page.evaluate(async (o: any) => {
    await (window as any)._spotsReady;
    saveFavs([
      { name: 'Riverwoods Beachclub', label: 'Riverwoods', lat: 51.3627, lon: 3.3062 },
      { name: 'Oostduinkerke', label: 'Oostduinkerke', lat: 51.142, lon: 2.6976 },
    ]);
    // _favCamUrls is a script-scope `let`, NOT a window property — assigning
    // window._favCamUrls would leave the real (empty) map in place.
    // _favCamKey must be seeded too: the cache is keyed on the favourite set,
    // so a map without its matching key is treated as stale and refetched.
    _favCamUrls = o.cams || {};
    _favCamKey = loadFavs().map((f: any) => f.name).sort().join('\u0000');
    (window as any)._rwsNearest = async () => o.live === undefined
      ? { speedKn: 17, dirDeg: 61, gustKn: 21, stationName: 'Cadzand wind', distanceKm: 5.4, ageMin: 3, viewerUrl: 'x' }
      : o.live;
    (window as any)._friendsGoingToday = async () => ({});
    (window as any).fetchChipQualDays = async () => 2;
    // No forecast rows unless a test seeds them: with no mast the card would
    // otherwise fall back on the fixture forecast for the current hour.
    Object.keys(chipBestCache).forEach(k => delete chipBestCache[k]);
    renderHintChips();
  }, o);
  await page.waitForTimeout(400);
}

test('the reading is labelled LIVE, not left to the icon', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  await render(page);

  const line = page.locator('.fav-card .fav-card-live').first();
  await expect(line.locator('.fav-live-badge')).toBeVisible();
  await expect(line.locator('.fav-live-badge')).toContainText('LIVE');
  // The measured gust rides with the mean, as a range: 17 to 21 kn.
  await expect(line).toContainText('17-21 kn ↙ 61°');
});

test('the LIVE pill carries the app’s live pulse, not a bare word', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  await render(page);
  await expect(page.locator('.fav-card .fav-live-badge .webcam-dot').first()).toBeAttached();
});

test('no LIVE pill when there is no reading to label', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  await render(page, { live: null });

  const line = page.locator('.fav-card .fav-card-live').first();
  await expect(line).toContainText('No live reading');
  await expect(line.locator('.fav-live-badge')).toBeHidden();
});

test('the cam button shows only for a spot that has one', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  await render(page, { cams: { 'Riverwoods Beachclub': 'https://cam.example/rw' } });

  const cards = page.locator('.fav-card');
  await expect(cards.filter({ hasText: 'Riverwoods' }).locator('.fav-cam-btn')).toHaveCount(1);
  await expect(cards.filter({ hasText: 'Oostduinkerke' }).locator('.fav-cam-btn')).toHaveCount(0);
});

test('the cam button is a real link straight to the cam', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  await render(page, { cams: { 'Riverwoods Beachclub': 'https://cam.example/rw' } });

  const btn = page.locator('.fav-card .fav-cam-btn').first();
  // An <a>, not a span with a click handler: on touch a JS-only click on a
  // small element nested inside a card that is itself clickable is unreliable —
  // the tap gets taken by the parent or eaten by scroll handling. This is why
  // the button did nothing on mobile.
  expect(await btn.evaluate(el => el.tagName)).toBe('A');
  await expect(btn).toHaveAttribute('href', 'https://cam.example/rw');
  await expect(btn).toHaveAttribute('target', '_blank');
  await expect(btn).toHaveAttribute('rel', /noopener/);
});

test('it goes to the cam itself, not to the spot page', async ({ gotoApp, page }) => {
  // It used to route through the spot page and unfold the info panel. That only
  // showed the cam inline for the two spots the app can embed (both YouTube);
  // for the other five it left the rider in front of another button — which is
  // what "not always opening the live cam" meant.
  await gotoApp('signedIn');
  await render(page, { cams: { 'Riverwoods Beachclub': 'https://cam.example/rw' } });

  await page.evaluate(() => {
    (window as any)._picked = null;
    (window as any).pickFav = (f: any) => { (window as any)._picked = f.name; };
  });
  // stop the real navigation, we only care that the app does not route itself
  await page.locator('.fav-card .fav-cam-btn').first().evaluate((el: HTMLAnchorElement) => {
    el.removeAttribute('target');
    el.addEventListener('click', e => e.preventDefault());
  });
  await page.locator('.fav-card .fav-cam-btn').first().click();

  expect(await page.evaluate(() => (window as any)._picked)).toBe(null);
});

test('a cam url that is not http is dropped rather than linked', async ({ gotoApp, page }) => {
  // livecam_url is community-suggestable, so escaping the href is not enough —
  // a javascript: URL would still run on click.
  await gotoApp('signedIn');
  await render(page, { cams: { 'Riverwoods Beachclub': 'javascript:alert(1)' } });

  expect(await page.locator('.fav-card .fav-cam-btn').count()).toBe(0);
});

// The cam shortcut is a primary action — "watch it right now" — but shipped at
// .72rem with 1px padding inside an already-small line, measuring 26x20:
// decoration, and a poor tap target on a phone. It is now 44x30. This pins the
// floor rather than an exact size, so restyling stays free but shrinking it
// back does not pass.
test('the cam button is big enough to see and to tap', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  await render(page, { cams: { 'Riverwoods Beachclub': 'https://cam.example/rw' } });

  const box = await page.locator('.fav-cam-btn').boundingBox();
  expect(box).not.toBeNull();
  expect(box!.height).toBeGreaterThanOrEqual(28);
  expect(box!.width).toBeGreaterThanOrEqual(40);
});

// ── The cache that hid the cams ────────────────────────────────────────────
//
// Sycod has had a webcam in spot_info all along and still showed no button.
// _loadFavCamUrls memoised its result including its FAILURES: there is an
// unconditional renderHintChips() 800ms after load, which can beat the
// Supabase client into existence, and caching {} at that moment hid every
// webcam for the rest of the session. Adding a favourite had the same effect
// from the other side — the cache was built before that spot existed.

test('a miss is not memoised, so the cams appear once the client is ready', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  await page.evaluate(async () => {
    await (window as any)._spotsReady;
    saveFavs([{ name: 'Sycod', label: 'Sycod', lat: 51.115, lon: 2.635 }]);
    _favCamUrls = null; _favCamKey = '';
    // first call lands before the client exists — exactly the 800ms render
    (window as any).getSb = () => null;
    (window as any)._firstCall = await _loadFavCamUrls();
    // now the client is up, as it would be a moment later
    (window as any).getSb = () => ({
      from: () => ({ select: () => ({ in: async () => ({ data: [{ spot_name: 'Sycod', livecam_url: 'https://www.sycod.be/nl/meteo' }] }) }) }),
    });
    (window as any)._secondCall = await _loadFavCamUrls();
  });

  expect(await page.evaluate(() => (window as any)._firstCall)).toEqual({});
  // the miss must not have stuck
  expect(await page.evaluate(() => (window as any)._secondCall)).toEqual({ Sycod: 'https://www.sycod.be/nl/meteo' });
});

test('a fetch error does not blank the cams for the rest of the session', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  await page.evaluate(async () => {
    await (window as any)._spotsReady;
    saveFavs([{ name: 'Sycod', label: 'Sycod', lat: 51.115, lon: 2.635 }]);
    _favCamUrls = null; _favCamKey = '';
    (window as any).getSb = () => ({ from: () => ({ select: () => ({ in: async () => { throw new Error('network'); } }) }) });
    (window as any)._failed = await _loadFavCamUrls();
    (window as any).getSb = () => ({
      from: () => ({ select: () => ({ in: async () => ({ data: [{ spot_name: 'Sycod', livecam_url: 'https://www.sycod.be/nl/meteo' }] }) }) }),
    });
    (window as any)._recovered = await _loadFavCamUrls();
  });

  expect(await page.evaluate(() => (window as any)._failed)).toEqual({});
  expect(await page.evaluate(() => (window as any)._recovered)).toEqual({ Sycod: 'https://www.sycod.be/nl/meteo' });
});

test('adding a favourite picks up its webcam without a reload', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  await page.evaluate(async () => {
    await (window as any)._spotsReady;
    saveFavs([{ name: 'Riverwoods Beachclub', label: 'Riverwoods', lat: 51.3627, lon: 3.3062 }]);
    _favCamUrls = null; _favCamKey = '';
    const rows: Record<string, string> = {
      'Riverwoods Beachclub': 'https://cam.example/rw',
      'Sycod': 'https://www.sycod.be/nl/meteo',
    };
    (window as any).getSb = () => ({
      from: () => ({ select: () => ({ in: async (_c: string, names: string[]) =>
        ({ data: names.filter(n => rows[n]).map(n => ({ spot_name: n, livecam_url: rows[n] })) }) }) }),
    });
    (window as any)._before = await _loadFavCamUrls();
    // the rider adds Sycod — renderHintChips runs again, the cache must follow
    saveFavs([
      { name: 'Riverwoods Beachclub', label: 'Riverwoods', lat: 51.3627, lon: 3.3062 },
      { name: 'Sycod', label: 'Sycod', lat: 51.115, lon: 2.635 },
    ]);
    (window as any)._after = await _loadFavCamUrls();
  });

  expect(await page.evaluate(() => (window as any)._before)).toEqual({ 'Riverwoods Beachclub': 'https://cam.example/rw' });
  expect(await page.evaluate(() => (window as any)._after)).toHaveProperty('Sycod', 'https://www.sycod.be/nl/meteo');
});

test('the card shows five wind strengths: over 15, 20, 24, 29 and 34 kn', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  const live = (kn: number) => ({ speedKn: kn, dirDeg: 270, gustKn: kn + 4, stationName: 'Cadzand wind', distanceKm: 5.4, ageMin: 3, viewerUrl: 'x' });
  const card = page.locator('.fav-card').first();

  // [measured knots, level, streaks]
  for (const [kn, level, streaks] of [[15, 0, 0], [16, 1, 1], [20, 1, 1], [21, 2, 1], [24, 2, 1], [25, 3, 2], [29, 3, 2], [30, 4, 2], [34, 4, 2], [35, 5, 3]]) {
    await render(page, { live: live(kn) });
    await expect(card.locator('.fav-wind s'), `${kn} kn`).toHaveCount(streaks);
    if (level) await expect(card, `${kn} kn`).toHaveClass(new RegExp(`is-windy-${level}(\\s|$)`));
    else await expect(card, `${kn} kn`).not.toHaveClass(/is-windy/);
  }

  // A gust is the curled wind symbol, not a straight line.
  await expect(card.locator('.fav-wind s svg path')).toHaveCount(3 * 3);

  // Stronger wind runs faster. The card itself never pulses: the border colour says the level.
  const dur = async () => parseFloat(await card.locator('.fav-wind s').first().evaluate(e => getComputedStyle(e).animationDuration));
  await render(page, { live: live(22) }); const d1 = await dur();
  expect(await card.evaluate(e => getComputedStyle(e).animationName)).toBe('none');
  await render(page, { live: live(26) }); const d2 = await dur();
  expect(await card.evaluate(e => getComputedStyle(e).animationName)).toBe('none');
  await render(page, { live: live(32) }); const d3 = await dur();
  expect(await card.evaluate(e => getComputedStyle(e).animationName)).toBe('none');
  await render(page, { live: live(17) }); const d0 = await dur();
  await render(page, { live: live(38) }); const d4 = await dur();
  expect(d0).toBeGreaterThan(d1); expect(d1).toBeGreaterThan(d2); expect(d2).toBeGreaterThan(d3); expect(d3).toBeGreaterThan(d4);
  expect(await card.evaluate(e => getComputedStyle(e).animationName)).toBe('none');
});

test('a wind turbine turns on the card, faster as the live reading rises', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  const live = (kn: number) => ({ speedKn: kn, dirDeg: 270, gustKn: kn + 4, stationName: 'Cadzand wind', distanceKm: 5.4, ageMin: 3, viewerUrl: 'x' });
  const card = page.locator('.fav-card').first();
  const dur = async () => parseFloat(await card.locator('.fav-turb svg').evaluate(e => getComputedStyle(e).animationDuration));

  await render(page, { live: live(12) });
  await expect(card.locator('.fav-turb')).toHaveCount(1);
  expect(await card.locator('.fav-turb svg').evaluate(e => getComputedStyle(e).animationName)).toBe('fav-turb');
  const slow = await dur();
  expect(slow).toBeCloseTo(2.83, 1);   // (24/12)^1.5
  await render(page, { live: live(30) });
  expect(await dur()).toBeLessThan(slow);

  // Under 5 kn the turbine stays on the card, standing still.
  await render(page, { live: live(4) });
  await expect(card.locator('.fav-turb.is-still')).toHaveCount(1);
  expect(await card.locator('.fav-turb svg').evaluate(e => getComputedStyle(e).animationPlayState)).toBe('paused');
  await render(page, { live: live(5) });
  await expect(card.locator('.fav-turb.is-still')).toHaveCount(0);
  expect(await card.locator('.fav-turb svg').evaluate(e => getComputedStyle(e).animationPlayState)).toBe('running');
  await render(page, { live: null });
  await expect(card.locator('.fav-turb')).toHaveCount(0);
});

test('a spot with no mast shows the forecast wind for this hour, labelled as forecast', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  await render(page, { live: null });
  const card = page.locator('.fav-card').first();
  const line = card.locator('.fav-card-live');
  await expect(line).toContainText('No live reading');
  await expect(card.locator('.fav-turb')).toHaveCount(0);

  // The forecast for the current hour arrives with the spot's forecast rows.
  await page.evaluate(() => {
    const wx = { utc_offset_seconds: 3600, hourly: { time: [] as string[], windspeed_10m: [] as number[], winddirection_10m: [] as number[] } };
    const base = Date.now() + 3600 * 1000 - 2 * 3600 * 1000;   // two hours ago, spot time
    for (let i = 0; i < 60; i++) {
      wx.hourly.time.push(new Date(base + i * 3600 * 1000).toISOString().slice(0, 13) + ':00');
      wx.hourly.windspeed_10m.push(i === 2 ? 13.4 : 2);   // 13.4 m/s = 26 kn, in the current hour only
      wx.hourly.winddirection_10m.push(250);
    }
    const hrs = _fxHours(wx);
    if (hrs.h.length !== 48 || hrs.h[0].kn !== 26) throw new Error('hours: ' + JSON.stringify(hrs.h.slice(0, 2)));
    chipBestCache['51.3627,3.3062|'] = { days10: [], hrs };
    (document.querySelector('.fav-card') as any)._forecastWind();
  });

  await expect(line).toContainText('26 kn → 250° · forecast');
  await expect(line.locator('.fav-live-badge')).toBeHidden();
  await expect(card).toHaveClass(/is-windy-3/);
  // Every later hour is 4 kn in this fixture, so the card says the wind drops.
  await expect(line.locator('.fav-trend')).toHaveText(/^▼ 4 kn \d{1,2}h$/);
  await expect(card.locator('.fav-turb')).toHaveCount(1);
  await expect(card.locator('.fav-wind s')).toHaveCount(2);
});

test('a stale forecast hour animates nothing', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  await render(page, { live: null });
  await page.evaluate(() => {
    chipBestCache['51.3627,3.3062|'] = { days10: [], hrs: { utc: 0, h: [{ t: '2020-01-01T10', kn: 30, dir: 250 }] } };
    (document.querySelector('.fav-card') as any)._forecastWind();
  });
  const card = page.locator('.fav-card').first();
  await expect(card.locator('.fav-card-live')).toContainText('No live reading');
  await expect(card.locator('.fav-turb')).toHaveCount(0);
});

test('the turbine slows as the wind drops and speeds up as it rises, without a reload', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  const live = (kn: number) => ({ speedKn: kn, dirDeg: 270, gustKn: kn + 4, stationName: 'Cadzand wind', distanceKm: 5.4, ageMin: 3, viewerUrl: 'x' });
  await render(page, { live: live(30) });
  const card = page.locator('.fav-card').first();
  const dur = async () => parseFloat(await card.locator('.fav-turb svg').evaluate(e => getComputedStyle(e).animationDuration));
  // A new reading arrives on the same card: the minute refresh, run by hand.
  const read = async (kn: number | null) => {
    await page.evaluate(async (l: any) => { (window as any)._rwsNearest = async () => l; favRefreshWind(); }, kn === null ? null : live(kn));
    await page.waitForTimeout(100);
  };

  const seen: number[] = [await dur()];
  for (const kn of [27, 24, 21, 18, 15, 12, 9, 6]) { await read(kn); seen.push(await dur()); await expect(card.locator('.fav-card-live')).toContainText(new RegExp(`LIVE${kn}(-\\d+)? kn`)); }
  // 30 down to 6 kn in steps of 3: each step turns clearly slower than the one
  // before, by at least 15%, so a few knots are visible to the eye.
  for (let i = 1; i < seen.length; i++) expect(seen[i] / seen[i - 1], `step ${i}`).toBeGreaterThan(1.15);
  expect(seen[2]).toBeCloseTo(1, 1);   // 24 kn = one turn a second
  expect(seen[8]).toBeCloseTo(8, 1);   // 6 kn = one turn in 8 seconds

  // The gust level follows too: none at 6 kn, back to the top level at 31.
  await expect(card).not.toHaveClass(/is-windy/);
  await expect(card.locator('.fav-wind')).toHaveCount(0);
  await read(31);
  await expect(card).toHaveClass(/is-windy-4/);
  expect(await dur()).toBeLessThan(seen[0] + 0.01);
  await expect(card.locator('.fav-turb')).toHaveCount(1);   // never duplicated

  await read(4);   // under 5 kn: standing still, not gone
  await expect(card.locator('.fav-turb.is-still')).toHaveCount(1);
  await read(null);   // no reading and no forecast: no turbine
  await expect(card.locator('.fav-turb')).toHaveCount(0);
});

test('the card shows the animated weather sign of the current hour', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  await render(page);   // live reading: 17 kn
  const card = page.locator('.fav-card').first();
  await expect(card.locator('.fav-wx')).toHaveCount(0);   // no forecast rows yet

  const seedCode = (code: number | null) => page.evaluate((code: any) => {
    const t = new Date().toISOString().slice(0, 13);
    chipBestCache['51.3627,3.3062|'] = { days10: [], hrs: { utc: 0, h: [{ t, kn: 12, dir: 250, code }] } };
    favRefreshWind();
  }, code);

  await seedCode(61);   // rain
  await expect(card.locator('.fav-wx .wxa')).toHaveAttribute('data-wx', 'rain');
  // Rain at the spot falls across the whole card.
  await expect(card.locator('.tds-fx.rain s')).toHaveCount(8);
  expect(await card.locator('.tds-fx.rain s').first().evaluate(e => getComputedStyle(e).animationName)).toBe('fav-rain');
  await expect(card.locator('.fav-card-live')).toContainText('17-21 kn');   // the live number is untouched
  await seedCode(0);    // clear sky: the sign follows the hour
  await expect(card.locator('.fav-wx .wxa')).toHaveAttribute('data-wx', 'sun');
  await expect(card.locator('.tds-fx')).toHaveCount(0);   // the rain stops with it
  await seedCode(73);   // snow
  await expect(card.locator('.tds-fx.snow s')).toHaveCount(7);
  await seedCode(95);   // storm
  await expect(card.locator('.tds-fx.storm')).toHaveCount(1);
  await seedCode(0);
  await expect(card.locator('.fav-wx')).toHaveCount(1);
  await seedCode(61);
  await seedCode(null);
  await expect(card.locator('.fav-wx')).toHaveCount(0);
  await expect(card.locator('.tds-fx')).toHaveCount(0);
});

test('fine weather shows on the whole card: sun by day, clouds that drift', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  await render(page);
  const card = page.locator('.fav-card').first();
  const seed = (code: number, day: number) => page.evaluate(([code, day]: any) => {
    const t = new Date().toISOString().slice(0, 13);
    chipBestCache['51.3627,3.3062|'] = { days10: [], hrs: { utc: 0, h: [{ t, kn: 12, dir: 250, code, day }] } };
    favRefreshWind();
  }, [code, day]);

  await seed(0, 1);   // clear sky, daytime
  await expect(card.locator('.fav-sky.sun .fs-sun')).toHaveCount(1);
  await expect(card.locator('.fav-sky .fs-cloud')).toHaveCount(0);
  expect(await card.locator('.fs-sun').evaluate(e => getComputedStyle(e).animationName)).toBe('fs-glow');

  await seed(2, 1);   // a few clouds: the sun stays, two clouds drift
  await expect(card.locator('.fav-sky.mix .fs-sun')).toHaveCount(1);
  await expect(card.locator('.fav-sky.mix .fs-cloud')).toHaveCount(1);
  expect(await card.locator('.fs-cloud').first().evaluate(e => getComputedStyle(e).animationName)).toBe('fs-drift');

  await seed(3, 1);   // overcast: clouds only
  await expect(card.locator('.fav-sky.cloud .fs-cloud')).toHaveCount(2);
  await expect(card.locator('.fs-sun')).toHaveCount(0);

  await seed(0, 0);   // clear night: no sun
  await expect(card.locator('.fav-sky')).toHaveCount(0);
  await seed(2, 0);   // a few clouds at night: clouds, no sun
  await expect(card.locator('.fs-cloud')).toHaveCount(1);
  await expect(card.locator('.fs-sun')).toHaveCount(0);

  await seed(61, 1);  // rain replaces the fine-weather sky
  await expect(card.locator('.fav-sky')).toHaveCount(0);
  await expect(card.locator('.tds-fx.rain')).toHaveCount(1);

  // Rain, like the sun and the clouds, stays on the right half of the card.
  const half = async (sel: string) => card.evaluate((c, sel) => {
    const r = c.getBoundingClientRect(), f = c.querySelector(sel)!.getBoundingClientRect();
    return [(f.left - r.left) / r.width, (r.right - f.right) / r.width];
  }, sel);
  const [rl, rr] = await half('.tds-fx');
  expect(rl).toBeGreaterThan(0.4); expect(rr).toBeLessThan(0.02);
  await seed(2, 1);
  const [sl, sr] = await half('.fav-sky');
  expect(sl).toBeGreaterThan(0.4); expect(sr).toBeLessThan(0.02);
  // The sun's rays stand still.
  expect(await card.locator('.fs-sun').evaluate(e => getComputedStyle(e, '::before').animationName)).toBe('none');
  // The gusts stay on the right half too, so they never cross the spot name.
  await page.evaluate(() => { (window as any)._rwsNearest = async () => ({ speedKn: 32, dirDeg: 270, gustKn: 36, stationName: 'x', distanceKm: 1, ageMin: 1, viewerUrl: 'x' }); return (document.querySelector('.fav-card') as any)._refreshWind(); });
  const [wl, wr] = await half('.fav-wind');
  expect(wl).toBeGreaterThan(0.4); expect(wr).toBeLessThan(0.02);
});

test('the kept forecast hours know day from night', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  const flags = await page.evaluate(() => {
    const d = new Date(Date.now()).toISOString().slice(0, 10);
    const wx = { utc_offset_seconds: 0, daily: { time: [d], sunrise: [d + 'T08:00'], sunset: [d + 'T17:00'] },
      hourly: { time: [] as string[], windspeed_10m: [] as number[], winddirection_10m: [] as number[], weather_code: [] as number[] } };
    for (let h = 0; h < 24; h++) { wx.hourly.time.push(`${d}T${String(h).padStart(2, '0')}:00`); wx.hourly.windspeed_10m.push(5); wx.hourly.winddirection_10m.push(200); wx.hourly.weather_code.push(0); }
    const all: Record<string, number> = {};
    // _fxHours keeps hours from "now" on; read every hour by moving the clock.
    const real = Date.now;
    try { (Date as any).now = () => new Date(d + 'T00:30:00Z').getTime(); _fxHours(wx).h.forEach((x: any) => { all[x.t.slice(11)] = x.day; }); }
    finally { (Date as any).now = real; }
    return all;
  });
  expect(flags['07']).toBe(0);
  expect(flags['08']).toBe(1);
  expect(flags['17']).toBe(1);
  expect(flags['18']).toBe(0);
});

test('the card says where the wind is heading in the next three hours', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  const live = { speedKn: 18, dirDeg: 270, gustKn: 18, stationName: 'Cadzand wind', distanceKm: 5.4, ageMin: 3, viewerUrl: 'x' };
  await render(page, { live });
  const card = page.locator('.fav-card').first();
  const line = card.locator('.fav-card-live');
  const trend = line.locator('.fav-trend');
  // A gust equal to the mean adds nothing to the line.
  await expect(line).toContainText('18 kn → 270°');
  await expect(trend).toBeHidden();

  // [forecast m/s for now, +1h, +2h, +3h, +4h] -> expected trend text (or none)
  const cases: [number[], string | null][] = [
    [[9, 10, 14, 11, 20], '▲ 27 kn'],   // 17 -> 27 kn at +2h; +4h is outside the window
    [[9, 10, 10.5, 9.5, 20], null],      // moves by 3 kn at most: nothing said
    [[12, 10, 6, 8, 2], '▼ 12 kn'],     // 23 -> 12 kn at +2h
  ];
  for (const [ms, want] of cases) {
    await page.evaluate((ms: number[]) => {
      const wx = { utc_offset_seconds: 3600, hourly: { time: [] as string[], windspeed_10m: [] as number[], winddirection_10m: [] as number[] } };
      const base = Date.now() + 3600 * 1000;
      for (let i = 0; i < 50; i++) {
        wx.hourly.time.push(new Date(base + i * 3600 * 1000).toISOString().slice(0, 13) + ':00');
        wx.hourly.windspeed_10m.push(ms[i] ?? ms[ms.length - 1]);
        wx.hourly.winddirection_10m.push(250);
      }
      chipBestCache['51.3627,3.3062|'] = { days10: [], hrs: _fxHours(wx) };
      (document.querySelector('.fav-card') as any)._forecastWind();
    }, ms);
    if (want) {
      await expect(trend).toHaveText(new RegExp('^' + want + ' \\d{1,2}h$'));
      if (want.startsWith('▲')) await expect(trend).toHaveClass(/is-up/); else await expect(trend).not.toHaveClass(/is-up/);
    } else await expect(trend).toBeHidden();
  }
});

test('wind from a direction the spot does not work in: grey turbine, red direction, no gusts', async ({ gotoApp, page }) => {
  await gotoApp('signedIn');
  // Riverwoods works in N, NE, W and NW. 107 degrees is none of them.
  const live = (dir: number | null) => ({ speedKn: 23, dirDeg: dir, gustKn: 27, stationName: 'Cadzand wind', distanceKm: 5.4, ageMin: 3, viewerUrl: 'x' });
  const card = page.locator('.fav-card').first();
  const line = card.locator('.fav-card-live');

  await render(page, { live: live(107) });
  await expect(line).toContainText('23-27 kn ← 107° ✕');
  await expect(line.locator('.fav-dir')).toHaveClass(/is-off/);
  await expect(card).toHaveClass(/is-offdir/);
  await expect(card).not.toHaveClass(/is-windy/);
  await expect(card.locator('.fav-wind')).toHaveCount(0);
  // The turbine still turns at the wind's pace: it says how strong, not that it is on.
  const turb = card.locator('.fav-turb');
  await expect(turb).not.toHaveClass(/is-still/);
  expect(await turb.locator('svg').evaluate(e => getComputedStyle(e).animationName)).toBe('fav-turb');
  const grey = await turb.evaluate(e => getComputedStyle(e).color);

  // The same wind from the west suits the spot: gusts, level colour, no cross.
  await render(page, { live: live(270) });
  await expect(line).toContainText('23-27 kn → 270°');
  await expect(line).not.toContainText('✕');
  await expect(card).not.toHaveClass(/is-offdir/);
  await expect(card).toHaveClass(/is-windy-2/);
  expect(await turb.evaluate(e => getComputedStyle(e).color)).not.toBe(grey);

  // The rule follows the wind without a reload, and an unknown direction claims nothing.
  await page.evaluate(() => { (window as any)._rwsNearest = async () => ({ speedKn: 23, dirDeg: 180, gustKn: 23, stationName: 'x', distanceKm: 1, ageMin: 1, viewerUrl: 'x' }); return (document.querySelector('.fav-card') as any)._refreshWind(); });
  await expect(card).toHaveClass(/is-offdir/);
  await expect(card.locator('.fav-wind')).toHaveCount(0);
  await render(page, { live: live(null) });
  await expect(card).not.toHaveClass(/is-offdir/);
  await expect(card).toHaveClass(/is-windy-2/);
});
