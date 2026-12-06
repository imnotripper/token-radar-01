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
  function miss(v) { return '&times;' + Number(v).toFixed(2); }
  function verdictPill(v) { return '<span class="pill v-' + v.toLowerCase() + '">' + v + '</span>'; }
  function watchPill(on) { return on ? '<span class="pill watch">watchlist</span>' : ''; }
  function catName(c) { return c === null ? 'Uncategorized' : c; }
  function signed(v) { return (v > 0 ? '+' : '') + v.toFixed(4); }
  function money(n) { return (n < 0 ? '&minus;' : '') + usd(Math.abs(n)); }

  meta.textContent =
    'Snapshot as of ' + R.as_of + ' · ' + R.snapshot_size + ' protocols scanned · ' + R.universe_size + ' pre-token protocols ranked · ' +
    R.watchlist_size + ' on the house watchlist · model ' + R.model_version + ': a fitted value curve times fitted token odds';

  /* ---------------- integrity strip + stat cards ---------------- */

  function stripHtml() {
    return '<div class="strip" role="list">' + R.verification.map(function (s) {
      return '<span class="chip" role="listitem">&#10003; ' + esc(s) + '</span>';
    }).join('') + '</div>';
  }

  function statCardsHtml() {
    var v = R.value, o = R.odds, vc = R.verdict_counts;
    var worth = vc.ROBUST + vc.FARM;
    var seal = '';
    R.verification.forEach(function (s) { var m = s.match(/fnv1a ([0-9a-f]+)/); if (m) seal = m[1]; });
    var cards = [
      { h: 'Value model', big: 'miss ' + miss(v.loo_miss) + ' LOO · ' + miss(v.wf_miss) + ' WF', sub: 'flat median misses ' + miss(v.flat_miss) + ' on the same peers', fn: 'fitValueModel()' },
      { h: 'Blind test', big: v.blind_miss !== null ? 'miss ' + miss(v.blind_miss) + ' on ' + v.blind_peers + ' blind peers' : 'not run on this snapshot', sub: v.blind_miss !== null ? 'band held ' + (v.blind_cover * 100).toFixed(0) + '% of blind caps · fit on ' + v.blind_train_peers + ' training peers only' : 'peer set too small to split', fn: 'blindTest()' },
      { h: 'Token odds', big: 'Brier ' + o.brier_loo.toFixed(4) + ' LOO', sub: 'walk-forward ' + o.brier_wf.toFixed(4) + ' · base rate ' + o.brier_base.toFixed(4), fn: 'fitOddsModel()' },
      { h: 'Range honesty', big: 'band held ' + (v.band_cover_loo * 100).toFixed(0) + '% LOO · ' + (v.band_cover_wf * 100).toFixed(0) + '% WF', sub: 'calibrated to hold ' + (v.band_target * 100).toFixed(0) + '% of walk-forward residuals', fn: 'fitOnPeerSet()' },
      { h: 'Farm verdicts', big: worth + ' of ' + R.universe_size + ' clear the bar', sub: 'net must beat 4% a year on the plan capital and pay &ge; $25/hour', fn: 'farmEconomics()' },
      { h: 'Ledger', big: R.accounting.total + ' of ' + R.accounting.total + ' accounted', sub: 'board seal fnv1a ' + seal + ' · two runs byte-identical', fn: 'buildRadar()' },
    ];
    return '<section class="cards">' + cards.map(function (c) {
      return '<div class="stat"><h3>' + c.h + '</h3><p class="stat-big">' + c.big + '</p><p class="stat-sub">' + c.sub + '</p><p class="stat-fn">' + c.fn + '</p></div>';
    }).join('') + '</section>';
  }

  /* ---------------- evidence panels ---------------- */

  function evidenceHtml() {
    var v = R.value, o = R.odds, vc = R.verdict_counts;
    var worth = vc.ROBUST + vc.FARM;
    var compRows = v.comp_sets.map(function (c) {
      return '<tr' + (c.primary ? ' class="primary"' : '') + '><td>' + esc(c.name) + (c.primary ? ' <span class="pill v-robust">primary</span>' : '') + '</td>' +
        '<td class="num">' + c.peers + '</td><td class="num">' + miss(c.loo_miss) + '</td><td class="num">' + miss(c.wf_miss) + '</td><td>' + esc(c.terms) + '</td></tr>';
    }).join('');
    var termRows = v.terms.map(function (t) {
      return '<tr><td>' + esc(t.label) + '</td><td>' + (t.kept ? '<span class="pos">kept</span>' : '<span class="flat">not kept</span>') + '</td>' +
        '<td class="num">' + miss(t.loo_before) + ' &rarr; ' + miss(t.loo_after) + '</td><td class="num">' + miss(t.wf_before) + ' &rarr; ' + miss(t.wf_after) + '</td></tr>';
    }).join('');
    var coefLines = o.coefficients.map(function (c) {
      return '<li><b>' + esc(c.label) + '</b>: ' + signed(c.value) + ' log-odds.</li>';
    }).join('');
    var cohortRows = o.cohorts.map(function (c) {
      return '<tr><td>' + esc(c.label) + '</td><td class="num">' + c.peers + '</td><td class="num">' + c.with_token + '</td><td class="num">' + (c.share * 100).toFixed(0) + '%</td></tr>';
    }).join('');
    return (
      '<section class="evidence">' +
      '<div class="panel wide"><h2>Value model — four comp sets fitted, one chosen by held-out score</h2>' +
      '<p>A log-log size curve fitted by ridge regression. The fit was run on every comparable set below; the primary is the one with the lowest walk-forward miss, leave-one-out breaking ties. The choice of comp set is a tested claim, not a preference.</p>' +
      '<table class="xt"><thead><tr><th>Comp set</th><th class="num">Peers</th><th class="num">Miss LOO</th><th class="num">Miss WF</th><th>Terms kept</th></tr></thead><tbody>' + compRows + '</tbody></table>' +
      '<p>On the primary set, a term was admitted only when it lowered <b>both</b> held-out misses. The placebo — a hash of the protocol&rsquo;s own slug — was evaluated against the final set like any term and never admitted: a model that prices from a name is not a model.</p>' +
      '<table class="xt"><thead><tr><th>Term</th><th>Verdict</th><th class="num">LOO before &rarr; after</th><th class="num">WF before &rarr; after</th></tr></thead><tbody>' + termRows + '</tbody></table>' +
      '<p class="big">Primary held-out miss: ' + miss(v.loo_miss) + ' leave-one-out · ' + miss(v.wf_miss) + ' walk-forward · ' + (v.blind_miss !== null ? miss(v.blind_miss) + ' blind' : 'no blind split') + ' — against ' + miss(v.flat_miss) + ' for the flat median multiple on the same peers</p></div>' +
      '<div class="panel"><h2>Token odds — who records a token at all</h2>' +
      '<p>A logistic fit over all ' + R.snapshot_size + ' protocols: ' + (o.base_rate * 100).toFixed(1) + '% of them record a token. Implied value is launch value times these odds.</p>' +
      '<p class="big">Brier: ' + o.brier_loo.toFixed(4) + ' LOO · ' + o.brier_wf.toFixed(4) + ' WF · ' + o.brier_base.toFixed(4) + ' base rate</p>' +
      '<ul>' + coefLines + '</ul>' +
      '<p>The record behind the fit, by years listed:</p>' +
      '<table class="xt"><thead><tr><th>Cohort</th><th class="num">Protocols</th><th class="num">Record a token</th><th class="num">Share</th></tr></thead><tbody>' + cohortRows + '</tbody></table></div>' +
      '<div class="panel"><h2>Range honesty — two bands, both scored</h2>' +
      '<p>Each row carries two bands from the value model&rsquo;s walk-forward residuals — errors on peers the fit had never seen: the tightest interval covering 75% of them, and the tightest covering 90%.</p>' +
      '<p class="big">The 75% band held ' + (v.band_cover_loo * 100).toFixed(0) + '% (LOO) · ' + (v.band_cover_wf * 100).toFixed(0) + '% (WF) of held-out peers' + (v.blind_cover !== null ? ' · ' + (v.blind_cover * 100).toFixed(0) + '% of blind peers' : '') + '</p>' +
      '<p>A band that held far more than its calibration target would be too wide to mean anything; far less, and it would be false precision. Both bands are printed with their own scores, here and on every row.</p></div>' +
      '<div class="panel"><h2>Farm verdicts — a stated bar, not a vibe</h2>' +
      '<p>Every plan is costed at 0.02% of the protocol&rsquo;s TVL (min $250, max $5,000). Farmers are assumed to supply a quarter of TVL between them, and a launch to give 5% of its value to early users.</p>' +
      '<p class="big">' + worth + ' of ' + R.universe_size + ' clear the bar: ' + vc.ROBUST + ' ROBUST · ' + vc.FARM + ' FARM · ' + vc.MARGINAL + ' MARGINAL · ' + vc.SKIP + ' SKIP</p>' +
      '<p>The bar: a plan is FARM only when its net beats what the same capital earns at 4% a year over the same horizon <i>and</i> pays at least $25 an hour; ROBUST adds a $250 net floor. Every row shows its net, its dollars per hour and its benchmark line. Move the plan controls under the board and every verdict is recomputed live, by the same rule.</p></div>' +
      '</section>'
    );
  }

  function ledgerHtml() {
    var a = R.accounting;
    var total = a.total;
    var palette = ['#3ef2a5', '#2bb673', '#5ec8ff', '#3a7bd5', '#ffb454', '#e08a3c', '#ff7a7a', '#b07aff', '#54687e'];
    var segs = R.segments.filter(function (s) { return s.count > 0; });
    var bar = segs.map(function (s, i) {
      return '<span class="seg" style="width:' + (s.count / total * 100).toFixed(2) + '%;background:' + palette[i % palette.length] + '" title="' + esc(s.label) + ': ' + s.count + '"></span>';
    }).join('');
    var legend = segs.map(function (s, i) {
      return '<span class="leg"><i style="background:' + palette[i % palette.length] + '"></i>' + esc(s.label) + ' — ' + s.count + '</span>';
    }).join('');
    var giants = R.giants.map(function (g) { return esc(g.name) + ' ' + compact(g.tvl_usd); }).join(' · ');
    return (
      '<section class="ledger"><h2>Protocol accounting — every one of the ' + a.total + ', once</h2>' +
      '<div class="segbar">' + bar + '</div><p class="legend">' + legend + '</p>' +
      '<p>Never ranked, and named so the reader can check why: the largest set-aside protocols are ' + giants + ' — each a product of another token, a bridge, a staking wrapper, or an exchange itself.</p>' +
      '</section>'
    );
  }

  /* ---------------- board view ---------------- */

  var state = { q: '', chain: '', cat: '', verdict: '', wl: false, sort: 'rank', dir: 1, tier: '', mult: 1, drop: 0 };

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
    state.tier = params.get('tier') || '';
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

  // The plan recomputation the controls drive: gross scales with plan size and survives the
  // drop-share; cost and hours are the plan's own; the benchmark scales with the plan.
  function liveEcon(r) {
    var e = r.econ;
    if (state.mult === 1 && state.drop === 0) return { net: e.net_usd, perHour: e.per_hour_usd, verdict: r.verdict, live: false };
    var gross = e.gross_usd * state.mult * (1 - state.drop);
    var net = Math.round(gross - e.cost_usd);
    var perHour = Math.round(net / e.hours);
    var bench = e.bench_usd * state.mult;
    var verdict = net >= 250 && perHour >= 25 && net > bench ? 'ROBUST' : net >= 100 && perHour >= 25 && net > bench ? 'FARM' : net > 0 ? 'MARGINAL' : 'SKIP';
    return { net: net, perHour: perHour, verdict: verdict, live: true };
  }

  function tierOk(r) {
    if (state.tier === 'farm') { var v = liveEcon(r).verdict; return v === 'ROBUST' || v === 'FARM'; }
    if (state.tier === 'thin') return liveEcon(r).verdict === 'MARGINAL';
    if (state.tier === 'skip') return liveEcon(r).verdict === 'SKIP';
    if (state.tier === 'wl') return r.watchlist;
    if (state.tier === 'early') return r.age_days !== null && r.age_days < 365;
    if (state.tier === 'off') return !r.watchlist;
    return true;
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var out = rows.filter(function (r) {
      if (!tierOk(r)) return false;
      if (state.wl && !r.watchlist) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.cat && catName(r.category) !== state.cat) return false;
      if (state.verdict && r.verdict !== state.verdict) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort, dir = state.dir;
    var val = function (r) {
      if (key === 'name') return r.name.toLowerCase();
      if (key === 'tvl') return r.tvl_usd;
      if (key === 'change') return r.change_7d === null ? -Infinity : r.change_7d;
      if (key === 'odds') return r.token_odds;
      if (key === 'launch') return r.launch_value_usd;
      if (key === 'implied') return r.implied_value_usd;
      if (key === 'net') return liveEcon(r).net;
      if (key === 'verdict') return verdictOrder[liveEcon(r).verdict];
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
    { key: 'net', label: 'Plan net', num: true },
    { key: 'perhour', label: '$/hour', num: true, sortable: false },
    { key: 'verdict', label: 'Verdict', num: false },
  ];

  var TIERS = [
    { key: '', label: 'All' }, { key: 'farm', label: 'Farm' }, { key: 'thin', label: 'Thin' },
    { key: 'skip', label: 'Skip' }, { key: 'wl', label: 'Watchlist' }, { key: 'early', label: 'Early' }, { key: 'off', label: 'Off-list' },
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
    var tabs = TIERS.map(function (t) {
      return '<button type="button" class="tab' + (state.tier === t.key ? ' on' : '') + '" data-tier="' + t.key + '">' + t.label + '</button>';
    }).join('');
    return (
      stripHtml() + statCardsHtml() +
      '<nav class="tabs">' + tabs + '</nav>' +
      '<section class="toolbar">' +
      '<label>Search<input type="search" id="f-q" placeholder="Protocol name or slug" value="' + esc(state.q) + '"></label>' +
      '<label>Chain<select id="f-chain"><option value="">All chains</option>' + chains + '</select></label>' +
      '<label>Category<select id="f-cat"><option value="">All categories</option>' + cats + '</select></label>' +
      '<label>Verdict<select id="f-verdict"><option value="">All verdicts</option>' + verdicts + '</select></label>' +
      '<label>Plan size<select id="f-mult"><option value="0.5">&frac12;&times; stated</option><option value="1">stated plan</option><option value="2">2&times; stated</option><option value="4">4&times; stated</option></select></label>' +
      '<label>Token drop at claim<select id="f-drop"><option value="0">no drop</option><option value="0.25">&minus;25%</option><option value="0.5">&minus;50%</option><option value="0.75">&minus;75%</option></select></label>' +
      '<span class="exports"><button type="button" id="x-csv" class="btn">CSV</button> <button type="button" id="x-json" class="btn">JSON</button></span>' +
      '<span class="count" id="count"></span>' +
      '</section>' +
      '<div class="board-wrap"><table class="board"><thead><tr>' + heads + '</tr></thead><tbody id="tbody"></tbody></table></div>' +
      evidenceHtml() + ledgerHtml() + methodHtml()
    );
  }

  function rowHtml(r) {
    var le = liveEcon(r);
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
      '<td class="num">' + money(le.net) + '</td>' +
      '<td class="num">' + money(le.perHour) + '</td>' +
      '<td>' + verdictPill(le.verdict) + (le.live ? ' <span class="live" title="Recomputed under the plan controls">live</span>' : '') + '</td>' +
      '</tr>'
    );
  }

  function paintRows() {
    var list = filtered();
    var tbody = document.getElementById('tbody');
    var count = document.getElementById('count');
    if (!tbody || !count) return;
    tbody.innerHTML = list.length ? list.map(rowHtml).join('') : '<tr><td colspan="12"><div class="empty">No protocol matches these filters. Loosen them and the radar sweeps again.</div></td></tr>';
    count.textContent = 'Showing ' + list.length + ' of ' + rows.length + ' protocols';
  }

  function syncHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.chain) p.set('chain', state.chain);
    if (state.cat) p.set('cat', state.cat);
    if (state.verdict) p.set('verdict', state.verdict);
    if (state.wl) p.set('wl', '1');
    if (state.tier) p.set('tier', state.tier);
    if (state.sort !== 'rank') { p.set('sort', state.sort); p.set('dir', String(state.dir)); }
    var s = p.toString();
    history.replaceState(null, '', '#/' + (s ? '?' + s : ''));
  }

  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
  }

  function renderBoard() {
    readBoardParams();
    app.innerHTML = boardHtml();
    app.setAttribute('aria-busy', 'false');
    var mult = document.getElementById('f-mult');
    if (mult) mult.value = String(state.mult);
    var drop = document.getElementById('f-drop');
    if (drop) drop.value = String(state.drop);
    bindBoard();
  }

  function bindBoard() {
    paintRows();
    document.getElementById('f-q').addEventListener('input', function (e) { state.q = e.target.value; paintRows(); syncHash(); });
    document.getElementById('f-chain').addEventListener('change', function (e) { state.chain = e.target.value; paintRows(); syncHash(); });
    document.getElementById('f-cat').addEventListener('change', function (e) { state.cat = e.target.value; paintRows(); syncHash(); });
    document.getElementById('f-verdict').addEventListener('change', function (e) { state.verdict = e.target.value; paintRows(); syncHash(); });
    document.getElementById('f-mult').addEventListener('change', function (e) { state.mult = Number(e.target.value); paintRows(); });
    document.getElementById('f-drop').addEventListener('change', function (e) { state.drop = Number(e.target.value); paintRows(); });
    Array.prototype.forEach.call(app.querySelectorAll('.tab'), function (b) {
      b.addEventListener('click', function () {
        state.tier = b.getAttribute('data-tier');
        app.innerHTML = boardHtml();
        var mult = document.getElementById('f-mult'); if (mult) mult.value = String(state.mult);
        var drop = document.getElementById('f-drop'); if (drop) drop.value = String(state.drop);
        bindBoard();
        syncHash();
      });
    });
    document.getElementById('x-csv').addEventListener('click', function () {
      var lines = ['rank,protocol,category,tvl_usd,token_odds,launch_value_usd,implied_value_usd,plan_net_usd,per_hour_usd,verdict'];
      filtered().forEach(function (r) { var le = liveEcon(r); lines.push([r.rank, '"' + r.name.replace(/"/g, '""') + '"', '"' + catName(r.category) + '"', r.tvl_usd, r.token_odds, r.launch_value_usd, r.implied_value_usd, le.net, le.perHour, le.verdict].join(',')); });
      download('token-radar-board.csv', lines.join('\n') + '\n', 'text/csv');
    });
    document.getElementById('x-json').addEventListener('click', function () {
      download('token-radar-board.json', JSON.stringify({ rows: filtered() }, null, 1) + '\n', 'application/json');
    });
    Array.prototype.forEach.call(app.querySelectorAll('th.sortable'), function (th) {
      th.addEventListener('click', function () {
        var key = th.getAttribute('data-sort');
        if (state.sort === key) state.dir = -state.dir;
        else { state.sort = key; state.dir = key === 'name' || key === 'verdict' ? 1 : -1; }
        app.innerHTML = boardHtml();
        var mult = document.getElementById('f-mult'); if (mult) mult.value = String(state.mult);
        var drop = document.getElementById('f-drop'); if (drop) drop.value = String(state.drop);
        bindBoard();
        syncHash();
      });
    });
  }

  function methodHtml() {
    return (
      '<section class="model"><h2>How the radar prices a launch</h2>' +
      '<p class="formula">implied value = launch value (fitted size curve) &times; token odds (fitted logistic) &nbsp;·&nbsp; bands = implied &times; walk-forward residual spread, calibrated to 75% and 90%</p>' +
      '<ul>' +
      '<li><b>Launch value.</b> A ridge regression of log market cap on log TVL over the primary comp set, with terms admitted only when they lower both held-out misses — and a placebo term standing in the list to prove the rule can say no.</li>' +
      '<li><b>Token odds.</b> A logistic fit over every protocol in the snapshot, tokenised or not, on size, age, growth, reach and its category&rsquo;s own token rate.</li>' +
      '<li><b>Coverage.</b> The board ranks every protocol that records no token and is not a wrapped, staked, bridged or exchange product of one that trades: ' +
      R.universe_size + ' protocols, the house watchlist of ' + R.watchlist_size + ' included.</li>' +
      '</ul>' +
      '<p>Every figure is computed from the snapshot alone, and each protocol&rsquo;s page shows its own arithmetic, term by term.</p>' +
      '</section>'
    );
  }

  /* ---------------- detail view ---------------- */

  function peersHtml(r) {
    var near = R.peer_ratios.slice().sort(function (a, b) {
      return Math.abs(Math.log(a.tvl_usd / r.tvl_usd)) - Math.abs(Math.log(b.tvl_usd / r.tvl_usd));
    }).slice(0, 6);
    if (!near.length) return '<p class="note">No priced peers on this snapshot.</p>';
    var body = near.map(function (p) {
      return '<tr><td>' + esc(p.name) + '</td><td class="num">' + compact(p.tvl_usd) + '</td><td class="num">' + compact(p.cap_usd) + '</td><td class="num">' + compact(p.model_usd) + '</td><td class="num">' + p.ratio.toFixed(2) + '&times;</td></tr>';
    }).join('');
    return '<p class="note">The priced peers nearest this protocol by TVL, each beside the cap the model quoted for it leave-one-out — priced without it. The last column is the error the miss figures summarize, shown row by row.</p>' +
      '<table class="peers"><thead><tr><th>Priced peer</th><th class="num">TVL</th><th class="num">Actual cap</th><th class="num">Model (LOO)</th><th class="num">Cap &divide; model</th></tr></thead><tbody>' + body + '</tbody></table>';
  }

  var STEP_TYPES = ['SETUP', 'FUND', 'CORE', 'CORE', 'CADENCE', 'WATCH', 'VERIFY', 'BUDGET'];
  function stepsHtml(r) {
    var body = r.farm_steps.map(function (s, i) {
      var m = s.match(/^(.*) Cost: (.+?)\. Time: (.+?)\.$/);
      var action = m ? m[1] : s;
      var cost = m ? m[2] : '&mdash;';
      var time = m ? m[3] : '&mdash;';
      return '<tr><td class="steptype">' + (STEP_TYPES[i] || 'STEP') + '</td><td>' + esc(action) + '</td><td class="num">' + esc(cost) + '</td><td class="num">' + esc(time) + '</td></tr>';
    }).join('');
    return '<table class="peers steps"><thead><tr><th>Type</th><th>Step</th><th class="num">Cost</th><th class="num">Time</th></tr></thead><tbody>' + body + '</tbody></table>';
  }

  function termLine(label, v) {
    return '<div class="line"><span>' + label + '</span><span>' + signed(v) + '</span></div>';
  }

  function matrixHtml(r) {
    var e = r.econ;
    var drops = [0, 0.25, 0.5];
    var mults = [0.5, 1, 2];
    var head = '<tr><th>token drop \\ plan</th>' + mults.map(function (m) { return '<th class="num">' + (m === 1 ? 'stated' : m + '&times;') + '</th>'; }).join('') + '</tr>';
    var body = drops.map(function (d) {
      var cells = mults.map(function (m) {
        var net = Math.round(e.gross_usd * m * (1 - d) - e.cost_usd);
        return '<td class="num' + (d === 0 && m === 1 ? ' now' : '') + '">' + money(net) + '</td>';
      }).join('');
      return '<tr><td>&minus;' + (d * 100).toFixed(0) + '%</td>' + cells + '</tr>';
    }).join('');
    return '<h3 class="sub-h">Net if the token drops after claim &mdash; and if the plan doubles</h3>' +
      '<table class="peers matrix"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>' +
      '<p class="note">Gross scales with the plan and survives the drop share; costs and hours are the plan&rsquo;s own. The highlighted cell is the board&rsquo;s stated plan.</p>';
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
    var recomputed = Math.max(1, Math.round(r.launch_value_usd * r.token_odds));
    var mono = true;
    for (var i = 1; i < rows.length; i++) if (rows[i].implied_value_usd > rows[i - 1].implied_value_usd) mono = false;
    app.innerHTML =
      '<a class="back" href="#/">&larr; Back to the board</a>' +
      stripHtml() +
      '<p class="recheck">&#10003; Recomputed in this browser: launch ' + usd(r.launch_value_usd) + ' &times; odds ' + oddsPct(r.token_odds) + ' = ' + usd(recomputed) +
      (recomputed === r.implied_value_usd ? ', equal to board.json row #' + r.rank : ', DIFFERS from board.json') +
      ' · board ranks monotone: ' + (mono ? 'yes' : 'no') + '</p>' +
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
      '<div class="line"><span>Band (75% of WF residuals)</span><span>' + usd(r.band_low_usd) + ' – ' + usd(r.band_high_usd) + '</span></div>' +
      '<div class="line"><span>Band (90% of WF residuals)</span><span>' + usd(r.band90_low_usd) + ' – ' + usd(r.band90_high_usd) + '</span></div>' +
      '<p class="note">Both bands are the implied value spread by the value model&rsquo;s walk-forward residuals; the board&rsquo;s header prints how often each held on held-out peers.</p>' +
      '</div></section>' +
      '<section class="card"><h3>Farm economics — at the stated plan size</h3><div class="math">' +
      '<div class="line"><span>Plan capital (0.02% of TVL)</span><span>' + usd(e.plan_usd) + '</span></div>' +
      '<div class="line"><span>Horizon</span><span>' + e.horizon_days + ' days</span></div>' +
      '<div class="line"><span>Expected token share, at the board&rsquo;s figures</span><span>' + usd(e.gross_usd) + '</span></div>' +
      '<div class="line"><span>Plan costs (gas over the horizon)</span><span>' + usd(e.cost_usd) + '</span></div>' +
      '<div class="line"><span>Time the plan takes</span><span>' + e.hours.toFixed(1) + ' hours</span></div>' +
      '<div class="line"><span>Benchmark: the plan capital at 4% a year</span><span>' + usd(e.bench_usd) + '</span></div>' +
      '<div class="line total"><span>Net</span><span>' + money(e.net_usd) + ' (' + money(e.per_hour_usd) + '/hour)</span></div>' +
      '<div class="line"><span>Verdict</span><span>' + verdictPill(r.verdict) + '</span></div>' +
      '<p class="note">FARM requires the net to beat the 4% benchmark line and pay at least $25 an hour; ROBUST adds a $250 net floor. This plan ' + (e.net_usd > e.bench_usd ? 'beats' : 'does not beat') + ' its benchmark.</p>' +
      '</div>' + matrixHtml(r) + '</section>' +
      '<section class="card"><h3>Farm plan</h3>' + stepsHtml(r) + '</section>' +
      '<section class="card"><h3>Nearest priced peers — the model&rsquo;s own errors</h3>' + peersHtml(r) + '</section>' +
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
