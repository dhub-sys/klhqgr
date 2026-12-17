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
    page.evaluate(() => {
        const nav = document.querySelector('.el-nav');
        return {
            brand: [...document.querySelectorAll('.bf-brand.bf-current')].map((b) => b.dataset.bfBrand),
            open: document.querySelector('[data-bf]').dataset.bfOpen,
            navShown: !!nav && nav.getClientRects().length > 0,
            navSubs: nav ? [...nav.querySelectorAll('[data-bf-sub]')].map((s) => s.dataset.bfSub) : [],
            sub: [...document.querySelectorAll('.el-nav .bf-current[data-bf-sub]')].map((s) => s.dataset.bfSub),
            hash: location.hash,
        };
    });

const sub = (alias) => `.el-nav [data-bf-sub="${alias}"] a`;

const settle = (page) => page.waitForTimeout(500);

(async () => {
    const browser = await chromium.launch();
    let page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.route('https://cdn.jsdelivr.net/**', (route) => {
        const file = route.request().url().includes('.css') ? 'css/uikit.min.css' : 'js/uikit.min.js';
        route.fulfill({ path: path.join(uikit, file) });
    });

    const url = 'file://' + path.join(root, 'demo/index.html');
    await page.goto(url);
    await settle(page);

    // The brand row sits in the uk-filter container, above YOOtheme's menu, which has lost its tag buttons.
    assert.ok(await page.$eval('[data-bf]', (el) => !!el.closest('[uk-filter]')), 'filter moved into uk-filter');
    assert.ok(
        await page.$eval('[data-bf]', (el) => {
            const next = el.nextElementSibling;
            return next.classList.contains('el-nav') || !!next.querySelector(':scope > .el-nav');
        }),
        'brands above the menu'
    );
    assert.equal(await page.$$eval('.el-nav [uk-filter-control]:not([data-bf-sub])', (n) => n.length), 0, 'tag buttons gone');
    assert.equal((await visible(page)).length, 9, 'all products at start');
    let s = await state(page);
    assert.equal(s.open, '', 'no subcategories at start');
    assert.equal(s.navShown, false, 'menu hidden until a brand is chosen');
    assert.deepEqual(
        await page.$$eval('[data-bf-brand]', (b) => b.map((x) => x.dataset.bfBrand)),
        ['', 'nicochem', 'powerchem', 'delta-cleaning'],
        'brands in Category Manager order'
    );
    if (shots) await page.screenshot({ path: path.join(shots, '1-start.png'), fullPage: true });

    // Brand: all its products, including the ones in the brand category itself; its subcategories in the menu.
    await page.click('[data-bf-brand="nicochem"]');
    await settle(page);
    assert.deepEqual(await visible(page), ['10', '11', '11', '12', '13']);
    s = await state(page);
    assert.deepEqual(s.brand, ['nicochem']);
    assert.equal(s.open, 'nicochem');
    assert.equal(s.navShown, true);
    // The empty subcategory is left out.
    assert.deepEqual(
        await page.$$eval('.el-nav [data-bf-sub]', (n) => n.filter((x) => !x.hidden).map((x) => x.dataset.bfSub)),
        ['', 'aporrypantika-piaton', 'sapounia', 'katharistiko-wc']
    );
    assert.deepEqual(s.sub, ['']);
    assert.equal(s.hash, '#nicochem');
    if (shots) await page.screenshot({ path: path.join(shots, '2-nicochem.png'), fullPage: true });

    // Subcategory.
    await page.click(sub('sapounia'));
    await settle(page);
    assert.deepEqual(await visible(page), ['12']);
    s = await state(page);
    assert.deepEqual(s.brand, ['nicochem'], 'brand stays marked');
    assert.deepEqual(s.sub, ['sapounia']);
    assert.ok(await page.$eval(sub('sapounia'), (a) => a.parentNode.classList.contains('uk-active')), 'theme active class');
    assert.equal(s.hash, '#nicochem/sapounia');
    if (shots) await page.screenshot({ path: path.join(shots, '3-nicochem-sapounia.png'), fullPage: true });

    // "Όλα" of the brand goes back to the whole brand.
    await page.click(sub(''));
    await settle(page);
    assert.deepEqual(await visible(page), ['10', '11', '11', '12', '13']);

    // Another brand: its own subcategories replace the first brand's.
    await page.click('[data-bf-brand="powerchem"]');
    await settle(page);
    assert.deepEqual(await visible(page), ['21', '22']);
    s = await state(page);
    assert.equal(s.open, 'powerchem');
    assert.deepEqual(s.navSubs, ['', 'aporrypantika-piaton', 'sapounia']);
    await page.click(sub('sapounia'));
    await settle(page);
    assert.deepEqual(await visible(page), ['22']);

    // A brand with no subcategories hides the menu.
    await page.click('[data-bf-brand="delta-cleaning"]');
    await settle(page);
    assert.deepEqual(await visible(page), ['30', '30']);
    s = await state(page);
    assert.equal(s.open, '');
    assert.equal(s.navShown, false);

    // All products.
    await page.click('[data-bf-brand=""]');
    await settle(page);
    assert.equal((await visible(page)).length, 9);
    assert.equal((await state(page)).hash, '');

    // The customizer renders the Grid again: the filter goes back in and keeps the choice.
    await page.click('[data-bf-brand="nicochem"]');
    await page.click(sub('katharistiko-wc'));
    await settle(page);
    const html = fs.readFileSync(path.join(root, 'demo/index.html'), 'utf8');
    const fresh = html.slice(html.indexOf('<!-- grid -->'), html.indexOf('<!-- /grid -->'));
    await page.evaluate((markup) => {
        document.querySelector('.js-brand-grid').outerHTML = markup.replace('<!-- grid -->', '');
    }, fresh);
    await page.waitForTimeout(800);
    assert.equal(await page.$$eval('.el-nav [uk-filter-control]:not([data-bf-sub])', (n) => n.length), 0, 'tag buttons gone again');
    assert.ok(await page.$eval('[data-bf]', (el) => !!el.closest('.js-brand-grid')), 'filter back in the new grid');
    assert.deepEqual(await visible(page), ['13'], 'choice kept');
    s = await state(page);
    assert.deepEqual(s.brand, ['nicochem']);
    assert.deepEqual(s.sub, ['katharistiko-wc']);
    await page.click('[data-bf-brand="powerchem"]');
    await settle(page);
    assert.deepEqual(await visible(page), ['21', '22'], 'filters after the new render');

    // A link with the choice in it, opened in a new page.
    await page.close();
    page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('https://cdn.jsdelivr.net/**', (route) => {
        const file = route.request().url().includes('.css') ? 'css/uikit.min.css' : 'js/uikit.min.js';
        route.fulfill({ path: path.join(uikit, file) });
    });
    await page.goto(url + '#powerchem/sapounia');
    await page.waitForTimeout(800);
    assert.deepEqual(await visible(page), ['22']);
    s = await state(page);
    assert.deepEqual(s.brand, ['powerchem']);
    assert.deepEqual(s.sub, ['sapounia']);
    assert.equal(s.hash, '#powerchem/sapounia');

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
