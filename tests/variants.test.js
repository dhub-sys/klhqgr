/**
 * The filter with other mappings of the Grid's Tags field.
 *
 *   UIKIT_DIR=/path/to/node_modules/uikit/dist node tests/variants.test.js
 */
const path = require('path');
const fs = require('fs');
const assert = require('assert');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const uikit = process.env.UIKIT_DIR;

async function open(browser, variant, setting = 'auto') {
    const file = path.join(root, 'demo', `_${variant}_${setting}.html`);
    fs.writeFileSync(file, execFileSync('php', [path.join(__dirname, 'render.php'), variant, setting]));

    const page = await browser.newPage();
    page.warnings = [];
    page.on('console', (m) => m.type() === 'warning' && page.warnings.push(m.text()));
    page.on('pageerror', (e) => {
        throw e;
    });
    await page.route('https://cdn.jsdelivr.net/**', (route) => {
        const f = route.request().url().includes('.css') ? 'css/uikit.min.css' : 'js/uikit.min.js';
        route.fulfill({ path: path.join(uikit, f) });
    });
    await page.goto('file://' + file);
    await page.waitForTimeout(500);
    fs.unlinkSync(file);

    return page;
}

const visible = (page) =>
    page.$$eval('.js-filter > *', (items) =>
        items.filter((i) => getComputedStyle(i).display !== 'none').map((i) => i.querySelector('h3').textContent)
    );

(async () => {
    const browser = await chromium.launch();

    // Tags mapped to Category › Title: found automatically.
    let page = await open(browser, 'title');
    assert.deepEqual(page.warnings, []);
    await page.click('[data-bf-brand="delta-cleaning"]');
    await page.waitForTimeout(500);
    assert.deepEqual(await visible(page), ['Delta Cleaning Χλώριο 4L', 'Delta Cleaning Τζάμια 750ml']);
    await page.click('[data-bf-brand="nicochem"]');
    await page.click('[data-bf-subs="nicochem"] [data-bf-sub="katharistiko-wc"]');
    await page.waitForTimeout(500);
    assert.deepEqual(await visible(page), ['Nicochem WC gel 750ml']);
    await page.close();

    // The module set to Title while the grid's tags are IDs: the IDs are used, the brands stay.
    page = await open(browser, 'id', 'title');
    assert.equal(await page.$$eval('[data-bf-brand]', (b) => b.filter((x) => !x.hidden).length), 4, 'brands visible');
    assert.equal(page.warnings.length, 1);
    assert.match(page.warnings[0], /Using id/);
    await page.click('[data-bf-brand="powerchem"]');
    await page.waitForTimeout(500);
    assert.deepEqual(await visible(page), ['Powerchem Υγρό πιάτων 4L', 'Powerchem Σαπούνι χεριών 500ml']);
    await page.close();

    // Tags not mapped: the brands stay visible and the console says why nothing filters.
    page = await open(browser, 'none');
    const shown = await page.$$eval('[data-bf-brand]', (b) => b.filter((x) => !x.hidden).length);
    assert.equal(shown, 4, 'brands not hidden when no tag matches');
    assert.equal(page.warnings.length, 1);
    assert.match(page.warnings[0], /Category › ID/);
    await page.close();

    await browser.close();
    console.log('All variant checks passed.');
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
