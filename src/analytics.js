// Visitor stats with GoatCounter (https://www.goatcounter.com): no cookies,
// no personal data, so no consent banner.
//
// Off until <meta name="goatcounter" content="..."> in index.html holds a site
// code (e.g. "shaikidris" for https://shaikidris.goatcounter.com). While it is
// empty this file does nothing and makes no network requests.
//
// When on, it counts the page view (GoatCounter's own script does that) plus
// these events:
//   resume-download/<where>   any a[download] click (top-bar, results, contact)
//   linkedin/<where>, github/<where>, email/<where>
//   contact-form/open, contact-form/sent
//   section/<id>              first time each section is reached per visit
// Skipped for Do Not Track / Global Privacy Control and on localhost
// (tests can opt in with ?analytics-test or window.__analyticsTest = true).
(function () {
  'use strict';

  var meta = document.querySelector('meta[name="goatcounter"]');
  var code = meta ? (meta.getAttribute('content') || '').trim() : '';
  if (!code) return;

  // A bare site code, or a full https endpoint for a custom domain.
  var endpoint = /^https:\/\//.test(code) ? code
    : /^[a-z0-9-]+$/i.test(code) ? 'https://' + code.toLowerCase() + '.goatcounter.com/count'
    : '';
  if (!endpoint) return;

  var nav = navigator;
  if (nav.doNotTrack === '1' || window.doNotTrack === '1' || nav.globalPrivacyControl) return;

  var testing = window.__analyticsTest === true || /[?&]analytics-test(=|&|$)/.test(location.search);
  var host = location.hostname;
  if (!testing && (host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '' || location.protocol === 'file:')) return;

  // Events can happen before count.js arrives: queue them until it does.
  var queue = [];
  function send(path, title) {
    var gc = window.goatcounter;
    if (gc && typeof gc.count === 'function') {
      try { gc.count({ path: path, title: title, event: true }); } catch (e) { /* never break the page */ }
    } else {
      queue.push([path, title]);
    }
  }
  function flush() {
    var q = queue; queue = [];
    q.forEach(function (e) { send(e[0], e[1]); });
  }

  var s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.setAttribute('data-goatcounter', endpoint);
  s.addEventListener('load', flush);
  document.head.appendChild(s);

  // ---------- Clicks ----------
  function where(el) {
    if (el.closest('.topbar')) return 'top-bar';
    if (el.closest('dialog')) return 'contact-form';
    var sec = el.closest('section[id]');
    return sec ? sec.id : 'page';
  }

  // Capture phase: runs even where other handlers stop propagation.
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    var at = where(a);
    if (a.hasAttribute('download')) send('resume-download/' + at, 'Resume download (' + at + ')');
    else if (/linkedin\.com/i.test(href)) send('linkedin/' + at, 'LinkedIn click (' + at + ')');
    else if (/github\.com/i.test(href)) send('github/' + at, 'GitHub click (' + at + ')');
    else if (/^mailto:/i.test(href)) send('email/' + at, 'Email click (' + at + ')');
  }, true);

  // ---------- Contact form (watched, so contact.js stays untouched) ----------
  var dialog = document.getElementById('contact-dialog');
  if (dialog && window.MutationObserver) {
    var wasOpen = dialog.hasAttribute('open');
    var sentCounted = false;
    new MutationObserver(function () {
      var open = dialog.hasAttribute('open');
      if (open && !wasOpen) { sentCounted = false; send('contact-form/open', 'Contact form opened'); }
      wasOpen = open;
    }).observe(dialog, { attributes: true, attributeFilter: ['open'] });

    var status = dialog.querySelector('.contact-status');
    if (status) {
      new MutationObserver(function () {
        if (!sentCounted && /on its way/i.test(status.textContent || '')) {
          sentCounted = true;
          send('contact-form/sent', 'Contact form sent');
        }
      }).observe(status, { childList: true, characterData: true, subtree: true });
    }
  }

  // ---------- Sections reached (any id main.js sets, new ones included) ----------
  var seen = {};
  function section() {
    var id = document.body && document.body.dataset.section;
    if (!id || seen[id]) return;
    seen[id] = true;
    send('section/' + id, 'Reached section: ' + id);
  }
  if (document.body && window.MutationObserver) {
    section();
    new MutationObserver(section).observe(document.body, { attributes: true, attributeFilter: ['data-section'] });
  }
})();
