// Token Launch Radar: the board, a detail view per protocol, and the model panel.
// Plain script, no imports, no network: everything renders from window.RADAR, which main.ts writes.

(function () {
  'use strict';
  var R = window.RADAR;
  var app = document.getElementById('app');
  var meta = document.getElementById('meta');
  if (!R || !app) return;

  var rows = R.rows;
  var bySlug = {};
  rows.forEach(function (r) { bySlug[r.slug] = r; });
  var pricingByCategory = {};
  R.categories.forEach(function (c) { pricingByCategory[c.category === null ? '' : c.category] = c; });

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function commas(n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function usd(n) { return '$' + commas(n); }
  function compact(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return usd(n);
  }
  function pct(v) {
    if (v === null || v === undefined) return '<span class="flat">&mdash;</span>';
    var cls = v > 0 ? 'pos' : v < 0 ? 'neg' : 'flat';
    return '<span class="' + cls + '">' + (v > 0 ? '+' : '') + v.toFixed(2) + '%</span>';
  }
  function mult(v) { return v.toFixed(4) + '&times;'; }
  function confPill(c) { return '<span class="pill ' + c + '">' + c + ' confidence</span>'; }
  function watchPill(on) { return on ? '<span class="pill watch">watchlist</span>' : ''; }
  function catName(c) { return c === null ? 'Uncategorized' : c; }
  function chainList(chains) {
    if (!chains.length) return '&mdash;';
    if (chains.length <= 3) return esc(chains.join(', '));
    return esc(chains.slice(0, 3).join(', ')) + ' +' + (chains.length - 3);
  }

  meta.textContent =
    'Snapshot as of ' + R.as_of + ' · ' + R.snapshot_size + ' protocols scanned · ' + R.universe_size + ' pre-token protocols ranked · ' +
    R.watchlist_size + ' on the house watchlist · ' + R.tokenised_size + ' tokenised protocols priced as comparables · model ' + R.model_version;

  /* ---------------- board view ---------------- */

  var state = { q: '', chain: '', cat: '', wl: false, sort: 'rank', dir: 1 };

  function readBoardParams() {
    var hash = location.hash.replace(/^#\/?/, '');
    var qAt = hash.indexOf('?');
    if (qAt < 0) return;
    var params = new URLSearchParams(hash.slice(qAt + 1));
    state.q = params.get('q') || '';
    state.chain = params.get('chain') || '';
    state.cat = params.get('cat') || '';
    state.wl = params.get('wl') === '1';
    if (params.get('sort')) state.sort = params.get('sort');
    if (params.get('dir')) state.dir = params.get('dir') === '-1' ? -1 : 1;
  }

  function chainOptions() {
    var counts = {};
    rows.forEach(function (r) { r.chains.forEach(function (c) { counts[c] = (counts[c] || 0) + 1; }); });
    return Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || (a < b ? -1 : 1); });
  }
  function categoryOptions() {
    var seen = {};
    rows.forEach(function (r) { seen[catName(r.category)] = true; });
    return Object.keys(seen).sort();
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var out = rows.filter(function (r) {
      if (state.wl && !r.watchlist) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.cat && catName(r.category) !== state.cat) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    var dir = state.dir;
    var val = function (r) {
      if (key === 'name') return r.name.toLowerCase();
      if (key === 'tvl') return r.tvl_usd;
      if (key === 'change') return r.change_7d === null ? -Infinity : r.change_7d;
      if (key === 'implied') return r.implied_value_usd;
      if (key === 'multiple') return r.implied_value_usd / r.tvl_usd;
      return r.rank;
    };
    out.sort(function (a, b) {
      var va = val(a), vb = val(b);
      if (va < vb) return -dir;
      if (va > vb) return dir;
      return a.rank - b.rank;
    });
    return out;
  }

  var COLUMNS = [
    { key: 'rank', label: 'Rank', num: true },
    { key: 'name', label: 'Protocol', num: false },
    { key: 'cat', label: 'Category', num: false, sortable: false },
    { key: 'chains', label: 'Chains', num: false, sortable: false },
    { key: 'tvl', label: 'TVL', num: true },
    { key: 'change', label: '7d', num: true },
    { key: 'implied', label: 'Implied value', num: true },
    { key: 'multiple', label: 'Multiple', num: true },
    { key: 'conf', label: 'Confidence', num: false, sortable: false },
  ];

  function boardHtml() {
    var chains = chainOptions().map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var cats = categoryOptions().map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var heads = COLUMNS.map(function (col) {
      if (col.sortable === false) return '<th class="' + (col.num ? 'num' : '') + '">' + col.label + '</th>';
      var arrow = state.sort === col.key ? ' <span class="arrow">' + (state.dir === 1 ? '&#9650;' : '&#9660;') + '</span>' : '';
      return '<th class="sortable ' + (col.num ? 'num' : '') + '" data-sort="' + col.key + '">' + col.label + arrow + '</th>';
    }).join('');
    return (
      '<section class="toolbar">' +
      '<label>Search<input type="search" id="f-q" placeholder="Protocol name or slug" value="' + esc(state.q) + '"></label>' +
      '<label>Chain<select id="f-chain"><option value="">All chains</option>' + chains + '</select></label>' +
      '<label>Category<select id="f-cat"><option value="">All categories</option>' + cats + '</select></label>' +
      '<label class="check"><input type="checkbox" id="f-wl"' + (state.wl ? ' checked' : '') + '> Watchlist only (' + R.watchlist_size + ')</label>' +
      '<span class="count" id="count"></span>' +
      '</section>' +
      '<div class="board-wrap"><table class="board"><thead><tr>' + heads + '</tr></thead><tbody id="tbody"></tbody></table></div>' +
      modelHtml()
    );
  }

  function rowHtml(r) {
    return (
      '<tr>' +
      '<td class="rank">' + r.rank + '</td>' +
      '<td><a class="name" href="#/p/' + esc(r.slug) + '">' + esc(r.name) + '</a> ' + watchPill(r.watchlist) + '</td>' +
      '<td class="cat">' + esc(catName(r.category)) + '</td>' +
      '<td class="chains">' + chainList(r.chains) + '</td>' +
      '<td class="num" title="' + usd(r.tvl_usd) + '">' + compact(r.tvl_usd) + '</td>' +
      '<td class="num">' + pct(r.change_7d) + '</td>' +
      '<td class="num" title="' + usd(r.implied_value_usd) + '"><b>' + compact(r.implied_value_usd) + '</b></td>' +
      '<td class="num">' + mult(r.implied_value_usd / r.tvl_usd) + '</td>' +
      '<td>' + confPill(r.model.confidence) + '</td>' +
      '</tr>'
    );
  }

  function paintRows() {
    var list = filtered();
    var tbody = document.getElementById('tbody');
    var count = document.getElementById('count');
    if (!tbody || !count) return;
    tbody.innerHTML = list.length ? list.map(rowHtml).join('') : '<tr><td colspan="9"><div class="empty">No protocol matches these filters. Loosen them and the radar sweeps again.</div></td></tr>';
    count.textContent = 'Showing ' + list.length + ' of ' + rows.length + ' protocols';
  }

  function syncHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.chain) p.set('chain', state.chain);
    if (state.cat) p.set('cat', state.cat);
    if (state.wl) p.set('wl', '1');
    if (state.sort !== 'rank') { p.set('sort', state.sort); p.set('dir', String(state.dir)); }
    var s = p.toString();
    history.replaceState(null, '', '#/' + (s ? '?' + s : ''));
  }

  function renderBoard() {
    readBoardParams();
    app.innerHTML = boardHtml();
    app.setAttribute('aria-busy', 'false');
    bindBoard();
  }

  function bindBoard() {
    paintRows();
    document.getElementById('f-q').addEventListener('input', function (e) { state.q = e.target.value; paintRows(); syncHash(); });
    document.getElementById('f-chain').addEventListener('change', function (e) { state.chain = e.target.value; paintRows(); syncHash(); });
    document.getElementById('f-cat').addEventListener('change', function (e) { state.cat = e.target.value; paintRows(); syncHash(); });
    document.getElementById('f-wl').addEventListener('change', function (e) { state.wl = e.target.checked; paintRows(); syncHash(); });
    Array.prototype.forEach.call(app.querySelectorAll('th.sortable'), function (th) {
      th.addEventListener('click', function () {
        var key = th.getAttribute('data-sort');
        if (state.sort === key) state.dir = -state.dir;
        else { state.sort = key; state.dir = key === 'name' ? 1 : -1; }
        app.innerHTML = boardHtml();
        bindBoard();
        syncHash();
      });
    });
  }

  function modelHtml() {
    return (
      '<section class="model"><h2>How the radar prices a launch</h2>' +
      '<p class="formula">implied = TVL &times; category multiple &times; momentum &times; longevity</p>' +
      '<ul>' +
      '<li><b>Category multiple.</b> For each category, the median market-cap-to-TVL ratio of the tokenised protocols in it (' +
      R.tokenised_size + ' priced in this snapshot). A category with fewer than 3 tokenised peers falls back to the global median, ' +
      mult(R.global_multiple) + ', and its rows are marked low confidence.</li>' +
      '<li><b>Momentum.</b> 1 + the protocol&rsquo;s 7-day TVL change, clamped between &minus;50% and +100%, times 0.25. Unreported change counts as 1.</li>' +
      '<li><b>Longevity.</b> 0.85 plus 0.30 for every four years the protocol has run while recording no token, capped at four years. Unreported listing day counts as 1.</li>' +
      '<li><b>Coverage.</b> The board ranks every protocol that records no token and is not a wrapped, staked, bridged or exchange product of one that trades: ' +
      R.universe_size + ' protocols, the house watchlist of ' + R.watchlist_size + ' included. Protocols whose token already trades are priced by the market, never by this model, and are kept off the board.</li>' +
      '</ul>' +
      '<p>Every factor is quoted to 4 decimals and the value is rounded once, at the end, so the arithmetic on each protocol&rsquo;s page is the arithmetic that produced the board.</p>' +
      '</section>'
    );
  }

  /* ---------------- detail view ---------------- */

  function peersHtml(r) {
    var pricing = pricingByCategory[r.category === null ? '' : r.category];
    if (!pricing || pricing.peer_count === 0) {
      return '<p class="note">No tokenised protocol in this category records a market cap, so the global median multiple across ' +
        R.global_peer_count + ' tokenised protocols is used.</p>';
    }
    var head = pricing.basis === 'category'
      ? '<p class="note">' + esc(catName(r.category)) + ' has ' + pricing.peer_count + ' tokenised peers in the snapshot; their median market-cap-to-TVL ratio prices this row.</p>'
      : '<p class="note">' + esc(catName(r.category)) + ' has only ' + pricing.peer_count + ' tokenised peer' + (pricing.peer_count === 1 ? '' : 's') +
        ' in the snapshot, fewer than 3, so the global median across ' + R.global_peer_count + ' tokenised protocols prices this row. Its own peers:</p>';
    var body = pricing.peers.map(function (p) {
      return '<tr><td>' + esc(p.name) + '</td><td class="num">' + compact(p.mcap_usd) + '</td><td class="num">' + compact(p.tvl_usd) + '</td><td class="num">' + mult(p.multiple) + '</td></tr>';
    }).join('');
    return head + '<table class="peers"><thead><tr><th>Tokenised peer</th><th class="num">Market cap</th><th class="num">TVL</th><th class="num">Mcap / TVL</th></tr></thead><tbody>' + body + '</tbody></table>';
  }

  function renderDetail(slug) {
    var r = bySlug[slug];
    if (!r) { renderBoard(); return; }
    var m = r.model;
    var base = Math.round(r.tvl_usd * m.multiple);
    var afterMomentum = Math.round(base * m.momentum_factor);
    var ageText = r.age_days === null ? 'not reported' : commas(r.age_days) + ' days';
    var listedText = r.listed_at === null ? 'not reported' : r.listed_at;
    app.innerHTML =
      '<a class="back" href="#/">&larr; Back to the board</a>' +
      '<div class="detail-head"><span class="rank">#' + r.rank + '</span><h2>' + esc(r.name) + '</h2>' + watchPill(r.watchlist) + confPill(m.confidence) + '</div>' +
      '<div class="grid">' +
      '<section class="card"><h3>The record</h3><dl class="stats">' +
      '<div><dt>TVL</dt><dd>' + usd(r.tvl_usd) + '</dd></div>' +
      '<div><dt>7-day TVL change</dt><dd>' + (r.change_7d === null ? 'not reported' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(2) + '%') + '</dd></div>' +
      '<div><dt>Category</dt><dd>' + esc(catName(r.category)) + '</dd></div>' +
      '<div><dt>Chains</dt><dd>' + esc(r.chains.length ? r.chains.join(', ') : 'not reported') + '</dd></div>' +
      '<div><dt>Tracked since</dt><dd>' + listedText + '</dd></div>' +
      '<div><dt>Running with no token recorded</dt><dd>' + ageText + '</dd></div>' +
      '<div><dt>Token status</dt><dd>records no token</dd></div>' +
      '<div><dt>Implied value</dt><dd>' + usd(r.implied_value_usd) + '</dd></div>' +
      '</dl></section>' +
      '<section class="card"><h3>How the value is worked out</h3><div class="math">' +
      '<div class="line"><span>TVL</span><span>' + usd(r.tvl_usd) + '</span></div>' +
      '<div class="line"><span>&times; ' + (m.basis === 'category' ? 'category' : 'global') + ' median multiple</span><span>' + m.multiple.toFixed(4) + '</span></div>' +
      '<div class="line"><span>= base value</span><span>' + usd(base) + '</span></div>' +
      '<div class="line"><span>&times; momentum (7d ' + (r.change_7d === null ? 'unreported' : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(2) + '%') + ')</span><span>' + m.momentum_factor.toFixed(4) + '</span></div>' +
      '<div class="line"><span>= after momentum</span><span>' + usd(afterMomentum) + '</span></div>' +
      '<div class="line"><span>&times; longevity (' + ageText + ')</span><span>' + m.longevity_factor.toFixed(4) + '</span></div>' +
      '<div class="line total"><span>Implied value</span><span>' + usd(r.implied_value_usd) + '</span></div>' +
      '<p class="note">Factors are quoted to 4 decimals and the board rounds once, at the end, so a hand check can differ by a dollar. The multiple is the entry&rsquo;s own claim from the snapshot&rsquo;s figures, not a prediction.</p>' +
      '</div>' + peersHtml(r) + '</section>' +
      '<section class="card"><h3>Farm plan</h3><ol class="farm">' +
      r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
      '</ol></section>' +
      '</div>';
    app.setAttribute('aria-busy', 'false');
    window.scrollTo(0, 0);
  }

  /* ---------------- router ---------------- */

  function route() {
    var hash = location.hash || '#/';
    var m = hash.match(/^#\/p\/(.+)$/);
    if (m) renderDetail(decodeURIComponent(m[1]));
    else renderBoard();
  }
  window.addEventListener('hashchange', route);
  route();
})();
