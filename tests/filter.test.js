/**
 * Drives demo/index.html in Chromium and checks the filter.
 *
 *   php tests/render.php > demo/index.html
 *   UIKIT_DIR=/path/to/node_modules/uikit/dist node tests/filter.test.js
 *
 * UIKIT_DIR serves UIkit locally in place of the CDN.
 */
const path = require('path');
const fs = require('fs');
const assert = require('assert');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const uikit = process.env.UIKIT_DIR;
const shots = process.env.SHOTS_DIR;

const visible = (page) =>
    page.$$eval('.js-filter > *', (items) =>
        items.filter((i) => getComputedStyle(i).display !== 'none').map((i) => i.dataset.tag).sort()
    );

const state = (page) =>
    page.evaluate(() => ({
        brand: [...document.querySelectorAll('.bf-brand.bf-current')].map((b) => b.dataset.bfBrand),
        openSubs: [...document.querySelectorAll('[data-bf-subs]:not([hidden])')].map((g) => g.dataset.bfSubs),
        sub: [...document.querySelectorAll('[data-bf-subs]:not([hidden]) .bf-sub.bf-current')].map((s) => s.dataset.bfSub),
        hash: location.hash,
    }));

const settle = (page) => page.waitForTimeout(500);

(async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.route('https://cdn.jsdelivr.net/**', (route) => {
        const file = route.request().url().includes('.css') ? 'css/uikit.min.css' : 'js/uikit.min.js';
        route.fulfill({ path: path.join(uikit, file) });
    });

    const url = 'file://' + path.join(root, 'demo/index.html');
    await page.goto(url);
    await settle(page);

    // YOOtheme's own menu is gone and the module sits inside the uk-filter container.
    assert.equal(await page.$$eval('.el-nav', (n) => n.length), 0, 'YOOtheme menu removed');
    assert.ok(await page.$eval('[data-bf]', (el) => !!el.closest('[uk-filter]')), 'filter moved into uk-filter');
    assert.equal((await visible(page)).length, 9, 'all products at start');
    assert.deepEqual((await state(page)).openSubs, [], 'no subcategories at start');
    assert.deepEqual(
        await page.$$eval('[data-bf-brand]', (b) => b.map((x) => x.dataset.bfBrand)),
        ['', 'nicochem', 'powerchem', 'delta-cleaning'],
        'brands in Category Manager order'
    );

    // A subcategory with no products is hidden.
    assert.ok(await page.$eval('[data-bf-sub="adeia"]', (b) => b.hidden), 'empty subcategory hidden');
    if (shots) await page.screenshot({ path: path.join(shots, '1-start.png'), fullPage: true });

    // Brand: all its products, including the ones in the brand category itself.
    await page.click('[data-bf-brand="nicochem"]');
    await settle(page);
    assert.deepEqual(await visible(page), ['10', '11', '11', '12', '13']);
    let s = await state(page);
    assert.deepEqual(s.brand, ['nicochem']);
    assert.deepEqual(s.openSubs, ['nicochem']);
    assert.deepEqual(s.sub, ['']);
    assert.equal(s.hash, '#nicochem');
    if (shots) await page.screenshot({ path: path.join(shots, '2-nicochem.png'), fullPage: true });

    // Subcategory.
    await page.click('[data-bf-subs="nicochem"] [data-bf-sub="sapounia"]');
    await settle(page);
    assert.deepEqual(await visible(page), ['12']);
    s = await state(page);
    assert.deepEqual(s.brand, ['nicochem'], 'brand stays marked');
    assert.deepEqual(s.sub, ['sapounia']);
    assert.equal(s.hash, '#nicochem/sapounia');
    if (shots) await page.screenshot({ path: path.join(shots, '3-nicochem-sapounia.png'), fullPage: true });

    // "Όλα" of the brand goes back to the whole brand.
    await page.click('[data-bf-subs="nicochem"] [data-bf-sub=""]');
    await settle(page);
    assert.deepEqual(await visible(page), ['10', '11', '11', '12', '13']);

    // Another brand: its own subcategories, the same-named one matches only its products.
    await page.click('[data-bf-brand="powerchem"]');
    await settle(page);
    assert.deepEqual(await visible(page), ['21', '22']);
    assert.deepEqual((await state(page)).openSubs, ['powerchem']);
    await page.click('[data-bf-subs="powerchem"] [data-bf-sub="sapounia"]');
    await settle(page);
    assert.deepEqual(await visible(page), ['22']);

    // A brand with no subcategories shows no second row.
    await page.click('[data-bf-brand="delta-cleaning"]');
    await settle(page);
    assert.deepEqual(await visible(page), ['30', '30']);
    assert.deepEqual((await state(page)).openSubs, []);

    // All products.
    await page.click('[data-bf-brand=""]');
    await settle(page);
    assert.equal((await visible(page)).length, 9);
    assert.equal((await state(page)).hash, '');

    // A link with the choice in it.
    await page.goto(url + '#powerchem/sapounia');
    await page.waitForTimeout(800);
    assert.deepEqual(await visible(page), ['22']);
    s = await state(page);
    assert.deepEqual(s.brand, ['powerchem']);
    assert.deepEqual(s.sub, ['sapounia']);

    // Phone.
    if (shots) {
        const phone = await browser.newPage({ viewport: { width: 390, height: 800 } });
        await phone.route('https://cdn.jsdelivr.net/**', (route) => {
            const file = route.request().url().includes('.css') ? 'css/uikit.min.css' : 'js/uikit.min.js';
            route.fulfill({ path: path.join(uikit, file) });
        });
        await phone.goto(url + '#nicochem');
        await phone.waitForTimeout(800);
        await phone.screenshot({ path: path.join(shots, '4-phone.png') });
    }

    assert.deepEqual(errors, [], 'no page errors');
    await browser.close();
    console.log('All filter checks passed.');
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
