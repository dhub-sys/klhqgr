/**
 * Brand Filter for a YOOtheme Pro Grid element.
 *
 * The Grid element must have its Filter enabled, with each item's Tags field
 * mapped to the article's category (see README). YOOtheme then wraps the grid
 * in a UIkit `uk-filter` container and writes each item's tags into data-tag.
 *
 * This script moves the module's buttons into that container in place of
 * YOOtheme's own tag menu. The buttons are ordinary `uk-filter-control`s, so
 * UIkit does the filtering and its animation; the script only shows the
 * subcategories of the chosen brand and marks the current choice.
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

    // The items of the grid: the children of the uk-filter target (YOOtheme uses .js-filter).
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

    // Take YOOtheme's tag menu out, and put the filter where it was.
    function mount(root, filterRoot) {
        var menus = [];

        Array.prototype.forEach.call(filterRoot.querySelectorAll('[uk-filter-control],[data-uk-filter-control]'), function (control) {
            if (root.contains(control)) {
                return;
            }

            var menu = control.closest('ul') || control.parentNode;

            if (menus.indexOf(menu) === -1) {
                menus.push(menu);
            }
        });

        if (menus.length) {
            menus[0].parentNode.insertBefore(root, menus[0]);
            menus.forEach(function (menu) {
                menu.parentNode && menu.parentNode.removeChild(menu);
            });
        } else {
            filterRoot.insertBefore(root, filterRoot.firstChild);
        }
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

    function init(root) {
        var filterRoot = findFilterRoot(root.getAttribute('data-bf-target'));

        if (!filterRoot) {
            console.warn('[Brand Filter] No YOOtheme Grid with Filter enabled was found. Enable Filter on the Grid element and give it the class set in the module.');
            root.hidden = true;
            return;
        }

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
                console.warn(
                    '[Brand Filter] The module is set to Category › ' + wanted + ', but the grid\'s tags are Category › ' +
                        detected + ' values. Using ' + detected + '. Set "Τι έχει αντιστοιχιστεί στα Tags" to Αυτόματα.'
                );
            }

            mode = detected || (wanted === 'auto' ? 'id' : wanted);
        }

        useMode(root, attr, mode);

        if (!matched) {
            console.warn(
                '[Brand Filter] None of the grid\'s tags matches the brand categories or their subcategories, so the filter cannot work. ' +
                    'Check that the product categories sit inside their brand category, and that the Tags field of the Grid items ' +
                    'is mapped to the article\'s Category › ID. Tags found on the grid:',
                Object.keys(tags).slice(0, 20)
            );
        }

        mount(root, filterRoot);

        var useHash = root.getAttribute('data-bf-hash') === '1';
        var brands = root.querySelectorAll('[data-bf-brand]');
        var subGroups = root.querySelectorAll('[data-bf-subs]');

        // Hide buttons with no products, unless nothing matches at all (then the setup is wrong, not the data).
        if (matched && root.getAttribute('data-bf-hide-empty') === '1') {
            Array.prototype.forEach.call(root.querySelectorAll('[data-bf-filter]'), function (control) {
                var selector = control.getAttribute('data-bf-filter');

                if (selector && !count(items, selector)) {
                    control.hidden = true;
                }
            });
        }

        function setPressed(control, on) {
            control.classList.toggle('bf-current', on);
            control.setAttribute('aria-pressed', on ? 'true' : 'false');
        }

        function show(brandAlias, subAlias) {
            Array.prototype.forEach.call(brands, function (brand) {
                setPressed(brand, brand.getAttribute('data-bf-brand') === brandAlias);
            });

            Array.prototype.forEach.call(subGroups, function (group) {
                var open = brandAlias !== '' && group.getAttribute('data-bf-subs') === brandAlias;

                if (open && group.hidden) {
                    group.hidden = false;
                    group.classList.remove('bf-subs--in');
                    void group.offsetWidth;
                    group.classList.add('bf-subs--in');
                } else if (!open) {
                    group.hidden = true;
                }

                Array.prototype.forEach.call(group.querySelectorAll('[data-bf-sub]'), function (sub) {
                    setPressed(sub, open && sub.getAttribute('data-bf-sub') === subAlias);
                });
            });

            root.classList.toggle('bf--has-brand', brandAlias !== '');

            if (useHash && window.history && history.replaceState) {
                var hash = brandAlias ? '#' + brandAlias + (subAlias ? '/' + subAlias : '') : ' ';
                history.replaceState(null, '', hash === ' ' ? location.pathname + location.search : hash);
            }
        }

        root.addEventListener('click', function (e) {
            var control = e.target.closest('[data-bf-brand],[data-bf-sub]');

            if (!control || !root.contains(control)) {
                return;
            }

            if (control.hasAttribute('data-bf-brand')) {
                show(control.getAttribute('data-bf-brand'), '');
            } else {
                var group = control.closest('[data-bf-subs]');
                show(group.getAttribute('data-bf-subs'), control.getAttribute('data-bf-sub'));
            }
        });

        // Open the choice written in the URL, e.g. #nicochem or #nicochem/sapounia.
        function applyHash() {
            var parts = decodeURIComponent(location.hash.replace(/^#/, '')).split('/');
            var brand = parts[0] ? root.querySelector('[data-bf-brand="' + cssEscape(parts[0]) + '"]') : null;

            if (!brand) {
                return false;
            }

            var sub = null;

            if (parts[1]) {
                var group = root.querySelector('[data-bf-subs="' + cssEscape(parts[0]) + '"]');
                sub = group && group.querySelector('[data-bf-sub="' + cssEscape(parts[1]) + '"]');
            }

            // The click goes through UIkit (filtering) and the listener above (buttons, URL).
            (sub || brand).click();

            return true;
        }

        if (useHash) {
            whenUIkitReady(filterRoot, applyHash);
            window.addEventListener('hashchange', applyHash);
        }

        root.classList.add('bf--ready');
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
