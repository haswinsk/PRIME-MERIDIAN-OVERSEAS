import { test, expect } from '@playwright/test';
import { MathUtils, PerspectiveCamera, Vector3 } from 'three';

test.beforeEach(async ({ page }) => {
  await page.route('**/intro/manifest.json', route => route.fulfill({ json: { frames: [] } }));
});

test('homepage, globe selection, and country details', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your Journey Begins Here.' })).toBeVisible();
  await expect(page.locator('.brand-mark').first()).toHaveAttribute('src', '/meridian-logo.png');
  await expect(page.locator('.brand-mark').first()).toHaveJSProperty('naturalWidth', 107);
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByText('Admin Login')).toHaveCount(0);
  await expect(page.locator('.services-grid .service-link')).toHaveCount(1);
  await page.getByRole('link', { name: 'Explore Destinations', exact: true }).click();
  await expect(page).toHaveURL(/#explore$/);
  await expect(page.getByRole('heading', { name: 'Where will your journey take you?' })).toBeVisible();
  await expect(page.getByText('Explore destinations. Discover your possibilities.')).toBeVisible();
  await page.getByRole('button', { name: /Canada/ }).click();
  await expect(page.getByRole('heading', { name: 'Canada', level: 3 }).first()).toBeVisible();
  await expect(page.locator('.destination-photo-image.is-current')).toHaveAttribute('src', '/images/canada.webp');
  await expect(page.locator('.globe-visa-list a')).toHaveCount(1);
  await page.getByRole('button', { name: 'All destinations', exact: true }).click();
  await page.getByRole('button', { name: /France/ }).click();
  await expect(page.locator('.destination-photo-image.is-current')).toHaveAttribute('src', '/images/france.webp');
  await page.getByRole('button', { name: 'All destinations', exact: true }).click();
  await page.getByRole('button', { name: /Canada/ }).click();
  await expect(page.getByRole('button', { name: 'Reset globe view' })).toBeVisible({ timeout: 30000 });
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await page.getByRole('link', { name: 'Explore Tourist Visa', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Canada', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Tourist visa' }).click();
  await expect(page.getByRole('heading', { name: 'Tourist visa guidance' })).toBeVisible();
  await expect(page.getByText(/We do not publish unverified timelines/)).toBeVisible();
  await page.getByRole('link', { name: 'Get Tourist Visa Assistance' }).first().click();
  await expect(page.getByLabel('Destination country')).toHaveValue('canada');
  await expect(page.getByLabel('Visa category')).toHaveValue('tourist');
  expect(errors).toEqual([]);
});

test('popular destinations are curated, searchable, filterable, and responsive', async ({ page }) => {
  await page.goto('/');
  const section = page.locator('.destinations-section');
  const cards = section.locator('.country-tile');
  const expectedSlugs = [
    'thailand', 'singapore', 'malaysia', 'vietnam', 'indonesia', 'sri-lanka',
    'united-kingdom', 'france', 'switzerland', 'italy', 'greece', 'norway',
    'united-states', 'canada', 'australia',
  ];

  await expect(cards).toHaveCount(15);
  expect(await cards.evaluateAll(items => items.map(item => (item as HTMLAnchorElement).pathname.split('/').pop()))).toEqual(expectedSlugs);
  expect(await cards.locator('img').evaluateAll(images => new Set(images.map(image => (image as HTMLImageElement).src)).size)).toBe(15);
  await expect(section.getByRole('link', { name: 'View All Destinations' })).toHaveAttribute('href', '/countries');
  await section.scrollIntoViewIfNeeded();
  await expect.poll(() => cards.first().locator('img').evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);

  const search = section.getByRole('searchbox', { name: 'Search destinations' });
  await search.fill('Vietnam');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toHaveAttribute('href', '/countries/vietnam');
  await search.fill('no matching country');
  await expect(section.getByText('No destinations match this selection.')).toBeVisible();
  await search.fill('');

  await section.getByRole('button', { name: 'Asia', exact: true }).click();
  await expect(cards).toHaveCount(6);
  await section.getByRole('button', { name: 'Europe', exact: true }).click();
  await expect(cards).toHaveCount(6);
  await section.getByRole('button', { name: 'Other Destinations', exact: true }).click();
  await expect(cards).toHaveCount(3);
  await section.getByRole('button', { name: 'All Destinations', exact: true }).click();
  await expect(cards).toHaveCount(15);

  for (const [width, expectedColumns] of [[320, 2], [375, 2], [768, 2], [1024, 2], [1440, 4]]) {
    await page.setViewportSize({ width, height: 900 });
    const grid = section.locator('.country-tiles');
    const columns = await grid.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length);
    expect(columns).toBe(expectedColumns);
    const titleOverflow = await grid.locator('.tile-copy h3').evaluateAll(titles => titles.filter(title => title.scrollWidth > title.clientWidth + 1).map(title => title.textContent));
    expect(titleOverflow).toEqual([]);
  }
});

