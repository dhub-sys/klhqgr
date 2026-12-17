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

    function init(root) {
        var filterRoot = findFilterRoot(root.getAttribute('data-bf-target'));

        if (!filterRoot) {
            console.warn('[Brand Filter] No YOOtheme Grid with Filter enabled was found. Enable Filter on the Grid element and give it the class set in the module.');
            root.hidden = true;
            return;
        }

        mount(root, filterRoot);

        var useHash = root.getAttribute('data-bf-hash') === '1';
        var brands = root.querySelectorAll('[data-bf-brand]');
        var subGroups = root.querySelectorAll('[data-bf-subs]');

        if (root.getAttribute('data-bf-hide-empty') === '1') {
            var items = getItems(filterRoot);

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
