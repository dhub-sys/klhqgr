/**
 * Load more, with 49 products.
 *
 *   UIKIT_DIR=/path/to/node_modules/uikit/dist node tests/loadmore.test.js
 */
const path = require('path');
const fs = require('fs');
const assert = require('assert');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const uikit = process.env.UIKIT_DIR;
const shots = process.env.SHOTS_DIR;

async function open(browser, params, viewport = { width: 1200, height: 900 }) {
    const file = path.join(root, 'demo', `_loadmore_${Object.keys(params).join('_') || 'default'}.html`);
    fs.writeFileSync(
        file,
        execFileSync('php', [path.join(__dirname, 'render.php')], {
            env: { ...process.env, BF_MANY: '40', BF_PARAMS: JSON.stringify(params) },
        })
    );

    const page = await browser.newPage({ viewport });
    page.errors = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    await page.route('https://cdn.jsdelivr.net/**', (route) => {
        const f = route.request().url().includes('.css') ? 'css/uikit.min.css' : 'js/uikit.min.js';
        route.fulfill({ path: path.join(uikit, f) });
    });
    await page.goto('file://' + file);
    await page.waitForTimeout(600);
    fs.unlinkSync(file);

    return page;
}

const shown = (page) =>
    page.$$eval('.js-filter > *', (items) => items.filter((i) => getComputedStyle(i).display !== 'none').length);
const buttonShown = (page) => page.$eval('.bf-more', (b) => !b.hidden);

(async () => {
    const browser = await chromium.launch();

    // By click only: 3 rows of 3 columns at a time.
    let page = await open(browser, { more_auto: 0 });
    assert.equal(await shown(page), 9, 'first 3 rows');
    assert.ok(await buttonShown(page));
    assert.equal(await page.textContent('.bf-more button'), 'Περισσότερα προϊόντα');
    await page.click('.bf-more button');
    await page.waitForTimeout(300);
    assert.equal(await shown(page), 18, 'three more rows');
    if (shots) await page.screenshot({ path: path.join(shots, '8-loadmore.png'), fullPage: true });

    // A filter starts again from 3 rows, counted among its products.
    await page.click('[data-bf-brand="powerchem"]');
    await page.waitForTimeout(600);
    const powerchem = await page.$$eval('.js-filter > *', (items) => items.filter((i) => ['20', '21', '22'].includes(i.dataset.tag)).length);
    assert.equal(await shown(page), 9, 'filter starts again');
    assert.ok(
        await page.$$eval('.js-filter > *', (items) =>
            items.filter((i) => getComputedStyle(i).display !== 'none').every((i) => ['21', '22'].includes(i.dataset.tag))
        ),
        'only the brand\'s products'
    );
    // Click until all of the brand's products are shown; then the button goes.
    while (await buttonShown(page)) {
        await page.click('.bf-more button');
        await page.waitForTimeout(150);
    }
    assert.equal(await shown(page), powerchem, 'all of the brand\'s products in the end');

    // Delta Cleaning has fewer than 3 rows: no button.
    await page.click('[data-bf-brand="delta-cleaning"]');
    await page.waitForTimeout(600);
    assert.ok((await shown(page)) <= 9);
    if ((await shown(page)) < 9) assert.ok(!(await buttonShown(page)), 'no button when all are shown');
    assert.deepEqual(page.errors, []);
    await page.close();

    // Automatic: the button comes into view, shows that it is loading, then 3 more rows come.
    page = await open(browser, {}, { width: 1200, height: 600 });
    assert.equal(await shown(page), 9, 'first 3 rows, button below the window');
    await page.$eval('.bf-more', (b) => b.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await page.waitForSelector('.bf-more--loading', { timeout: 2000 });
    assert.equal(await shown(page), 9, 'nothing new while it shows that it is loading');
    if (shots) await page.screenshot({ path: path.join(shots, '9-loading.png') });
    await page.waitForFunction(() => !document.querySelector('.bf-more--loading'), null, { timeout: 3000 });
    assert.equal(await shown(page), 18, 'then three more rows');

    // Scrolling on down brings all the products.
    let last = 18;
    for (let i = 0; i < 60 && (await buttonShown(page)); i++) {
        await page.mouse.wheel(0, 600);
        await page.waitForTimeout(900);
        const now = await shown(page);
        assert.ok(now >= last, 'only ever more');
        last = now;
    }
    assert.equal(await shown(page), 49, 'all products after scrolling');
    assert.ok(!(await buttonShown(page)), 'button gone at the end');
    assert.deepEqual(page.errors, []);
    await page.close();

    // Phone, 1 column: 3 products at a time.
    page = await open(browser, { more_auto: 0 }, { width: 390, height: 800 });
    assert.equal(await shown(page), 3, '3 rows of 1 column');
    await page.click('.bf-more button');
    await page.waitForTimeout(300);
    assert.equal(await shown(page), 6);
    await page.close();

    await browser.close();
    console.log('All load more checks passed.');
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