test('Explore Countries opens a responsive interactive travel journal', async ({ page }) => {
  await page.goto('/countries');
  await expect(page.getByRole('heading', { name: 'Where will your journey take you?' })).toBeVisible();
  await expect(page.getByText('Choose a destination and open a new chapter in your travel journal.')).toBeVisible();
  await expect(page.locator('.travel-book')).toHaveAttribute('data-state', 'closed');
  await expect(page.locator('.globe-view, .globe-canvas canvas')).toHaveCount(0);

  const search = page.getByRole('searchbox', { name: 'Search destinations' });
  const results = page.locator('.travel-country-row');
  await expect(results).toHaveCount(15);
  await expect(results.filter({ hasText: 'United Arab Emirates' })).toHaveCount(0);
  await expect(results.first()).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Open travel journal' })).toBeEnabled();
  await search.fill('Vietnam');
  await expect(results).toHaveCount(1);
  await expect(page).toHaveURL(/q=Vietnam/);
  const openingTiming = page.evaluate(() => new Promise<{ visibleDuringOpening: boolean; gap: number }>(resolve => {
    const book = document.querySelector<HTMLElement>('.travel-book');
    if (!book) {
      resolve({ visibleDuringOpening: false, gap: 0 });
      return;
    }
    let photoShownAt: number | null = null;
    let observer: MutationObserver;
    const finish = (result: { visibleDuringOpening: boolean; gap: number }) => {
      window.clearTimeout(timeout);
      observer.disconnect();
      resolve(result);
    };
    const timeout = window.setTimeout(() => finish({ visibleDuringOpening: false, gap: 0 }), 5000);
    observer = new MutationObserver(() => {
      if (photoShownAt === null && book.dataset.motion === 'opening' && book.dataset.photoVisible === 'true') photoShownAt = performance.now();
      if (photoShownAt !== null && book.dataset.motion === 'idle') finish({ visibleDuringOpening: true, gap: performance.now() - photoShownAt });
    });
    observer.observe(book, { attributes: true, attributeFilter: ['data-motion', 'data-photo-visible'] });
  }));
  await results.first().click();
  const book = page.locator('.travel-book');
  await expect(book).toHaveAttribute('data-state', 'open');
  const opening = await openingTiming;
  expect(opening.visibleDuringOpening).toBe(true);
  expect(opening.gap).toBeGreaterThanOrEqual(450);
  await expect(page.locator('.travel-book-photograph img')).toBeVisible();
  await expect(book).toHaveAttribute('data-motion', 'idle');
  await expect(page.locator('.travel-book-information h2')).toHaveText('Vietnam');
  await expect(page.locator('.travel-book-photograph img')).toHaveAttribute('alt', /Vietnam/);
  await expect(page.locator('.travel-book-photograph img')).toBeVisible();
  await expect(page.getByText('Tourist visa overview')).toBeVisible();
  await expect(page.getByText('Requirements to review')).toBeVisible();
  await expect(page.getByText(/No verified estimate is published/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Explore Tourist Visa', exact: true })).toHaveAttribute('href', '/countries/vietnam?visa=tourist');
  await expect(page.locator('.travel-country-row[aria-pressed="true"]')).toContainText('Vietnam');

  await expect(book).toHaveAttribute('data-motion', 'idle');
  await results.first().click();
  await expect(book).toHaveAttribute('data-motion', 'idle');
  await search.fill('');
  await expect(results).toHaveCount(15);
  await results.filter({ hasText: 'United Kingdom' }).click();
  await expect(book).toHaveAttribute('data-motion', 'turning');
  await expect(page.locator('.travel-book-information h2')).toHaveText('Vietnam');
  await expect(page.locator('.travel-book-photograph img')).toHaveAttribute('src', '/images/united-kingdom.webp');
  await expect(page.locator('.travel-page-turn-leaf')).toHaveCount(1);
  await expect(book).toHaveAttribute('data-motion', 'idle');
  await expect(page.locator('.travel-book-information h2')).toHaveText('United Kingdom');
  const informationOverflow = await page.locator('.travel-book-information').evaluate(element => ({
    clipped: element.scrollHeight > element.clientHeight,
    overflow: getComputedStyle(element).overflowY,
  }));
  expect(informationOverflow).toEqual({ clipped: false, overflow: 'visible' });

  const nextCountry = (await results.nth(1).locator('.travel-country-copy strong').innerText()).replace(/\s+/g, ' ').trim();
  await results.first().click();
  await expect(book).toHaveAttribute('data-motion', 'turning');
  await expect(page.locator('.travel-page-turn-leaf')).toHaveCount(1);
  await expect(page.locator('.travel-book-information h2')).toHaveText((await results.first().locator('.travel-country-copy strong').innerText()).replace(/\s+/g, ' ').trim());
  await page.getByRole('button', { name: 'Next destination' }).click();
  await expect(page.locator('.travel-book-information h2')).toHaveText(nextCountry);
  await page.getByRole('button', { name: 'Previous destination' }).click();
  await expect(page.locator('.travel-book-information h2')).toHaveText((await results.first().locator('.travel-country-copy strong').innerText()).replace(/\s+/g, ' ').trim());

  const currentCountry = await page.locator('.travel-book-information h2').innerText();
  await page.getByRole('button', { name: 'Europe', exact: true }).click();
  await expect(results).toHaveCount(6);
  await expect(page.locator('.travel-book-information h2')).toHaveText(currentCountry);
  await page.getByRole('button', { name: 'Middle East', exact: true }).click();
  await expect(results).toHaveCount(0);
  await expect(page.locator('.travel-book-information h2')).toHaveText(currentCountry);
  await page.getByRole('button', { name: 'All Destinations', exact: true }).click();
  await expect(results).toHaveCount(15);
  await expect(page.locator('.travel-book-information h2')).toHaveText(currentCountry);

  await page.getByRole('button', { name: 'Back to cover' }).click();
  await expect(book).toHaveAttribute('data-state', 'closed');
  await expect(book).toHaveAttribute('data-motion', 'idle');
  await expect(page.locator('.travel-book-cover')).toBeVisible();

  for (const [width, columns] of [[320, 1], [390, 1], [768, 1], [1024, 1], [1106, 2], [1440, 2]]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = page.locator('.travel-book-layout');
    expect(await layout.evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(columns);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    if (width === 1440) {
      await expect.poll(() => page.locator('.travel-book-cover').evaluate(element => Math.round(element.getBoundingClientRect().width))).toBe(340);
    } else if (width === 768 || width === 1024) {
      await expect.poll(() => page.locator('.travel-book-cover').evaluate(element => Math.round(element.getBoundingClientRect().width))).toBeGreaterThanOrEqual(285);
    } else if (width === 390) {
      await expect.poll(() => page.locator('.travel-book-cover').evaluate(element => Math.round(element.getBoundingClientRect().width))).toBeGreaterThanOrEqual(220);
      await expect.poll(() => page.locator('.travel-book-cover').evaluate(element => Math.round(element.getBoundingClientRect().width))).toBeLessThanOrEqual(250);
    }
    const coverSize = await page.locator('.travel-book-cover').evaluate(element => {
      const { width: coverWidth, height: coverHeight } = element.getBoundingClientRect();
      return { width: Math.round(coverWidth), height: Math.round(coverHeight) };
    });
    if (width === 1440) {
      expect(coverSize.width).toBeGreaterThanOrEqual(300);
      expect(coverSize.width).toBeLessThanOrEqual(340);
      expect(coverSize.height).toBeGreaterThanOrEqual(440);
      expect(coverSize.height).toBeLessThanOrEqual(500);
    } else if (width === 768 || width === 1024) {
      expect(coverSize.width).toBeGreaterThanOrEqual(285);
      expect(coverSize.width).toBeLessThanOrEqual(310);
      expect(coverSize.height).toBeGreaterThanOrEqual(430);
      expect(coverSize.height).toBeLessThanOrEqual(460);
    } else if (width === 390) {
      expect(coverSize.width).toBeGreaterThanOrEqual(220);
      expect(coverSize.width).toBeLessThanOrEqual(250);
      expect(coverSize.height).toBeLessThan(350);
    }
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await results.first().click();
  await expect(page.locator('.travel-book-information h2')).toHaveText((await results.first().locator('.travel-country-copy strong').innerText()).replace(/\s+/g, ' ').trim());
  await expect.poll(() => page.evaluate(() => {
    const photo = document.querySelector('.travel-book-photograph');
    const information = document.querySelector('.travel-book-information');
    return !!photo && !!information && photo.getBoundingClientRect().top < information.getBoundingClientRect().top;
  })).toBe(true);
  const mobileLayout = await page.evaluate(() => {
    const selector = document.querySelector('.travel-book-selector')!.getBoundingClientRect();
    const stage = document.querySelector('.travel-book-stage')!.getBoundingClientRect();
    const photo = document.querySelector('.travel-book-photograph')!.getBoundingClientRect();
    const informationElement = document.querySelector('.travel-book-information')!;
    const information = informationElement.getBoundingClientRect();
    return {
      selectorBeforeStage: selector.top < stage.top,
      photoBeforeInformation: photo.top < information.top,
      informationFits: informationElement.scrollHeight <= informationElement.clientHeight,
      noHorizontalOverflow: document.documentElement.scrollWidth <= window.innerWidth,
    };
  });
  expect(mobileLayout.selectorBeforeStage).toBe(true);
  expect(mobileLayout.photoBeforeInformation).toBe(true);
  expect(mobileLayout.informationFits).toBe(true);
  expect(mobileLayout.noHorizontalOverflow).toBe(true);
});

test('homepage hero stays responsive at target viewport widths', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your Journey Begins Here.' })).toBeVisible();
  for (const [width, height] of [[320,740],[375,812],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1440,900],[1920,1080]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(
      () => page.locator('.primary-nav').evaluate(nav => getComputedStyle(nav).visibility),
      { message: `Primary navigation visibility did not settle at ${width}px` },
    ).toBe(width <= 767 ? 'hidden' : 'visible');
    const metrics = await page.evaluate(() => {
      const hero = document.querySelector('.hero');
      const header = document.querySelector('.site-header');
      const title = hero?.querySelector('.hero-title');
      const copy = hero?.querySelector('.hero-copy');
      const scroll = hero?.querySelector('.hero-scroll');
      const buttons = [...(hero?.querySelectorAll<HTMLElement>('.hero-actions .button') ?? [])].map(button => {
        const { left, right, top, bottom, height } = button.getBoundingClientRect();
        return { left, right, top, bottom, height };
      });
      const video = hero?.querySelector('video');
      const nav = header?.querySelector('.primary-nav');
      const menu = header?.querySelector('.menu-toggle');
      const brand = header?.querySelector('.brand-type');
      const track = header?.querySelector('.track-link');
      const brandBox = brand?.getBoundingClientRect();
      const navBox = nav?.getBoundingClientRect();
      const trackBox = track?.getBoundingClientRect();
      const copyBox = copy?.getBoundingClientRect();
      const scrollBox = scroll?.getBoundingClientRect();
      return {
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        titleFits: !!title && title.scrollWidth <= title.clientWidth + 1,
        buttons,
        scrollOverlapsCopy: !!copyBox && !!scrollBox && scrollBox.top < copyBox.bottom && scrollBox.bottom > copyBox.top,
        videoFit: video ? getComputedStyle(video).objectFit : '',
        navVisibility: nav ? getComputedStyle(nav).visibility : '',
        menuDisplay: menu ? getComputedStyle(menu).display : '',
        headerAligned: !!brandBox && !!navBox && !!trackBox && brandBox.right <= navBox.left && navBox.right <= trackBox.left,
      };
    });
    expect(metrics.document).toBeLessThanOrEqual(metrics.viewport);
    expect(metrics.titleFits).toBe(true);
    expect(metrics.scrollOverlapsCopy).toBe(false);
    expect(metrics.videoFit).toBe('cover');
    expect(metrics.buttons).toHaveLength(2);
    expect(metrics.buttons.every(button => button.height >= 44 && button.left >= 0 && button.right <= metrics.viewport)).toBe(true);
    if (width <= 767) {
      expect(metrics.menuDisplay).not.toBe('none');
      expect(metrics.navVisibility).toBe('hidden');
      expect(metrics.buttons[0].top).toBeLessThan(metrics.buttons[1].top);
    } else {
      expect(metrics.menuDisplay).toBe('none');
      expect(metrics.navVisibility).toBe('visible');
      expect(metrics.headerAligned).toBe(true);
      expect(metrics.buttons[0].top).toBe(metrics.buttons[1].top);
    }
  }
});

test('clicking a geographic polygon selects the country without a marker hit', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('link', { name: 'Explore Destinations', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Reset globe view' })).toBeVisible({ timeout: 30000 });
  const canvas = page.locator('.globe-canvas canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Globe canvas did not render.');
  const point = (degreesLat: number, degreesLon: number, radius: number) => {
    const lat = MathUtils.degToRad(degreesLat), lon = MathUtils.degToRad(degreesLon);
    return new Vector3(radius * Math.cos(lat) * Math.cos(lon), radius * Math.sin(lat), -radius * Math.cos(lat) * Math.sin(lon));
  };
  const camera = new PerspectiveCamera(44, box.width / box.height, .1, 100);
  camera.position.copy(point(31, -30, 5.75));
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);
  const target = point(47.8, -1.75, 1.5).project(camera);
  await expect(async () => {
    await page.mouse.click(box.x + (1 + target.x) * box.width / 2, box.y + (1 - target.y) * box.height / 2);
    await expect(page.locator('.destination-detail').getByRole('heading', { name: 'France' })).toBeVisible({ timeout: 900 });
  }).toPass({ timeout: 9000 });
});

test('mobile navigation, travel-book selection, and missing-sequence behavior', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your Journey Begins Here.' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Track Application' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Login' })).toBeVisible();
  await page.getByRole('link', { name: 'Explore Countries', exact: true }).click();
  await expect(page).toHaveURL(/\/countries$/);
  const coverHeight = await page.locator('.travel-book-cover').evaluate(element => element.getBoundingClientRect().height);
  expect(coverHeight).toBeLessThan(350);
  await page.locator('.travel-country-row').filter({ hasText: 'France' }).click();
  await expect(page.locator('.travel-book')).toHaveAttribute('data-state', 'open');
  await expect(page.locator('.travel-book-information h2')).toHaveText('France');
  await expect(page.locator('.travel-book')).toHaveAttribute('data-motion', 'idle');
  await page.locator('.travel-country-row').filter({ hasText: 'Canada' }).click();
  await expect(page.locator('.travel-book')).toHaveAttribute('data-motion', 'turning');
  await expect(page.locator('.travel-book-information h2')).toHaveText('Canada');
  await expect(page.locator('.travel-book')).toHaveAttribute('data-motion', 'idle');
  await page.getByRole('button', { name: 'Back to cover' }).click();
  await expect(page.locator('.travel-book')).toHaveAttribute('data-state', 'closed');
  await expect(page.locator('.travel-book')).toHaveAttribute('data-motion', 'idle');
  await expect(page.getByRole('button', { name: 'Open travel journal' })).toBeEnabled();
  await page.getByRole('button', { name: 'Open travel journal' }).click();
  await expect(page.locator('.travel-book-information h2')).toHaveText('Canada');
  await page.getByRole('button', { name: 'Replay intro' }).click();
  await expect(page.getByRole('dialog', { name: 'Cinematic introduction' })).toBeVisible();
  await expect(page.getByText('The cinematic introduction is not available yet.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
});

test('signed-in header shows the account name and supports logout on desktop and mobile', async ({ page }) => {
  let authenticated = true;
  await page.route('**/auth/session', route => authenticated
    ? route.fulfill({ status: 200, json: { _id: '64b000000000000000000001', name: 'Jordan Traveler', email: 'jordan@example.com', role: 'customer', active: true } })
    : route.fulfill({ status: 401, json: { message: 'Sign in to continue.' } }));
  await page.route('**/auth/logout', route => {
    authenticated = false;
    return route.fulfill({ status: 204 });
  });
  await page.goto('/');
  const header = page.getByRole('banner');
  await expect(header.getByRole('link', { name: 'Jordan Traveler' })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Log out' })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Open menu' }).click();
  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(navigation.getByRole('link', { name: 'Jordan Traveler' })).toBeVisible();
  await expect(navigation.getByRole('button', { name: 'Log out' })).toBeVisible();
  await navigation.getByRole('button', { name: 'Log out' }).click();

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(navigation.getByRole('link', { name: 'Login' })).toBeVisible();
  await expect(navigation.getByRole('link', { name: 'Jordan Traveler' })).toHaveCount(0);
});

test('form validation, accessible globe fallback, and reduced motion', async ({ page }) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = (function (this: HTMLCanvasElement, context: string, options?: unknown) {
      if (context.startsWith('webgl')) return null;
      return Reflect.apply(getContext, this, [context, options]);
    }) as typeof getContext;
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('link', { name: 'Explore Destinations', exact: true }).click();
  await expect(page.getByText('Use the destination list to explore')).toBeVisible();
  await page.getByRole('button', { name: /Australia/ }).click();
  await expect(page.getByRole('link', { name: 'Explore Tourist Visa', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Replay intro' }).click();
  await expect(page.getByText(/paused because reduced motion is enabled/)).toBeVisible();
  await page.getByRole('button', { name: 'Continue to website' }).click();
  await page.goto('/contact');
  await page.getByRole('button', { name: 'Send Enquiry' }).click();
  await expect(page.getByText('Enter your full name.')).toBeVisible();
  await expect(page.getByText('Enter a valid email address.')).toBeVisible();
  await expect(page.getByLabel('Mobile number (with country code)')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Nationality')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Destination country')).toHaveAttribute('aria-invalid', 'true');
});

async function completeEnquiry(page: import('@playwright/test').Page) {
  await page.getByLabel('Full name').fill('Jordan Traveler');
  await page.getByLabel('Email address').fill('jordan@example.com');
  await page.getByLabel('Mobile number (with country code)').fill('+14165550123');
  await page.getByLabel('Nationality').fill('Canadian');
  await page.getByLabel('Current country').fill('Canada');
  await page.getByLabel('Destination country').selectOption('canada');
  await page.getByLabel('Travel purpose').selectOption('Holiday or family visit');
  await page.getByLabel('Message (optional)').fill('Please help with my summer trip.');
  await page.getByRole('checkbox').check();
}

test('guest enquiry requires login, retains the draft, and submits after authentication', async ({ page }) => {
  let enquiryBody: Record<string, unknown> | undefined;
  await page.route('**/auth/session', route => route.fulfill({ status: 401, json: { message: 'Sign in to continue.' } }));
  await page.route('**/auth/login', route => route.fulfill({
    status: 200,
    json: { _id: '64b000000000000000000001', name: 'Jordan Traveler', email: 'jordan@example.com', role: 'customer', active: true },
  }));
  await page.route('**/public/enquiries', async route => {
    enquiryBody = route.request().postDataJSON();
    await route.fulfill({ status: 201, json: { reference: 'PMO-E-0123456789ABCDEF' } });
  });
  await page.goto('/contact');
  await completeEnquiry(page);
  await page.getByRole('button', { name: 'Send Enquiry' }).click();

  const dialog = page.getByRole('dialog', { name: /welcome back/i });
  await expect(dialog).toBeVisible();
  const centerOffset = await dialog.evaluate(element => {
    const bounds = element.getBoundingClientRect();
    return {
      x: Math.abs(bounds.left + bounds.width / 2 - window.innerWidth / 2),
      y: Math.abs(bounds.top + bounds.height / 2 - window.innerHeight / 2),
    };
  });
  expect(centerOffset.x).toBeLessThanOrEqual(1);
  expect(centerOffset.y).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileCenterOffset = await dialog.evaluate(element => {
    const bounds = element.getBoundingClientRect();
    return {
      x: Math.abs(bounds.left + bounds.width / 2 - window.innerWidth / 2),
      y: Math.abs(bounds.top + bounds.height / 2 - window.innerHeight / 2),
    };
  });
  expect(mobileCenterOffset.x).toBeLessThanOrEqual(1);
  expect(mobileCenterOffset.y).toBeLessThanOrEqual(1);
  await expect(dialog.getByText('Please log in to continue submitting your enquiry.')).toBeVisible();
  await expect(page.getByLabel('Message (optional)')).toHaveValue('Please help with my summer trip.');
  await expect(dialog.getByRole('link', { name: 'Forgot password?' })).toBeVisible();
  await dialog.getByLabel('Email address').fill('jordan@example.com');
  await dialog.getByLabel('Password').fill('customer-password');
  await dialog.getByRole('button', { name: 'Sign in' }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText("You're logged in. Your enquiry details are ready for submission.")).toBeVisible();
  await expect(page.getByLabel('Full name')).toHaveValue('Jordan Traveler');
  await expect(page.getByLabel('Message (optional)')).toHaveValue('Please help with my summer trip.');
  expect(enquiryBody).toBeUndefined();
  await page.getByRole('button', { name: 'Send Enquiry' }).click();
  await expect(page.getByText('PMO-E-0123456789ABCDEF')).toBeVisible();
  expect(enquiryBody).toMatchObject({ fullName: 'Jordan Traveler', email: 'jordan@example.com', message: 'Please help with my summer trip.' });
  expect(await page.evaluate(() => sessionStorage.getItem('pmo-enquiry-draft'))).toBeNull();
});

test('failed login and closing the enquiry login dialog keep the saved draft through refresh', async ({ page }) => {
  await page.route('**/auth/session', route => route.fulfill({ status: 401, json: { message: 'Sign in to continue.' } }));
  await page.route('**/auth/login', route => route.fulfill({ status: 401, json: { message: 'The email or password is incorrect.' } }));
  await page.goto('/contact');
  await completeEnquiry(page);
  await page.getByRole('button', { name: 'Send Enquiry' }).click();
  const dialog = page.getByRole('dialog', { name: /welcome back/i });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Email address').fill('jordan@example.com');
  await dialog.getByLabel('Password').fill('incorrect-password');
  await dialog.getByRole('button', { name: 'Sign in' }).click();
  await expect(dialog.getByRole('alert')).toContainText('incorrect');
  await expect(page.getByLabel('Message (optional)')).toHaveValue('Please help with my summer trip.');
  await dialog.getByRole('button', { name: 'Close sign-in dialog' }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByLabel('Full name')).toHaveValue('Jordan Traveler');
  await expect(page.getByLabel('Message (optional)')).toHaveValue('Please help with my summer trip.');
  await page.getByRole('button', { name: 'Send Enquiry' }).click();
  await expect(page.getByRole('dialog', { name: /welcome back/i })).toBeVisible();
  await expect(page.getByLabel('Full name')).toHaveValue('Jordan Traveler');
  await expect(page.getByLabel('Message (optional)')).toHaveValue('Please help with my summer trip.');
  await page.reload();
  await expect(page.getByRole('dialog', { name: /welcome back/i })).toBeVisible();
  await expect(page.getByLabel('Message (optional)')).toHaveValue('Please help with my summer trip.');
  await page.getByRole('dialog').getByRole('button', { name: 'Close sign-in dialog' }).click();
  await expect(page.getByLabel('Message (optional)')).toHaveValue('Please help with my summer trip.');
});

test('authenticated customer can submit an enquiry without a login dialog', async ({ page }) => {
  let submissions = 0;
  await page.route('**/auth/session', route => route.fulfill({
    status: 200,
    json: { _id: '64b000000000000000000001', name: 'Jordan Traveler', email: 'jordan@example.com', role: 'customer', active: true },
  }));
  await page.route('**/public/enquiries', route => {
    submissions++;
    return route.fulfill(submissions === 1
      ? { status: 503, json: { message: 'Please retry.' } }
      : { status: 201, json: { reference: 'PMO-E-0123456789ABCDEF' } });
  });
  await page.goto('/contact');
  await completeEnquiry(page);
  await page.getByRole('button', { name: 'Send Enquiry' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('alert')).toContainText('Please retry.');
  await expect(page.getByLabel('Message (optional)')).toHaveValue('Please help with my summer trip.');
  await page.getByRole('button', { name: 'Send Enquiry' }).click();
  await expect(page.getByText('PMO-E-0123456789ABCDEF')).toBeVisible();
  expect(submissions).toBe(2);
});

test('consultation form stays within the viewport and pages expose route metadata', async ({ page }) => {
  await page.goto('/contact');
  for (const [width, height] of [[320,740],[375,812],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1440,900],[1920,1080]]) {
    await page.setViewportSize({ width, height });
    const form = page.getByRole('form', { name: 'Visa consultation enquiry' });
    const formBox = await form.boundingBox();
    const buttonBox = await form.getByRole('button', { name: 'Send Enquiry' }).boundingBox();
    const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(formBox).not.toBeNull();
    expect(buttonBox).not.toBeNull();
    expect(documentWidth).toBeLessThanOrEqual(width);
    expect(formBox!.x + formBox!.width).toBeLessThanOrEqual(width);
    expect(buttonBox!.x + buttonBox!.width).toBeLessThanOrEqual(width);
    expect(buttonBox!.height).toBeGreaterThanOrEqual(44);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const trackButton = await page.locator('.track-link').boundingBox();
  const loginButton = await page.locator('.login-link').boundingBox();
  expect(trackButton).not.toBeNull();
  expect(loginButton).not.toBeNull();
  expect(Math.abs(trackButton!.y - loginButton!.y)).toBeLessThan(2);
  expect(trackButton!.x + trackButton!.width).toBeLessThan(loginButton!.x);
  await page.goto('/about');
  await expect(page).toHaveTitle(/About Us \| PRIME MERIDIAN OVERSEAS/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /PRIME MERIDIAN OVERSEAS provides tourist visa guidance/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/about$/);

  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Tourist Visa', exact: true })).toHaveCount(0);
  await page.getByRole('contentinfo').getByRole('link', { name: 'Tourist visa guidance', exact: true }).click();
  await expect(page).toHaveURL(/\/#services$/);
  await expect(page.locator('#services')).toBeVisible();
  await page.goto('/visa-services');
  await expect(page).toHaveURL(/\/#services$/);
  await expect(page.locator('#services')).toBeVisible();
});

test('customer consultation, admin casework and secure reference tracking', async ({ page, browser, baseURL }) => {
  test.skip(process.env.PMO_LIVE_TESTS !== '1', 'Requires a disposable API, MongoDB, and provisioned admin account.');
  const email = `browser-${Date.now()}@example.com`;
  const password = 'browser-integration-only42!';
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Browser Test Customer');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('New password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/portal$/);
  await expect(page.getByText('Welcome, Browser Test Customer.')).toBeVisible();

  await page.goto('/contact?country=canada&visa=tourist');
  await page.getByLabel('Full name').fill('Browser Test Customer');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Mobile number (with country code)').fill('+14165550123');
  await page.getByLabel('Nationality').fill('Canadian');
  await page.getByLabel('Current country').fill('France');
  await page.getByLabel('Travel purpose').selectOption('Holiday or family visit');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Send Enquiry' }).click();
  const ref = page.getByText(/^PMO-E-[0-9A-F]{16}$/);
  await expect(ref).toBeVisible();
  const enquiry = await ref.innerText();

  const adminContext = await browser.newContext({ baseURL });
  try {
    const admin = await adminContext.newPage();
    await admin.goto('/admin');
    await expect(admin).toHaveURL(/\/admin\/login$/);
    await admin.getByLabel('Email address').fill(process.env.PMO_E2E_ADMIN_EMAIL || '');
    await admin.getByLabel('Password', { exact: true }).fill(process.env.PMO_E2E_ADMIN_PASSWORD || '');
    await admin.getByRole('button', { name: 'Sign in as staff' }).click();
    await expect(admin.getByRole('heading', { level: 1, name: 'Administration.' })).toBeVisible();
    await admin.getByRole('button', { name: 'Applications', exact: true }).click();
    await admin.getByText('Create an application', { exact: true }).click();
    await admin.getByLabel('Customer account email').fill(email);
    await admin.getByLabel('Linked enquiry reference (optional)').fill(enquiry);
    await admin.getByLabel('Destination for new application', { exact: true }).selectOption('canada');
    await admin.getByLabel('Visa category for new application', { exact: true }).selectOption('tourist');
    await admin.getByRole('checkbox', { name: /independently verified/ }).check();
    await admin.getByRole('button', { name: 'Create application', exact: true }).click();
    const created = admin.getByText(/^Application created: PMO-A-/);
    await expect(created).toBeVisible();
    const code = (await created.innerText()).replace('Application created: ', '');
    const record = admin.locator('details.workspace-item').filter({ hasText: code });
    await record.locator('summary').filter({ hasText: code }).click();
    await record.getByLabel('Application status', { exact: true }).selectOption('Under Review');
    await record.getByRole('button', { name: 'Save application' }).click();
    await expect(record.getByText('Application saved.')).toBeVisible();

    await page.goto('/track');
    await page.getByLabel('Application or enquiry reference').fill(code);
    await page.getByRole('button', { name: 'Track application', exact: true }).click();
    await expect(page.getByLabel('Tracking result').getByText('Under Review').first()).toBeVisible();
  } finally { await adminContext.close().catch(() => undefined); }
});