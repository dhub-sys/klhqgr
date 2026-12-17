/**
 * Brand Filter for a YOOtheme Pro Grid element.
 *
 * The Grid element must have its Filter enabled, with each item's Tags field
 * mapped to the article's category (see README). YOOtheme then wraps the grid
 * in a UIkit `uk-filter` container and writes each item's tags into data-tag.
 *
 * This script puts the brand row into that container, above YOOtheme's own
 * filter menu, and fills that menu with the subcategories of the chosen brand
 * in place of YOOtheme's tag buttons. The menu keeps the style, alignment and
 * wrapping set in the Grid's Filter settings. Every button is an ordinary
 * `uk-filter-control`, so UIkit does the filtering and its animation.
 *
 * When the YOOtheme customizer renders the Grid again, the filter goes back in.
 */
(function () {
    'use strict';

    function findFilterRoot(selector) {
        var el = null;

        if (selector) {
            try {
                el = document.querySelector(selector);
            } catch (e) {
                el = null;
            }
        }

        if (el) {
            if (el.matches('[uk-filter]')) {
                return el;
            }

            return el.querySelector('[uk-filter]') || el.closest('[uk-filter]');
        }

        return document.querySelector('[uk-filter]');
    }

    // The grid itself: the uk-filter target (YOOtheme uses .js-filter).
    function getTarget(filterRoot) {
        var options = filterRoot.getAttribute('uk-filter') || '';
        var match = options.match(/target:\s*([^;]+)/);

        return match ? match[1].trim() : options.indexOf(':') === -1 && options.trim() ? options.trim() : '.js-filter';
    }

    // The items of the grid: the children of the uk-filter target.
    function getItems(filterRoot) {
        var options = filterRoot.getAttribute('uk-filter') || '';
        var match = options.match(/target:\s*([^;]+)/);
        var target = match ? match[1].trim() : options.indexOf(':') === -1 && options.trim() ? options.trim() : '.js-filter';
        var lists = filterRoot.querySelectorAll(target);
        var items = [];

        Array.prototype.forEach.call(lists, function (list) {
            Array.prototype.push.apply(items, list.children);
        });

        return items;
    }

    function count(items, selector) {
        if (!selector) {
            return items.length;
        }

        return items.filter(function (item) {
            return item.matches(selector);
        }).length;
    }

    // The outermost element around `el` inside the filter container that does not also hold the grid.
    function branchOf(el, filterRoot, list) {
        while (el.parentNode && el.parentNode !== filterRoot && !(list && el.parentNode.contains(list))) {
            el = el.parentNode;
        }

        return el;
    }

    // Put the brand row above YOOtheme's filter menu and empty that menu of its tag buttons.
    // Returns the menu, which then holds the subcategories, and the block around it.
    function mount(root, filterRoot, list) {
        var nav = null;
        var branches = [];

        forEach(filterRoot.querySelectorAll('[uk-filter-control],[data-uk-filter-control]'), function (control) {
            if (root.contains(control) || control.hasAttribute('data-bf-sub')) {
                return;
            }

            var menu = control.closest('ul') || control.parentNode;
            var branch = branchOf(menu, filterRoot, list);

            nav = nav || menu;

            if (branches.indexOf(branch) === -1) {
                branches.push(branch);
            }
        });

        if (nav) {
            branches[0].parentNode.insertBefore(root, branches[0]);

            while (nav.firstChild) {
                nav.removeChild(nav.firstChild);
            }

            branches.slice(1).forEach(function (branch) {
                branch.parentNode && branch.parentNode.removeChild(branch);
            });

            return { nav: nav, branch: branches[0] };
        }

        // No YOOtheme menu (its "All" control and tags are off): a plain one of our own.
        var wrap = document.createElement('div');
        var ul = document.createElement('ul');

        wrap.className = 'bf-nav uk-margin';
        ul.className = 'uk-subnav';
        wrap.appendChild(ul);

        var before = list ? branchOf(list, filterRoot, null) : filterRoot.firstChild;
        filterRoot.insertBefore(wrap, before);
        filterRoot.insertBefore(root, wrap);

        return { nav: ul, branch: wrap };
    }

    function forEach(list, fn) {
        Array.prototype.forEach.call(list, fn);
    }

    function escapeValue(value) {
        return String(value).replace(/['\\]/g, '\\$&');
    }

    // What YOOtheme's own menu filters on: the attribute name and the tag values.
    function readYooMenu(root, filterRoot) {
        var found = { attr: null, tags: [] };

        forEach(filterRoot.querySelectorAll('[uk-filter-control],[data-uk-filter-control]'), function (control) {
            if (root.contains(control)) {
                return;
            }

            // YOOtheme 5 writes JSON: {"filter":"[data-tag~=\"9\"]"}
            var value = (control.getAttribute('uk-filter-control') || control.getAttribute('data-uk-filter-control') || '').replace(/\\"/g, '"');
            var re = /\[([\w-]+)\s*[~|^$*]?=\s*(['"]?)(.*?)\2\s*\]/g;
            var m;

            while ((m = re.exec(value))) {
                found.attr = found.attr || m[1];
                found.tags.push(m[3]);
            }
        });

        return found;
    }

    // All tag values on the grid items.
    function readItemTags(items, attr) {
        var tags = {};

        items.forEach(function (item) {
            (item.getAttribute(attr) || '').split(/\s+/).forEach(function (tag) {
                if (tag) {
                    tags[tag] = true;
                }
            });
        });

        return tags;
    }

    // Point each button at the keys of the chosen mode (id, alias or title).
    function useMode(root, attr, mode) {
        forEach(root.querySelectorAll('[data-bf-keys]'), function (control) {
            var keys = JSON.parse(control.getAttribute('data-bf-keys'))[mode] || [];
            var selector = keys.map(function (key) {
                return '[' + attr + "~='" + escapeValue(key) + "']";
            }).join(', ');

            control.setAttribute('data-bf-filter', selector);
            control.setAttribute('uk-filter-control', 'filter: ' + selector);
        });
    }

    // How many of the categories' keys in this mode appear among the grid's tags.
    function scoreMode(root, tags, mode) {
        var seen = {};
        var score = 0;

        forEach(root.querySelectorAll('[data-bf-keys]'), function (control) {
            (JSON.parse(control.getAttribute('data-bf-keys'))[mode] || []).forEach(function (key) {
                if (!seen[key] && tags[key]) {
                    seen[key] = true;
                    score++;
                }
            });
        });

        return score;
    }

    // The mode whose keys match the most tags on the grid; null if none matches.
    function detectMode(root, tags) {
        var best = null;
        var bestScore = 0;

        ['id', 'alias', 'title'].forEach(function (mode) {
            var score = scoreMode(root, tags, mode);

            if (score > bestScore) {
                best = mode;
                bestScore = score;
            }
        });

        return best;
    }

    /*
     * Load more: the grid shows a few rows, and a button below it shows more. With
     * auto on, once the button is fully in view it shows that it is loading for a
     * moment, and the next rows come. Every product is
     * already on the page; the others are only hidden, so their lazy images wait.
     * Each new filter starts again from the first rows, counted among its products.
     */
    function loadMore(root, filterRoot, list) {
        if (!list || filterRoot.bfLoadMore) {
            return;
        }

        var rows = parseInt(root.getAttribute('data-bf-more'), 10) || 3;
        var auto = root.getAttribute('data-bf-more-auto') === '1';
        var delay = parseInt(root.getAttribute('data-bf-more-delay'), 10);
        var loading = false;
        var timer = null;

        delay = isNaN(delay) ? 600 : delay;
        var limit = 0;
        var selectors = null;

        var box = document.createElement('div');
        var button = document.createElement('button');

        box.className = 'bf-more uk-margin-medium-top uk-text-center';
        button.type = 'button';
        button.className = 'uk-button uk-button-' + (root.getAttribute('data-bf-more-button') || 'default');
        button.innerHTML = '<span class="bf-spinner" aria-hidden="true"></span><span class="bf-more-label"></span>';
        button.lastChild.textContent = root.getAttribute('data-bf-more-label') || 'Περισσότερα προϊόντα';
        box.appendChild(button);
        list.parentNode.insertBefore(box, list.nextSibling);

        // Items of the current filter: from the state UIkit is about to apply, or from what it shows.
        function matching() {
            return Array.prototype.filter.call(list.children, function (item) {
                return selectors
                    ? selectors.every(function (selector) {
                        return !selector || item.matches(selector);
                    })
                    : item.style.display !== 'none';
            });
        }

        // Columns of the grid, from the width of an item next to the grid's.
        function columns() {
            var item = Array.prototype.filter.call(list.children, function (el) {
                return el.offsetWidth > 0;
            })[0];

            return item ? Math.max(1, Math.round(list.offsetWidth / item.offsetWidth)) : 1;
        }

        function apply(fresh) {
            var items = matching();

            forEach(list.children, function (item) {
                var hide = items.indexOf(item) >= limit;

                if (fresh && !hide && item.classList.contains('bf-lm-hidden')) {
                    item.classList.remove('bf-lm-in');
                    void item.offsetWidth;
                    item.classList.add('bf-lm-in');
                }

                item.classList.toggle('bf-lm-hidden', hide);
            });

            box.hidden = limit >= items.length;

            if (window.UIkit && UIkit.update) {
                UIkit.update(list);
            }
        }

        function reset() {
            // A load still on its way belongs to the old filter.
            clearTimeout(timer);
            loading = false;
            box.classList.remove('bf-more--loading');
            button.removeAttribute('aria-busy');
            limit = rows * columns();
            apply(false);
        }

        function more() {
            loading = false;
            box.classList.remove('bf-more--loading');
            button.removeAttribute('aria-busy');
            limit += rows * columns();
            apply(true);
            // A tall screen may show the button again at once.
            requestAnimationFrame(autoLoad);
        }

        // The button in view: it shows that it is loading for a moment, then the next rows come.
        function autoLoad() {
            if (!auto || loading || box.hidden || !box.isConnected) {
                return;
            }

            var rect = button.getBoundingClientRect();

            if (rect.bottom <= window.innerHeight && rect.top >= 0) {
                loading = true;
                box.classList.add('bf-more--loading');
                button.setAttribute('aria-busy', 'true');
                timer = setTimeout(more, delay);
            }
        }

        button.addEventListener('click', function () {
            if (!loading) {
                more();
            }
        });

        if (auto) {
            if ('IntersectionObserver' in window) {
                new IntersectionObserver(function (entries) {
                    if (entries[0].isIntersecting) {
                        autoLoad();
                    }
                }, { threshold: 1 }).observe(button);
            }

            // A safety net where the observer fires before the button has fully come in.
            window.addEventListener('scroll', function () {
                if (!loading && !box.hidden) {
                    requestAnimationFrame(autoLoad);
                }
            }, { passive: true });
        }

        // UIkit's filter: start again before it shows the new items, so the hidden ones do not flash.
        ['beforeFilter', 'beforefilter'].forEach(function (name) {
            filterRoot.addEventListener(name, function (e) {
                var state = e.detail && e.detail[1];

                if (state && state.filter) {
                    selectors = Object.keys(state.filter).map(function (key) {
                        return state.filter[key];
                    });
                    reset();
                }
            });
        });

        ['afterFilter', 'afterfilter'].forEach(function (name) {
            filterRoot.addEventListener(name, function () {
                selectors = null;
                apply(false);
                requestAnimationFrame(autoLoad);
            });
        });

        filterRoot.bfLoadMore = true;
        reset();
    }

    function setPressed(control, on) {
        control.classList.toggle('bf-current', on);
        (control.querySelector('a,button') || control).setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    var CHEVRON = '<svg viewBox="0 0 20 20" aria-hidden="true"><polyline points="7 4 13 10 7 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    // A row in one line that scrolls sideways. Arrows at its ends scroll it, as do the
    // mouse wheel and a finger, and the ends fade where more buttons are hidden.
    // The row goes into a wrapper that holds the arrows; returns the scroller.
    function makeScroller(el) {
        if (el.bfScroller) {
            return el.bfScroller;
        }

        var wrap = document.createElement('div');
        wrap.className = 'bf-scroll';
        el.parentNode.insertBefore(wrap, el);
        wrap.appendChild(el);

        [['prev', 'Προηγούμενα', -1], ['next', 'Επόμενα', 1]].forEach(function (arrow) {
            var button = document.createElement('button');

            button.type = 'button';
            button.className = 'bf-arrow bf-arrow--' + arrow[0];
            button.setAttribute('aria-label', arrow[1]);
            button.tabIndex = -1;
            button.innerHTML = CHEVRON;
            button.addEventListener('click', function () {
                el.scrollBy({ left: arrow[2] * Math.max(120, el.clientWidth * 0.7), behavior: 'smooth' });
            });
            wrap.appendChild(button);
        });

        function edges() {
            var max = el.scrollWidth - el.clientWidth;
            var left = el.scrollLeft > 1;
            var right = max - el.scrollLeft > 1;

            el.classList.toggle('bf-more-left', left);
            el.classList.toggle('bf-more-right', right);
            wrap.classList.toggle('bf-can-left', left);
            wrap.classList.toggle('bf-can-right', right);
        }

        el.addEventListener('scroll', edges, { passive: true });
        window.addEventListener('resize', edges);

        el.addEventListener('wheel', function (e) {
            var max = el.scrollWidth - el.clientWidth;
            var delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : 0;

            // Leave the page to scroll once the row is at its end.
            if (!delta || max <= 0 || (delta < 0 && el.scrollLeft <= 0) || (delta > 0 && el.scrollLeft >= max)) {
                return;
            }

            e.preventDefault();
            el.scrollBy({ left: delta, behavior: 'instant' });
        }, { passive: false });

        el.bfScroller = {
            wrap: wrap,
            edges: edges,
            // Bring a button fully into view.
            reveal: function (child) {
                if (!child || el.scrollWidth <= el.clientWidth) {
                    return;
                }

                // Positions within the row, the same whether or not it is scrolling now.
                var box = el.getBoundingClientRect();
                var item = child.getBoundingClientRect();
                var start = item.left - box.left + el.scrollLeft;
                var end = item.right - box.left + el.scrollLeft;
                var pad = 32;
                var max = el.scrollWidth - el.clientWidth;
                var target = null;

                if (start - pad < el.scrollLeft) {
                    target = start - pad;
                } else if (end + pad > el.scrollLeft + el.clientWidth) {
                    target = end + pad - el.clientWidth;
                }

                if (target !== null) {
                    el.scrollTo({ left: Math.max(0, Math.min(max, target)) });
                }

                edges();
            },
        };

        edges();

        return el.bfScroller;
    }

    function press(control) {
        (control.querySelector('a,button') || control).click();
    }

    function init(root) {
        var useHash = root.getAttribute('data-bf-hash') === '1';
        var brands = root.querySelectorAll('[data-bf-brand]');
        var state = { filterRoot: null, nav: null, branch: null, group: null, brand: '', sub: '', warned: false };

        function groupOf(brandAlias) {
            return brandAlias ? root.querySelector('[data-bf-subs="' + cssEscape(brandAlias) + '"]') : null;
        }

        // Subcategory buttons of the shown brand, wherever they are now.
        function subsOf(group) {
            return group === state.group && state.nav
                ? state.nav.querySelectorAll('[data-bf-sub]')
                : group
                    ? group.querySelectorAll('[data-bf-sub]')
                    : [];
        }

        // Move the shown subcategories from the menu back to their group in the module.
        function putBack() {
            if (state.group && state.nav) {
                forEach(state.nav.querySelectorAll('[data-bf-sub]'), function (sub) {
                    state.group.appendChild(sub);
                });
            }

            state.group = null;
        }

        function show(brandAlias, subAlias, keepUrl) {
            var group = groupOf(brandAlias);

            forEach(brands, function (brand) {
                setPressed(brand, brand.getAttribute('data-bf-brand') === brandAlias);
            });

            if (group !== state.group) {
                putBack();

                if (group && state.nav) {
                    forEach(group.querySelectorAll('[data-bf-sub]'), function (sub) {
                        state.nav.appendChild(sub);
                    });
                    state.group = group;

                    state.nav.classList.remove('bf-subs--in');
                    void state.nav.offsetWidth;
                    state.nav.classList.add('bf-subs--in');
                }
            }

            if (state.branch) {
                state.branch.hidden = !group;
            }

            forEach(subsOf(group), function (sub) {
                setPressed(sub, sub.getAttribute('data-bf-sub') === subAlias);
            });

            state.brand = brandAlias;
            state.sub = subAlias;

            if (state.scrollers && state.scrollers.length) {
                state.scrollers[0].reveal(root.querySelector('.bf-brand.bf-current'));
                state.scrollers[1].reveal(state.nav && state.nav.querySelector('.bf-current'));
                state.scrollers[1].edges();
            }
            root.classList.toggle('bf--has-brand', brandAlias !== '');
            root.setAttribute('data-bf-open', group ? brandAlias : '');

            if (useHash && !keepUrl && window.history && history.replaceState) {
                var hash = brandAlias ? '#' + brandAlias + (subAlias ? '/' + subAlias : '') : '';
                history.replaceState(null, '', hash || location.pathname + location.search);
            }
        }

        // Choose a brand and subcategory as a click would, so that UIkit filters too.
        function select(brandAlias, subAlias) {
            var brand = root.querySelector('[data-bf-brand="' + cssEscape(brandAlias) + '"]');
            var sub = null;

            if (subAlias) {
                forEach(subsOf(groupOf(brandAlias)), function (control) {
                    if (control.getAttribute('data-bf-sub') === subAlias) {
                        sub = control;
                    }
                });
            }

            if (sub || brand) {
                press(sub || brand);
            }
        }

        function applyHash() {
            var parts = decodeURIComponent(location.hash.replace(/^#/, '')).split('/');

            if (parts[0] && root.querySelector('[data-bf-brand="' + cssEscape(parts[0]) + '"]')) {
                select(parts[0], parts[1] || '');
            }
        }

        function warn() {
            if (!state.warned) {
                state.warned = true;
                console.warn.apply(console, arguments);
            }
        }

        function attach() {
            putBack();

            var filterRoot = findFilterRoot(root.getAttribute('data-bf-target'));

            if (!filterRoot) {
                warn('[Brand Filter] No YOOtheme Grid with Filter enabled was found. Enable Filter on the Grid element and give it the class set in the module.');
                root.hidden = true;
                return;
            }

            root.hidden = false;

            var items = getItems(filterRoot);
            var menu = readYooMenu(root, filterRoot);
            var attr = menu.attr || 'data-tag';
            var tags = readItemTags(items, attr);
            var wanted = root.getAttribute('data-bf-mode') || 'auto';
            var detected = detectMode(root, tags);
            var matched = !!detected;
            var mode = wanted;

            // The setting is followed only if it matches the grid; otherwise use what does.
            if (wanted === 'auto' || !scoreMode(root, tags, wanted)) {
                if (wanted !== 'auto' && detected) {
                    warn(
                        '[Brand Filter] The module is set to Category › ' + wanted + ', but the grid\'s tags are Category › ' +
                            detected + ' values. Using ' + detected + '. Set "Τι έχει αντιστοιχιστεί στα Tags" to Αυτόματα.'
                    );
                }

                mode = detected || (wanted === 'auto' ? 'id' : wanted);
            }

            useMode(root, attr, mode);

            if (!matched) {
                warn(
                    '[Brand Filter] None of the grid\'s tags matches the brand categories or their subcategories, so the filter cannot work. ' +
                        'Check that the product categories sit inside their brand category, and that the Tags field of the Grid items ' +
                        'is mapped to the article\'s Category › ID. Tags found on the grid:',
                    Object.keys(tags).slice(0, 20)
                );
            }

            var mounted = mount(root, filterRoot, filterRoot.querySelector(getTarget(filterRoot)));

            state.filterRoot = filterRoot;
            state.nav = mounted.nav;
            state.branch = mounted.branch;

            // The brand row lines up and wraps like the Grid's filter menu.
            var navStyle = getComputedStyle(mounted.nav);
            root.style.setProperty('--bf-justify', navStyle.justifyContent && navStyle.justifyContent !== 'normal' ? navStyle.justifyContent : 'flex-start');
            var wrap = root.getAttribute('data-bf-wrap') || 'scroll';
            var oneLine = wrap === 'scroll' || (wrap === 'grid' && navStyle.flexWrap === 'nowrap');

            root.classList.toggle('bf--nowrap', oneLine);
            root.classList.toggle('bf--wrap', wrap === 'wrap');
            mounted.nav.classList.toggle('bf-nav-scroll', oneLine);
            mounted.nav.classList.toggle('bf-nav-wrap', wrap === 'wrap');
            state.scrollers = oneLine ? [makeScroller(root.querySelector('.bf-brands')), makeScroller(mounted.nav)] : [];

            // The menu now sits in the arrows' wrapper: hide that, not the bare menu.
            if (oneLine && state.branch === mounted.nav) {
                state.branch = state.scrollers[1].wrap;
            }

            // Hide buttons with no products, unless nothing matches at all (then the setup is wrong, not the data).
            forEach(root.querySelectorAll('[data-bf-filter]'), function (control) {
                var selector = control.getAttribute('data-bf-filter');

                control.hidden = matched && root.getAttribute('data-bf-hide-empty') === '1' && !!selector && !count(items, selector);
            });

            var brand = state.brand;
            var sub = state.sub;

            // Start from all products, leaving the URL alone: it may hold the choice to open.
            show('', '', true);
            root.classList.add('bf--ready');

            if (root.hasAttribute('data-bf-more')) {
                loadMore(root, filterRoot, filterRoot.querySelector(getTarget(filterRoot)));
            }

            whenUIkitReady(filterRoot, function () {
                if (brand) {
                    select(brand, sub);
                } else if (useHash) {
                    applyHash();
                }
            });
        }

        document.addEventListener('click', function (e) {
            var control = e.target.closest('[data-bf-brand],[data-bf-sub]');

            if (!control) {
                return;
            }

            if (control.hasAttribute('data-bf-brand') && root.contains(control)) {
                show(control.getAttribute('data-bf-brand'), '');
            } else if (control.hasAttribute('data-bf-sub') && (root.contains(control) || (state.nav && state.nav.contains(control)))) {
                var group = control.closest('[data-bf-subs]') || state.group;

                if (group) {
                    show(group.getAttribute('data-bf-subs'), control.getAttribute('data-bf-sub'));
                }
            }
        });

        if (useHash) {
            window.addEventListener('hashchange', applyHash);
        }

        // The YOOtheme customizer renders the Grid again on every change of its settings.
        var pending = false;

        new MutationObserver(function () {
            if (!pending && (!root.isConnected || (state.filterRoot && !state.filterRoot.isConnected))) {
                pending = true;
                setTimeout(function () {
                    pending = false;

                    if (!root.isConnected || !state.filterRoot || !state.filterRoot.isConnected) {
                        attach();
                    }
                }, 50);
            }
        }).observe(document.body, { childList: true, subtree: true });

        attach();
    }

    function cssEscape(value) {
        return window.CSS && CSS.escape ? CSS.escape(value) : value.replace(/["\\]/g, '\\$&');
    }

    // Clicking a control only filters once UIkit has bound its filter component.
    function whenUIkitReady(filterRoot, fn) {
        var tries = 0;

        (function check() {
            if (window.UIkit && UIkit.getComponent && UIkit.getComponent(filterRoot, 'filter')) {
                fn();
            } else if (tries++ < 100) {
                setTimeout(check, 50);
            }
        })();
    }

    function start() {
        Array.prototype.forEach.call(document.querySelectorAll('[data-bf]'), init);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', start);
    } else {
        start();
    }
})();
