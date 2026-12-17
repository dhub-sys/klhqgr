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

async function open(browser, variant, setting = 'auto', wrap = 'scroll') {
    const file = path.join(root, 'demo', `_${variant}_${setting}_${wrap}.html`);
    fs.writeFileSync(file, execFileSync('php', [path.join(__dirname, 'render.php'), variant, setting, wrap]));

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
    await page.click('.el-nav [data-bf-sub="katharistiko-wc"] a');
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

    // One line with scrolling (the default), on a narrow desktop window with a mouse.
    page = await open(browser, 'id');
    await page.setViewportSize({ width: 520, height: 800 });
    await page.click('[data-bf-brand="nicochem"]');
    await page.waitForTimeout(500);
    const row = (sel) =>
        page.$eval(sel, (el) => ({
            wrap: getComputedStyle(el).flexWrap,
            overflows: el.scrollWidth > el.clientWidth,
            left: el.scrollLeft,
            more: el.classList.contains('bf-more-right'),
        }));
    let nav = await row('.el-nav');
    assert.equal(nav.wrap, 'nowrap', 'menu kept in one line');
    assert.ok(nav.overflows, 'menu wider than the window');
    assert.ok(nav.more, 'right edge marked');
    assert.equal((await row('.bf-brands')).wrap, 'nowrap', 'brands kept in one line');
    await page.hover('.el-nav');
    await page.mouse.wheel(0, 200);
    await page.waitForTimeout(300);
    nav = await row('.el-nav');
    assert.ok(nav.left > 0, 'the mouse wheel scrolls the menu sideways');
    // Arrows instead of a scrollbar: "next" where buttons are hidden, "prev" once scrolled.
    const arrows = () =>
        page.$eval('.el-nav', (nav) => {
            const shown = (b) => getComputedStyle(b).visibility === 'visible';
            const wrap = nav.parentNode;
            return {
                prev: shown(wrap.querySelector('.bf-arrow--prev')),
                next: shown(wrap.querySelector('.bf-arrow--next')),
                scrollbar: nav.offsetHeight - nav.clientHeight,
            };
        });
    await page.$eval('.el-nav', (el) => el.scrollTo({ left: 0, behavior: 'instant' }));
    await page.waitForTimeout(300);
    assert.deepEqual(await arrows(), { prev: false, next: true, scrollbar: 0 });
    await page.click('.el-nav + .bf-arrow--prev ~ .bf-arrow--next, .bf-scroll:has(.el-nav) .bf-arrow--next');
    await page.waitForFunction(() => document.querySelector('.el-nav').scrollLeft > 0, null, { timeout: 3000 });
    await page.waitForTimeout(600);
    assert.deepEqual(await arrows(), { prev: true, next: false, scrollbar: 0 });
    if (process.env.SHOTS_DIR) await page.screenshot({ path: path.join(process.env.SHOTS_DIR, '7-arrows.png') });

    // The chosen subcategory is brought into view.
    await page.$eval('.el-nav', (el) => el.scrollTo({ left: 0, behavior: 'instant' }));
    await page.$eval('.el-nav [data-bf-sub="katharistiko-wc"] a', (a) => a.click());
    // Wait for the smooth scroll to end.
    await page.waitForFunction(
        () => {
            const li = document.querySelector('.el-nav [data-bf-sub="katharistiko-wc"]');
            const nav = li.parentNode.getBoundingClientRect();
            const box = li.getBoundingClientRect();
            return box.left >= nav.left - 1 && box.right <= nav.right + 1;
        },
        null,
        { timeout: 3000 }
    );
    if (process.env.SHOTS_DIR) await page.screenshot({ path: path.join(process.env.SHOTS_DIR, '6-narrow-scroll.png') });
    await page.close();

    // "Πολλές γραμμές": the menu wraps.
    page = await open(browser, 'id', 'auto', 'wrap');
    await page.setViewportSize({ width: 520, height: 800 });
    await page.click('[data-bf-brand="nicochem"]');
    await page.waitForTimeout(500);
    nav = await row('.el-nav');
    assert.equal(nav.wrap, 'wrap');
    assert.ok(!nav.overflows, 'wrapped menu fits');
    await page.close();

    await browser.close();
    console.log('All variant checks passed.');
})().catch((e) => {
    console.error(e);
    process.exit(1);
});
