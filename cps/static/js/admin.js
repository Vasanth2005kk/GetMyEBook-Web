/*
 * GetMyEbook Admin — UI shell behaviour
 * Sidebar, theme, user menu, toasts, confirm dialogs and loading states.
 * Purely presentational: no admin endpoint is called from here except the
 * read-only AWS storage-status lookup used on the dashboard stat card.
 */
(function (window, document, $) {
    'use strict';

    var root = document.documentElement;
    var body = document.body;
    var LS_THEME = 'getmyebook-admin-theme';
    var LS_SIDEBAR = 'getmyebook-admin-sidebar';

    function lsGet(key) { try { return window.localStorage.getItem(key); } catch (e) { return null; } }
    function lsSet(key, val) { try { window.localStorage.setItem(key, val); } catch (e) { /* ignore */ } }
    function isDesktop() { return window.matchMedia('(min-width: 1024px)').matches; }
    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    /* ------------------------------------------------------------------ */
    /* Theme                                                               */
    /* ------------------------------------------------------------------ */
    var themeBtn = document.getElementById('adm-theme-toggle');
    function applyTheme(theme) {
        root.setAttribute('data-admin-theme', theme);
        if (themeBtn) {
            var icon = themeBtn.querySelector('i');
            if (icon) { icon.className = theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon'; }
            themeBtn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
            themeBtn.setAttribute('title', theme === 'dark' ? 'Light mode' : 'Dark mode');
        }
    }
    applyTheme(root.getAttribute('data-admin-theme') === 'dark' ? 'dark' : 'light');
    if (themeBtn) {
        themeBtn.addEventListener('click', function () {
            var next = root.getAttribute('data-admin-theme') === 'dark' ? 'light' : 'dark';
            applyTheme(next);
            lsSet(LS_THEME, next);
        });
    }

    /* ------------------------------------------------------------------ */
    /* Sidebar (collapse on desktop, drawer on tablet/mobile)              */
    /* ------------------------------------------------------------------ */
    var sideToggle = document.getElementById('adm-sidebar-toggle');
    var overlay = document.getElementById('adm-overlay');
    var sideClose = document.getElementById('adm-sidebar-close');

    if (lsGet(LS_SIDEBAR) === 'collapsed') { body.classList.add('adm-collapsed'); }

    function closeDrawer() { body.classList.remove('adm-drawer-open'); }
    if (sideToggle) {
        sideToggle.addEventListener('click', function () {
            if (isDesktop()) {
                body.classList.toggle('adm-collapsed');
                lsSet(LS_SIDEBAR, body.classList.contains('adm-collapsed') ? 'collapsed' : 'expanded');
            } else {
                body.classList.toggle('adm-drawer-open');
            }
        });
    }
    if (overlay) { overlay.addEventListener('click', closeDrawer); }
    if (sideClose) { sideClose.addEventListener('click', closeDrawer); }
    window.addEventListener('resize', function () { if (isDesktop()) { closeDrawer(); } });

    // Tooltips for the collapsed icon rail
    var tip = null;
    $(document).on('mouseenter', '.adm-collapsed .adm-nav-link', function () {
        if (!isDesktop()) { return; }
        var text = $(this).find('.adm-nav-text').text().trim();
        if (!text) { return; }
        if (!tip) { tip = document.createElement('div'); tip.className = 'adm-rail-tip'; body.appendChild(tip); }
        var r = this.getBoundingClientRect();
        tip.textContent = text;
        tip.style.left = (r.right + 10) + 'px';
        tip.style.top = (r.top + r.height / 2 - 14) + 'px';
        tip.classList.add('show');
    }).on('mouseleave', '.adm-collapsed .adm-nav-link', function () {
        if (tip) { tip.classList.remove('show'); }
    });

    /* ------------------------------------------------------------------ */
    /* User menu                                                           */
    /* ------------------------------------------------------------------ */
    var userBtn = document.getElementById('adm-user-btn');
    var userMenu = document.getElementById('adm-user-menu');
    function setMenu(open) {
        if (!userMenu) { return; }
        userMenu.classList.toggle('open', open);
        if (userBtn) { userBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); }
    }
    if (userBtn && userMenu) {
        userBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            setMenu(!userMenu.classList.contains('open'));
        });
        document.addEventListener('click', function (e) {
            if (!userMenu.contains(e.target)) { setMenu(false); }
        });
    }
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { setMenu(false); closeDrawer(); }
        // "/" focuses the library search, like most SaaS apps
        if (e.key === '/' && !/input|textarea|select/i.test((e.target.tagName || '')) && !e.target.isContentEditable) {
            var s = document.getElementById('query-admin');
            if (s && s.offsetParent !== null) { e.preventDefault(); s.focus(); }
        }
    });

    /* ------------------------------------------------------------------ */
    /* Toasts                                                              */
    /* ------------------------------------------------------------------ */
    var ICONS = { success: 'fa-check', danger: 'fa-xmark', warning: 'fa-exclamation', info: 'fa-info' };
    function toastContainer() {
        var c = document.getElementById('adm-toasts');
        if (!c) {
            c = document.createElement('div');
            c.id = 'adm-toasts';
            c.className = 'adm-toasts';
            c.setAttribute('aria-live', 'polite');
            body.appendChild(c);
        }
        return c;
    }

    function normaliseType(type) {
        type = (type || 'info').toLowerCase();
        if (type === 'error') { return 'danger'; }
        return ICONS[type] ? type : 'info';
    }

    /**
     * AdminUI.toast(message, type, opts)
     *   type: success | danger | error | warning | info
     *   opts: { html: bool, sub: string, duration: ms }
     */
    function toast(message, type, opts) {
        opts = opts || {};
        type = normaliseType(type);
        var duration = opts.duration || (type === 'danger' ? 8000 : 5000);
        var el = document.createElement('div');
        el.className = 'adm-toast ' + type;
        el.setAttribute('role', type === 'danger' ? 'alert' : 'status');
        el.innerHTML =
            '<span class="adm-toast-icon"><i class="fas ' + ICONS[type] + '"></i></span>' +
            '<div class="adm-toast-body">' + (opts.html ? message : escapeHtml(message)) +
            (opts.sub ? '<span class="sub">' + escapeHtml(opts.sub) + '</span>' : '') + '</div>' +
            '<button type="button" class="adm-toast-close" aria-label="Close"><i class="fas fa-times"></i></button>' +
            '<span class="adm-toast-bar" style="animation-duration:' + duration + 'ms"></span>';
        toastContainer().appendChild(el);

        var remaining = duration, started = Date.now(), timer;
        function dismiss() {
            clearTimeout(timer);
            el.classList.add('leaving');
            setTimeout(function () { if (el.parentNode) { el.parentNode.removeChild(el); } }, 260);
        }
        function start() { started = Date.now(); timer = setTimeout(dismiss, remaining); }
        el.addEventListener('mouseenter', function () { clearTimeout(timer); remaining -= Date.now() - started; });
        el.addEventListener('mouseleave', start);
        el.querySelector('.adm-toast-close').addEventListener('click', dismiss);
        start();
        return el;
    }

    /* ------------------------------------------------------------------ */
    /* Confirm dialog (Promise based, Bootstrap 3 modal)                   */
    /* ------------------------------------------------------------------ */
    function confirmDialog(opts) {
        if (typeof opts === 'string') { opts = { message: opts }; }
        opts = opts || {};
        var strings = window.ADMIN_UI_STRINGS || {};
        var danger = opts.danger !== false;
        return new Promise(function (resolve) {
            if (!$ || !$.fn || !$.fn.modal) { resolve(window.confirm(opts.message || '')); return; }
            var $m = $(
                '<div class="modal fade adm-confirm" tabindex="-1" role="dialog" aria-modal="true">' +
                '<div class="modal-dialog modal-sm" role="document"><div class="modal-content">' +
                '<div class="modal-body" style="padding:24px 24px 8px;">' +
                '<div style="display:flex;gap:14px;align-items:flex-start;">' +
                '<span class="adm-ico ' + (danger ? 'red' : '') + '" style="flex-shrink:0;"><i class="fas ' + (danger ? 'fa-triangle-exclamation' : 'fa-circle-question') + '"></i></span>' +
                '<div><h4 class="modal-title" style="margin:2px 0 6px;"></h4><p class="adm-confirm-msg" style="margin:0;color:var(--adm-text-2);"></p></div>' +
                '</div></div>' +
                '<div class="modal-footer" style="background:transparent;border:0;padding:18px 24px 22px;">' +
                '<button type="button" class="btn btn-default adm-confirm-no"></button>' +
                '<button type="button" class="btn ' + (danger ? 'btn-danger adm-solid' : 'btn-primary') + ' adm-confirm-yes"></button>' +
                '</div></div></div></div>'
            );
            $m.find('.modal-title').text(opts.title || strings.confirmTitle || 'Are you sure?');
            $m.find('.adm-confirm-msg').text(opts.message || '');
            $m.find('.adm-confirm-no').text(opts.cancelText || strings.cancel || 'Cancel');
            $m.find('.adm-confirm-yes').text(opts.confirmText || (danger ? (strings.delete || 'Delete') : (strings.ok || 'OK')));
            var result = false;
            $m.on('click', '.adm-confirm-yes', function () { result = true; $m.modal('hide'); });
            $m.on('click', '.adm-confirm-no', function () { $m.modal('hide'); });
            $m.on('shown.bs.modal', function () { $m.find('.adm-confirm-yes').trigger('focus'); });
            $m.on('hidden.bs.modal', function () { $m.remove(); resolve(result); });
            $('body').append($m);
            $m.modal({ backdrop: true, keyboard: true, show: true });
        });
    }

    /* ------------------------------------------------------------------ */
    /* Turn legacy AJAX alerts into toasts                                  */
    /* main.js inserts '<div class="row-fluid"><div class="alert ...">'     */
    /* right after ".navbar"; our hidden anchor carries that class.         */
    /* ------------------------------------------------------------------ */
    var anchor = document.querySelector('.adm-flash-anchor');
    if (anchor && anchor.parentNode && window.MutationObserver) {
        new MutationObserver(function (mutations) {
            mutations.forEach(function (m) {
                Array.prototype.forEach.call(m.addedNodes, function (node) {
                    if (node.nodeType !== 1 || !node.classList.contains('row-fluid')) { return; }
                    var alert = node.querySelector('.alert');
                    if (!alert) { return; }
                    var type = (alert.className.match(/alert-(success|danger|warning|info)/) || [])[1] || 'info';
                    toast(alert.innerHTML, type, { html: true });
                    node.parentNode.removeChild(node);
                });
            });
        }).observe(anchor.parentNode, { childList: true });
    }

    // Native alert() in admin pages becomes a non-blocking toast
    window.alert = function (msg) { toast(msg, /error|fail|unable|could not/i.test(String(msg)) ? 'danger' : 'info'); };

    /* ------------------------------------------------------------------ */
    /* Loading state on regular (non-AJAX) form submits                    */
    /* ------------------------------------------------------------------ */
    var lastSubmitter = null;
    document.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('button[type="submit"], input[type="submit"]');
        if (b) { lastSubmitter = b; }
    }, true);
    document.addEventListener('submit', function (e) {
        var form = e.target;
        if (e.defaultPrevented || !form.closest || !form.closest('.adm-content')) { return; }
        var btn = (e.submitter) || (lastSubmitter && form.contains(lastSubmitter) ? lastSubmitter : null);
        if (btn && btn.classList.contains('btn')) {
            // Defer so the button's name/value is still sent with the form
            setTimeout(function () { btn.classList.add('is-loading'); }, 0);
        }
    });
    window.addEventListener('pageshow', function () {
        $('.btn.is-loading').removeClass('is-loading');
    });

    /* ------------------------------------------------------------------ */
    /* Dashboard: upload-storage stat (read-only lookup)                    */
    /* ------------------------------------------------------------------ */
    var storageStat = document.getElementById('adm-stat-storage');
    if (storageStat && window.fetch) {
        var url = storageStat.getAttribute('data-url');
        var valEl = storageStat.querySelector('.adm-stat-value');
        var metaEl = storageStat.querySelector('.adm-stat-meta');
        var s = window.ADMIN_UI_STRINGS || {};
        fetch(url, { credentials: 'same-origin' }).then(function (r) {
            if (!r.ok) { throw new Error(r.status); }
            return r.json();
        }).then(function (json) {
            var count = 0;
            $.each(json.stored_files || {}, function (_, v) { count += (v && v.count) || 0; });
            if (json.active) {
                valEl.textContent = 'AWS S3';
                metaEl.innerHTML = '<span class="adm-pill on">' + escapeHtml(s.active || 'Active') + '</span> ' +
                    escapeHtml(count.toLocaleString()) + ' ' + escapeHtml(s.filesInS3 || 'files in S3');
            } else {
                valEl.textContent = s.local || 'Local';
                metaEl.innerHTML = '<span class="adm-pill off">' + escapeHtml(s.s3Off || 'S3 off') + '</span> ' +
                    escapeHtml(s.localFolder || 'Library folder');
            }
        }).catch(function () {
            valEl.textContent = '—';
            metaEl.textContent = s.unavailable || 'Status unavailable';
        });
    }

    /* ------------------------------------------------------------------ */
    /* Modals: render at <body> level so the backdrop never covers them    */
    /* (ids are unchanged, so every existing handler keeps working)        */
    /* ------------------------------------------------------------------ */
    $(document).on('show.bs.modal', '.modal', function () {
        if (this.parentNode !== document.body) { document.body.appendChild(this); }
    });

    /* ------------------------------------------------------------------ */
    /* Public API                                                          */
    /* ------------------------------------------------------------------ */
    window.AdminUI = { toast: toast, confirm: confirmDialog, escapeHtml: escapeHtml };

})(window, document, window.jQuery);
