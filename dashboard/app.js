// Token Launch Radar: the board, a detail view per protocol, and the evidence panels.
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
  var VERDICTS = ['ROBUST', 'FARM', 'MARGINAL', 'SKIP'];
  var verdictOrder = { ROBUST: 0, FARM: 1, MARGINAL: 2, SKIP: 3 };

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
  function oddsPct(o) { return (o * 100).toFixed(1) + '%'; }
  function miss(v) { return '&times;' + v.toFixed(2); }
  function verdictPill(v) { return '<span class="pill v-' + v.toLowerCase() + '">' + v + '</span>'; }
  function watchPill(on) { return on ? '<span class="pill watch">watchlist</span>' : ''; }
  function catName(c) { return c === null ? 'Uncategorized' : c; }
  function signed(v) { return (v > 0 ? '+' : '') + v.toFixed(4); }

  meta.textContent =
    'Snapshot as of ' + R.as_of + ' · ' + R.snapshot_size + ' protocols scanned · ' + R.universe_size + ' pre-token protocols ranked · ' +
    R.watchlist_size + ' on the house watchlist · model ' + R.model_version + ': a fitted value curve times fitted token odds';

  /* ---------------- evidence panels ---------------- */

  function evidenceHtml() {
    var v = R.value;
    var o = R.odds;
    var a = R.accounting;
    var vc = R.verdict_counts;
    var worth = vc.ROBUST + vc.FARM;
    var termLines = v.terms.map(function (t) {
      return '<li><b>' + esc(t.label) + '</b> — ' + (t.kept ? 'kept' : 'dropped') +
        ': leave-one-out ' + miss(t.loo_before) + ' &rarr; ' + miss(t.loo_after) +
        ', walk-forward ' + miss(t.wf_before) + ' &rarr; ' + miss(t.wf_after) + '.</li>';
    }).join('');
    var coefLines = o.coefficients.map(function (c) {
      return '<li><b>' + esc(c.label) + '</b>: ' + signed(c.value) + ' log-odds.</li>';
    }).join('');
    return (
      '<section class="evidence">' +
      '<div class="panel"><h2>Value model — fitted, then tested held-out</h2>' +
      '<p>A log-log size curve fitted by ridge regression on the ' + v.peers + ' clean comps: tokenised peers that are not themselves versioned, wrapped or exchange products of another token ' +
      '(drawn from the ' + v.full_peers + ' tokenised peers whose recorded cap is positive, of ' + R.global_peer_count + ' tokenised protocols that record one). ' +
      'The flat median multiple of a plain comparables board, scored on the same clean comps, misses by ' + miss(v.flat_miss) + '.</p>' +
      '<p class="big">Held-out miss: ' + miss(v.loo_miss) + ' leave-one-out · ' + miss(v.wf_miss) + ' walk-forward</p>' +
      '<p>Walk-forward fits on the older-listed of the ' + v.dated_peers + ' dated peers and scores the newer. A term was kept only when it lowered both misses:</p>' +
      '<ul>' + termLines + '</ul>' +
      '<p>The same term selection on all ' + v.full_peers + ' positive-cap peers — the primary fit of this board&rsquo;s previous version — kept ' + esc(v.full_terms) + ' and missed ' +
      miss(v.full_loo_miss) + ' leave-one-out · ' + miss(v.full_wf_miss) + ' walk-forward. The clean-comp fit above is the primary here: it prices a launch from whole protocols, not from products of other protocols, and on this snapshot both held-out tests favour it.</p></div>' +
      '<div class="panel"><h2>Token odds — who records a token at all</h2>' +
      '<p>A logistic fit over all ' + R.snapshot_size + ' protocols: ' + (o.base_rate * 100).toFixed(1) + '% of them record a token. ' +
      'Implied value is the launch value times these odds, so a large protocol the model thinks will stay tokenless ranks below a smaller one likely to launch.</p>' +
      '<p class="big">Brier score: ' + o.brier_loo.toFixed(4) + ' leave-one-out · ' + o.brier_wf.toFixed(4) + ' walk-forward · ' + o.brier_base.toFixed(4) + ' for the base rate</p>' +
      '<ul>' + coefLines + '</ul>' +
      '<p>The category term carries each category&rsquo;s own smoothed token rate; the rest is size, age, growth and reach.</p></div>' +
      '<div class="panel"><h2>Range honesty — the calibrated band</h2>' +
      '<p>Each row&rsquo;s band is its implied value spread by the value model&rsquo;s walk-forward residuals: the errors the fit made on peers it had never seen, each predicted from older-listed peers only. The band is the tightest interval that covers ' + (v.band_target * 100).toFixed(0) + '% of those residuals.</p>' +
      '<p class="big">The band held ' + (v.band_cover_loo * 100).toFixed(0) + '% (leave-one-out) · ' + (v.band_cover_wf * 100).toFixed(0) + '% (walk-forward) of held-out peers, against the ' + (v.band_target * 100).toFixed(0) + '% it was calibrated to hold</p>' +
      '<p>A band that held far more than its calibration target would be too wide to mean anything; far less, and it would be false precision. This one is printed with its own score.</p></div>' +
      '<div class="panel"><h2>Farm verdicts — at one stated plan size</h2>' +
      '<p>Every plan is costed at 0.02% of the protocol&rsquo;s TVL (min $250, max $5,000). Farmers are assumed to supply a quarter of TVL between them, and a launch to give 5% of its value to early users; the plan&rsquo;s expected share is valued at the board&rsquo;s own odds and launch value, against the plan&rsquo;s gas over its horizon.</p>' +
      '<p class="big">' + worth + ' of ' + R.universe_size + ' worth farming at this size: ' + vc.ROBUST + ' ROBUST · ' + vc.FARM + ' FARM · ' + vc.MARGINAL + ' MARGINAL · ' + vc.SKIP + ' SKIP</p>' +
      '<p>Verdicts are per row, on the board and on each protocol&rsquo;s page, with the net dollars and dollars per hour shown.</p></div>' +
      '</section>' +
      '<section class="ledger"><h2>Protocol accounting — every one of the ' + a.total + ', once</h2>' +
      '<p>' + a.tokenised + ' already record a token and are priced by the market, never by this board · ' + a.ranked + ' ranked above · ' +
      a.set_aside + ' set aside by the house rules (' + a.reasons.category + ' in wrapped, staked, bridged or exchange categories, ' +
      a.reasons.versioned + ' versioned products of another protocol, ' + a.reasons.wrapped + ' with wrapped or staked in the name, ' +
      a.reasons.exchange + ' exchange products).</p>' +
      '<p class="checks">' + R.verification.map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('') + '</p>' +
      '</section>'
    );
  }

  /* ---------------- board view ---------------- */

  var state = { q: '', chain: '', cat: '', verdict: '', wl: false, sort: 'rank', dir: 1 };

  function readBoardParams() {
    var hash = location.hash.replace(/^#\/?/, '');
    var qAt = hash.indexOf('?');
    if (qAt < 0) return;
    var params = new URLSearchParams(hash.slice(qAt + 1));
    state.q = params.get('q') || '';
    state.chain = params.get('chain') || '';
    state.cat = params.get('cat') || '';
    state.verdict = params.get('verdict') || '';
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
      if (state.verdict && r.verdict !== state.verdict) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    var dir = state.dir;
    var val = function (r) {
      if (key === 'name') return r.name.toLowerCase();
      if (key === 'tvl') return r.tvl_usd;
      if (key === 'change') return r.change_7d === null ? -Infinity : r.change_7d;
      if (key === 'odds') return r.token_odds;
      if (key === 'launch') return r.launch_value_usd;
      if (key === 'implied') return r.implied_value_usd;
      if (key === 'verdict') return verdictOrder[r.verdict];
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
    { key: 'tvl', label: 'TVL', num: true },
    { key: 'change', label: '7d', num: true },
    { key: 'odds', label: 'Token odds', num: true },
    { key: 'launch', label: 'If it launches', num: true },
    { key: 'implied', label: 'Implied value', num: true },
    { key: 'band', label: 'Band 75%', num: true, sortable: false },
    { key: 'verdict', label: 'Verdict', num: false },
  ];

  function boardHtml() {
    var chains = chainOptions().map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.chain === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var cats = categoryOptions().map(function (c) {
      return '<option value="' + esc(c) + '"' + (state.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
    var verdicts = VERDICTS.map(function (v) {
      return '<option value="' + v + '"' + (state.verdict === v ? ' selected' : '') + '>' + v + '</option>';
    }).join('');
    var heads = COLUMNS.map(function (col) {
      if (col.sortable === false) return '<th class="' + (col.num ? 'num' : '') + '">' + col.label + '</th>';
      var arrow = state.sort === col.key ? ' <span class="arrow">' + (state.dir === 1 ? '&#9650;' : '&#9660;') + '</span>' : '';
      return '<th class="sortable ' + (col.num ? 'num' : '') + '" data-sort="' + col.key + '">' + col.label + arrow + '</th>';
    }).join('');
    return (
      evidenceHtml() +
      '<section class="toolbar">' +
      '<label>Search<input type="search" id="f-q" placeholder="Protocol name or slug" value="' + esc(state.q) + '"></label>' +
      '<label>Chain<select id="f-chain"><option value="">All chains</option>' + chains + '</select></label>' +
      '<label>Category<select id="f-cat"><option value="">All categories</option>' + cats + '</select></label>' +
      '<label>Verdict<select id="f-verdict"><option value="">All verdicts</option>' + verdicts + '</select></label>' +
      '<label class="check"><input type="checkbox" id="f-wl"' + (state.wl ? ' checked' : '') + '> Watchlist only (' + R.watchlist_size + ')</label>' +
      '<span class="count" id="count"></span>' +
      '</section>' +
      '<div class="board-wrap"><table class="board"><thead><tr>' + heads + '</tr></thead><tbody id="tbody"></tbody></table></div>' +
      methodHtml()
    );
  }

  function rowHtml(r) {
    return (
      '<tr>' +
      '<td class="rank">' + r.rank + '</td>' +
      '<td><a class="name" href="#/p/' + esc(r.slug) + '">' + esc(r.name) + '</a> ' + watchPill(r.watchlist) +
      '<div class="sub">' + esc(r.chains.length ? r.chains.slice(0, 3).join(', ') + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') : 'no chain reported') + '</div></td>' +
      '<td class="cat">' + esc(catName(r.category)) + '</td>' +
      '<td class="num" title="' + usd(r.tvl_usd) + '">' + compact(r.tvl_usd) + '</td>' +
      '<td class="num">' + pct(r.change_7d) + '</td>' +
      '<td class="num">' + oddsPct(r.token_odds) + '</td>' +
      '<td class="num" title="' + usd(r.launch_value_usd) + '">' + compact(r.launch_value_usd) + '</td>' +
      '<td class="num" title="' + usd(r.implied_value_usd) + '"><b>' + compact(r.implied_value_usd) + '</b></td>' +
      '<td class="num band">' + compact(r.band_low_usd) + ' – ' + compact(r.band_high_usd) + '</td>' +
      '<td>' + verdictPill(r.verdict) + '</td>' +
      '</tr>'
    );
  }

  function paintRows() {
    var list = filtered();
    var tbody = document.getElementById('tbody');
    var count = document.getElementById('count');
    if (!tbody || !count) return;
    tbody.innerHTML = list.length ? list.map(rowHtml).join('') : '<tr><td colspan="10"><div class="empty">No protocol matches these filters. Loosen them and the radar sweeps again.</div></td></tr>';
    count.textContent = 'Showing ' + list.length + ' of ' + rows.length + ' protocols';
  }

  function syncHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.chain) p.set('chain', state.chain);
    if (state.cat) p.set('cat', state.cat);
    if (state.verdict) p.set('verdict', state.verdict);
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
    document.getElementById('f-verdict').addEventListener('change', function (e) { state.verdict = e.target.value; paintRows(); syncHash(); });
    document.getElementById('f-wl').addEventListener('change', function (e) { state.wl = e.target.checked; paintRows(); syncHash(); });
    Array.prototype.forEach.call(app.querySelectorAll('th.sortable'), function (th) {
      th.addEventListener('click', function () {
        var key = th.getAttribute('data-sort');
        if (state.sort === key) state.dir = -state.dir;
        else { state.sort = key; state.dir = key === 'name' || key === 'verdict' ? 1 : -1; }
        app.innerHTML = boardHtml();
        bindBoard();
        syncHash();
      });
    });
  }

  function methodHtml() {
    return (
      '<section class="model"><h2>How the radar prices a launch</h2>' +
      '<p class="formula">implied value = launch value (fitted size curve) &times; token odds (fitted logistic) &nbsp;·&nbsp; band = implied &times; walk-forward residual spread, calibrated to 75%</p>' +
      '<ul>' +
      '<li><b>Launch value.</b> A ridge regression of log market cap on log TVL over the tokenised peers, with extra terms admitted only when they lower both held-out misses. It is a curve, not a multiple: value grows slower than TVL, which is what the peers&rsquo; record shows.</li>' +
      '<li><b>Token odds.</b> A logistic fit over every protocol in the snapshot, tokenised or not, on size, age, growth, reach and its category&rsquo;s own token rate. The board never calls a protocol tokenless for good; it says the record shows none yet, and prices the chance that changes.</li>' +
      '<li><b>Coverage.</b> The board ranks every protocol that records no token and is not a wrapped, staked, bridged or exchange product of one that trades: ' +
      R.universe_size + ' protocols, the house watchlist of ' + R.watchlist_size + ' included. Protocols whose token already trades are priced by the market, never by this model, and are kept off the board.</li>' +
      '</ul>' +
      '<p>Every figure is computed from the snapshot alone, and each protocol&rsquo;s page shows its own arithmetic, term by term.</p>' +
      '</section>'
    );
  }

  /* ---------------- detail view ---------------- */

  function peersHtml(r) {
    var pricing = pricingByCategory[r.category === null ? '' : r.category];
    if (!pricing || pricing.peer_count === 0) {
      return '<p class="note">No tokenised protocol in this category records a market cap. The fitted curve prices this row from size alone, with no category peers behind it.</p>';
    }
    var head = '<p class="note">' + esc(catName(r.category)) + ' has ' + pricing.peer_count + ' tokenised peers in the snapshot; the clean comps among them — peers that are not themselves versioned or wrapped products — are the value fit&rsquo;s training set. Their raw multiples, for reference:</p>';
    var body = pricing.peers.map(function (p) {
      return '<tr><td>' + esc(p.name) + '</td><td class="num">' + compact(p.mcap_usd) + '</td><td class="num">' + compact(p.tvl_usd) + '</td><td class="num">' + p.multiple.toFixed(4) + '&times;</td></tr>';
    }).join('');
    return head + '<table class="peers"><thead><tr><th>Tokenised peer</th><th class="num">Market cap</th><th class="num">TVL</th><th class="num">Mcap / TVL</th></tr></thead><tbody>' + body + '</tbody></table>';
  }

  function termLine(label, v) {
    return '<div class="line"><span>' + label + '</span><span>' + signed(v) + '</span></div>';
  }

  function renderDetail(slug) {
    var r = bySlug[slug];
    if (!r) { renderBoard(); return; }
    var m = r.model;
    var t = m.launch_terms;
    var f = m.odds_factors;
    var logTotal = t.base + t.size + t.category + t.momentum + t.longevity + t.chains + t.curvature;
    var ageText = r.age_days === null ? 'not reported' : commas(r.age_days) + ' days';
    var listedText = r.listed_at === null ? 'not reported' : r.listed_at;
    var e = r.econ;
    app.innerHTML =
      '<a class="back" href="#/">&larr; Back to the board</a>' +
      '<div class="detail-head"><span class="rank">#' + r.rank + '</span><h2>' + esc(r.name) + '</h2>' + watchPill(r.watchlist) + verdictPill(r.verdict) + '</div>' +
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
      '<section class="card"><h3>Launch value — the fitted curve, term by term (log points)</h3><div class="math">' +
      termLine('base (intercept)', t.base) +
      termLine('size (log TVL)', t.size) +
      termLine('category offset', t.category) +
      termLine('momentum (7d change)', t.momentum) +
      termLine('longevity', t.longevity) +
      termLine('chain count', t.chains) +
      termLine('size curvature', t.curvature) +
      '<div class="line"><span>log launch value</span><span>' + logTotal.toFixed(4) + '</span></div>' +
      '<div class="line total"><span>If it launches</span><span>' + usd(r.launch_value_usd) + '</span></div>' +
      '<p class="note">A term the selection dropped contributes exactly zero. Terms are quoted to 4 decimals, so a hand check of the exponential can differ slightly from the board&rsquo;s figure.</p>' +
      '</div></section>' +
      '<section class="card"><h3>Token odds — the logistic fit, factor by factor (log-odds)</h3><div class="math">' +
      termLine('base rate', f.base) +
      termLine('size (log TVL)', f.tvl) +
      termLine('age', f.age) +
      termLine('7d growth', f.growth) +
      termLine('chain count', f.chains) +
      termLine('category rate', f.category) +
      '<div class="line total"><span>Token odds</span><span>' + oddsPct(r.token_odds) + '</span></div>' +
      '<div class="line"><span>&times; launch value</span><span>' + usd(r.launch_value_usd) + '</span></div>' +
      '<div class="line total"><span>Implied value</span><span>' + usd(r.implied_value_usd) + '</span></div>' +
      '<div class="line"><span>Calibrated band</span><span>' + usd(r.band_low_usd) + ' – ' + usd(r.band_high_usd) + '</span></div>' +
      '<p class="note">The band is the implied value spread by the value model&rsquo;s walk-forward residuals, calibrated to cover ' + (R.value.band_target * 100).toFixed(0) + '% of them; the header panel prints how often it held.</p>' +
      '</div></section>' +
      '<section class="card"><h3>Farm economics — at the stated plan size</h3><div class="math">' +
      '<div class="line"><span>Plan capital (0.02% of TVL)</span><span>' + usd(e.plan_usd) + '</span></div>' +
      '<div class="line"><span>Horizon</span><span>' + e.horizon_days + ' days</span></div>' +
      '<div class="line"><span>Expected token share, at the board&rsquo;s figures</span><span>' + usd(e.gross_usd) + '</span></div>' +
      '<div class="line"><span>Plan costs (gas over the horizon)</span><span>' + usd(e.cost_usd) + '</span></div>' +
      '<div class="line"><span>Time the plan takes</span><span>' + e.hours.toFixed(1) + ' hours</span></div>' +
      '<div class="line total"><span>Net</span><span>' + (e.net_usd < 0 ? '&minus;' : '') + usd(Math.abs(e.net_usd)) + ' (' + (e.per_hour_usd < 0 ? '&minus;' : '') + usd(Math.abs(e.per_hour_usd)) + '/hour)</span></div>' +
      '<div class="line"><span>Verdict</span><span>' + verdictPill(r.verdict) + '</span></div>' +
      '<p class="note">Assumes farmers supply a quarter of TVL between them and a launch gives 5% of its value to early users. Change either assumption and the verdict moves; the board states them so a reader can redo the sum.</p>' +
      '</div></section>' +
      '<section class="card"><h3>Farm plan</h3><ol class="farm">' +
      r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') +
      '</ol></section>' +
      '<section class="card"><h3>Tokenised peers in this category</h3>' + peersHtml(r) + '</section>' +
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
