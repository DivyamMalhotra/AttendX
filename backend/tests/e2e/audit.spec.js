const { test, expect } = require('@playwright/test');

/**
 * Walks every page each of the seven roles can reach (discovered from the header and sub-menu, not hard-coded),
 * on a desktop and on a phone, and fails on: a page that shows its error state, a missing heading, a JavaScript
 * error, a console error, any API call that answers 4xx/5xx, or sideways scrolling.
 */
const ROLES = [
  ['administrator', 'admin@e2e.edu', /admin\.html/],
  ['hod', 'hod.cse@e2e.edu', /hod\.html/],
  ['teacher', 't1@e2e.edu', /teacher\.html/],
  ['student', 's1@e2e.edu', /student\.html/],
  ['accounts clerk', 'accounts.clerk@e2e.edu', /hod\.html/],
  ['exam cell', 'exam.cell@e2e.edu', /hod\.html/],
  ['parent', 'parent.s1@e2e.edu', /parent\.html/]
];

async function signIn(browser, email, landing) {
  const context = await browser.newContext({ geolocation: { latitude: 30.7333, longitude: 76.7794 }, permissions: ['geolocation'] });
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(`script error: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 140)}`); });
  page.on('response', r => { if (r.url().includes('/api/') && r.status() >= 400) problems.push(`API ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
  await page.goto('/');
  await page.fill('#collegeCode', 'E2E');
  await page.click('#continueBtn');
  await page.waitForURL('**/login.html');
  await page.fill('#email', email);
  await page.fill('#password', 'Passw0rd1');
  await page.click('#signInBtn');
  await page.waitForURL(landing);
  await page.waitForLoadState('networkidle');
  return { page, problems };
}

const routesOf = page => page.evaluate(() => {
  const hrefs = [...document.querySelectorAll('.ws-tab, .sub-link, .sheet-link, .bn-item[href]')].map(a => a.getAttribute('href')).filter(h => h && h.startsWith('#'));
  return [...new Set(hrefs)];
});

for (const [name, email, landing] of ROLES) {
  test(`${name}: every reachable page loads cleanly on a desktop and a phone`, async ({ browser }) => {
    test.setTimeout(240000);
    const { page, problems } = await signIn(browser, email, landing);
    const base = page.url().split('#')[0];
    const routes = await routesOf(page);
    expect(routes.length, 'the menu lists pages').toBeGreaterThan(0);
    const findings = [];
    for (const size of [{ width: 1366, height: 768 }, { width: 375, height: 760 }]) {
      await page.setViewportSize(size);
      for (const route of routes) {
        problems.length = 0;
        await page.goto(`${base}${route}`);
        await page.waitForLoadState('networkidle');
        const retry = await page.locator('[data-retry]').count();
        const heading = await page.locator('#mainContent h1').first().waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        const label = `${name} ${size.width}px ${route}`;
        if (retry) findings.push(`${label}: shows an error state`);
        if (!heading) findings.push(`${label}: no heading`);
        if (overflow > 1) findings.push(`${label}: scrolls sideways by ${overflow}px`);
        for (const p of problems) findings.push(`${label}: ${p}`);
      }
    }
    expect(findings, findings.join('\n')).toEqual([]);
  });
}
