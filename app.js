// Peer-Priced Token Launch Radar v2 — dashboard.
// Renders window.RADAR (data.js, written by main.ts from the same board as
// board.json). No network, no framework. State lives in the URL hash so a
// view can be linked: #p=<slug> detail, #category=<name>, #chain=<name>,
// #watchlist=1, #q=<text>, #view=live|model.
(function () {
  'use strict';
  var R = window.RADAR;
  var app = document.getElementById('app');
  var state = { view: 'board', q: '', category: '', chain: '', watchlist: false, sort: 'rank', dir: 1, slug: '' };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function usd(n) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + Math.round(n);
  }
  function pct(n) {
    if (n == null) return '<span class="flat">n/a</span>';
    var cls = n > 0.05 ? 'up' : n < -0.05 ? 'dn' : 'flat';
    return '<span class="' + cls + '">' + (n > 0 ? '+' : '') + n.toFixed(1) + '%</span>';
  }
  function confBar(c) {
    var cls = c >= 65 ? '' : c >= 45 ? 'mid' : 'low';
    return '<span class="conf"><span class="confbar"><i class="' + cls + '" style="width:' + c + '%"></i></span>' +
      '<span class="num">' + c + '</span></span>';
  }
  var maxHigh = Math.max.apply(null, R.rows.map(function (r) { return r.value_high_usd; }));
  function bandBar(r) {
    var log = function (n) { return Math.log10(Math.max(n, 1)); };
    var lo = 4, hi = log(maxHigh);
    var left = ((log(r.value_low_usd) - lo) / (hi - lo)) * 100;
    var width = Math.max(3, ((log(r.value_high_usd) - log(r.value_low_usd)) / (hi - lo)) * 100);
    return '<div class="bandbar" title="Value band ' + usd(r.value_low_usd) + ' – ' + usd(r.value_high_usd) +
      '"><i style="left:' + left.toFixed(1) + '%;width:' + width.toFixed(1) + '%"></i></div>';
  }

  function readHash() {
    var h = new URLSearchParams(location.hash.replace(/^#/, ''));
    state.slug = h.get('p') || '';
    state.category = h.get('category') || '';
    state.chain = h.get('chain') || '';
    state.q = h.get('q') || '';
    state.watchlist = h.get('watchlist') === '1';
    state.view = h.get('view') || 'board';
  }
  function writeHash() {
    var h = new URLSearchParams();
    if (state.view !== 'board') h.set('view', state.view);
    if (state.category) h.set('category', state.category);
    if (state.chain) h.set('chain', state.chain);
    if (state.q) h.set('q', state.q);
    if (state.watchlist) h.set('watchlist', '1');
    if (state.slug) h.set('p', state.slug);
    var s = h.toString();
    history.replaceState(null, '', s ? '#' + s : location.pathname + location.search);
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var rows = R.rows.filter(function (r) {
      if (state.watchlist && !r.watchlist) return false;
      if (state.category && (r.category || 'Uncategorised') !== state.category) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (q && (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = {
      rank: function (r) { return r.rank; },
      tvl: function (r) { return r.tvl_usd; },
      change: function (r) { return r.change_7d == null ? -1e9 : r.change_7d; },
      implied: function (r) { return r.implied_value_usd; },
      confidence: function (r) { return r.confidence; },
      peer: function (r) { return r.model.peer_multiple; }
    }[state.sort];
    rows.sort(function (a, b) { return (key(a) - key(b)) * state.dir || a.rank - b.rank; });
    return rows;
  }

  function sortHead(label, key, cls) {
    var arrow = state.sort === key ? (state.dir === 1 ? ' ↑' : ' ↓') : '';
    return '<th class="' + (cls || '') + '"><button data-sort="' + key + '">' + label + arrow + '</button></th>';
  }

  function boardView() {
    var cats = R.categories.map(function (c) { return c.category; });
    var chains = {};
    R.rows.forEach(function (r) { r.chains.forEach(function (c) { chains[c] = (chains[c] || 0) + 1; }); });
    var chainNames = Object.keys(chains).sort(function (a, b) { return chains[b] - chains[a]; }).slice(0, 30);
    var rows = filtered();
    var html = '<div class="controls">' +
      '<input type="search" id="q" placeholder="Search protocol, slug, category…" value="' + esc(state.q) + '" aria-label="Search">' +
      '<select id="category" aria-label="Category"><option value="">All categories</option>' +
      cats.map(function (c) { return '<option' + (c === state.category ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<select id="chain" aria-label="Chain"><option value="">All chains</option>' +
      chainNames.map(function (c) { return '<option' + (c === state.chain ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<button class="toggle" id="watch" aria-pressed="' + state.watchlist + '">Watchlist only (' + R.watchlist_size + ')</button>' +
      '<span class="count">' + rows.length + ' of ' + R.board_size + ' protocols</span></div>';
    if (!rows.length) return html + '<div class="empty">No protocol matches those filters. Clear the search or pick another category.</div>';
    html += '<table><thead><tr>' + sortHead('#', 'rank', 'l') + '<th class="l">Protocol</th>' +
      sortHead('TVL', 'tvl') + sortHead('7d', 'change') + sortHead('Implied value', 'implied') +
      sortHead('Confidence', 'confidence') + sortHead('Peer ×', 'peer') + '<th class="hideS">Chains</th></tr></thead><tbody>';
    html += rows.map(function (r) {
      return '<tr data-slug="' + esc(r.slug) + '" class="' + (r.rank <= 3 ? 'top3 ' : '') + (r.slug === state.slug ? 'sel' : '') + '">' +
        '<td class="l rank">' + r.rank + '</td>' +
        '<td class="l"><span class="pname">' + esc(r.name) + '</span>' +
        (r.watchlist ? '<span class="badge watch">Watchlist</span>' : '<span class="badge early">Early</span>') +
        '<div class="pmeta">' + esc(r.category || 'Uncategorised') + (r.age_days != null ? ' · ' + r.age_days + 'd tracked' : ' · age n/a') + '</div></td>' +
        '<td class="num">' + usd(r.tvl_usd) + '</td>' +
        '<td class="num">' + pct(r.change_7d) + (r.model.growth_missing ? '<div class="band">category median used</div>' : '') + '</td>' +
        '<td><span class="implied">' + usd(r.implied_value_usd) + '</span>' +
        '<div class="band">' + usd(r.value_low_usd) + ' – ' + usd(r.value_high_usd) + '</div>' + bandBar(r) + '</td>' +
        '<td>' + confBar(r.confidence) + '</td>' +
        '<td class="num">' + r.model.peer_multiple.toFixed(3) + '×<div class="band">' + r.model.peer_n + ' live peers</div></td>' +
        '<td class="chains hideS">' + esc(r.chains.slice(0, 3).join(', ')) + (r.chains.length > 3 ? ' +' + (r.chains.length - 3) : '') + '</td></tr>';
    }).join('');
    html += '</tbody></table>' +
      '<p class="note">Implied value is what a token would be worth if this protocol were priced like the live-token ' +
      'protocols in its own category — not a prediction that a token launches. The band under each value widens when ' +
      'peer evidence is thin; confidence scores that evidence (peer count, TVL scale, track record). Click any row ' +
      'for the full factor breakdown and its costed farm plan.</p>';
    return html;
  }

  function liveView() {
    var html = '<p class="note" style="margin:16px 0">These ' + R.live_size + ' protocols already have a token, so the market ' +
      'prices them directly. They are the evidence base for the board: each category multiple is the median ' +
      'mcap/TVL of peers like these (global median ' + R.global_multiple.toFixed(3) + '× across ' + R.global_peer_n +
      ' live protocols, ratios trimmed to 0.02–4×). Live protocols are never ranked on the pre-token board.</p>';
    html += '<table><thead><tr><th class="l">Protocol</th><th class="l">Category</th><th>Market cap</th><th>TVL</th><th>mcap / TVL</th><th>7d</th></tr></thead><tbody>';
    html += R.live.map(function (r) {
      return '<tr><td class="l"><span class="pname">' + esc(r.name) + '</span><div class="pmeta">' +
        esc(r.chains.slice(0, 3).join(', ')) + '</div></td><td class="l">' + esc(r.category || '—') + '</td>' +
        '<td class="num">' + usd(r.mcap_usd) + '</td><td class="num">' + usd(r.tvl_usd) + '</td>' +
        '<td class="num">' + r.ratio.toFixed(3) + '×</td><td class="num">' + pct(r.change_7d) + '</td></tr>';
    }).join('');
    return html + '</tbody></table>';
  }

  function modelView() {
    var html = '<div style="height:16px"></div><div class="formula">' +
      'implied = TVL × peerMultiple × growthMult × maturityMult × reachMult<br>' +
      'peerMultiple = shrink( ½·median + ½·TVL-weighted median of live peers\' mcap/TVL, toward global ' +
      R.global_multiple.toFixed(3) + '×, weight n/(n+6) ), clamped 0.08–1.25×<br>' +
      'growthMult = 1 + clamp(7d change, −50%, +100%) × 0.6 &nbsp;·&nbsp; maturityMult = 0.65 + 0.45·√(age/1825d) &nbsp;·&nbsp; reachMult = 1 + 0.03·min(chains−1, 4)</div>';
    html += '<div class="cols">' +
      '<div class="card"><h3>Why two medians?</h3><p>The plain median gives every live peer one vote; the TVL-weighted ' +
      'median lets the category\'s giants speak louder. Blending them 50/50 in log space keeps a class of tiny, ' +
      'richly-priced peers from inflating a large protocol, and vice versa. Both numbers are shown per category below ' +
      'and in every protocol\'s detail.</p></div>' +
      '<div class="card"><h3>Why shrink?</h3><p>Some categories have a single live peer. Its ratio is evidence, not ' +
      'truth, so the multiple is pulled toward the global median with weight n/(n+6): one peer moves it 1/7 of the ' +
      'way, ten peers move it 5/8. Categories with no live peer are priced at the global centre and labelled n=0.</p></div>' +
      '<div class="card"><h3>Confidence &amp; bands</h3><p>Confidence (0–100) combines peer sample size (50 pts), ' +
      'TVL scale (28) and track-record length (22). The value band is half a log-sigma of the category\'s peer ' +
      'dispersion, widened for thin samples and low confidence — uncertainty is printed next to every number, ' +
      'while ranking uses the single implied integer.</p></div>' +
      '<div class="card"><h3>Missing data, handled openly</h3><p>When a protocol reports no 7d change, the model ' +
      'uses its category\'s median 7d change instead of pretending 0%, and flags the row. Unknown listing age ' +
      'counts as 365 days with a confidence penalty. Nothing is hand-picked: the same function scores all ' +
      R.board_size + ' rows.</p></div></div>';
    html += '<h3 style="margin:28px 0 10px">Peer multiples by category</h3>' +
      '<table><thead><tr><th class="l">Category</th><th>Live peers</th><th>Median mcap/TVL</th>' +
      '<th>TVL-weighted median</th><th>Multiple used</th><th>Median 7d</th></tr></thead><tbody>';
    html += R.categories.map(function (c) {
      return '<tr><td class="l">' + esc(c.category) + '</td><td class="num">' + c.n + '</td>' +
        '<td class="num">' + (c.median == null ? '—' : c.median.toFixed(3) + '×') + '</td>' +
        '<td class="num">' + (c.weighted == null ? '—' : c.weighted.toFixed(3) + '×') + '</td>' +
        '<td class="num"><b>' + c.multiple.toFixed(3) + '×</b></td>' +
        '<td class="num">' + pct(c.median_change) + '</td></tr>';
    }).join('');
    return html + '</tbody></table>';
  }

  function drawer(r) {
    var m = r.model;
    var confWhy = m.peer_n + (m.peer_n === 1 ? ' live peer in ' : ' live peers in ') + (r.category || 'its category') + ', TVL ' + usd(r.tvl_usd) +
      ', ' + (r.age_days == null ? 'listing age unknown' : r.age_days + ' days tracked');
    return '<div class="scrim" data-close="1"></div><aside class="drawer" role="dialog" aria-label="' + esc(r.name) + ' detail">' +
      '<button class="close" data-close="1" aria-label="Close">✕</button>' +
      '<div class="eyebrow">Rank #' + r.rank + ' · ' + (r.watchlist ? 'Watchlist' : 'Early radar') + '</div>' +
      '<h2>' + esc(r.name) + '</h2><div class="sub">' + esc(r.category || 'Uncategorised') + ' · ' +
      esc(r.chains.join(', ') || 'chain n/a') + '</div>' +
      '<div class="bigval">' + usd(r.implied_value_usd) + '</div>' +
      '<div class="bigband">implied token value · band ' + usd(r.value_low_usd) + ' – ' + usd(r.value_high_usd) +
      ' · confidence ' + r.confidence + '/100</div>' + confBar(r.confidence) +
      '<h3>How the number is built</h3><table class="factors">' +
      '<tr><td>TVL (snapshot ' + esc(R.as_of) + ')</td><td class="num">' + usd(r.tvl_usd) + '</td></tr>' +
      '<tr><td>Peer multiple — median ' + (m.peer_median == null ? 'n/a' : m.peer_median.toFixed(3) + '×') +
      ', TVL-weighted ' + (m.peer_weighted_median == null ? 'n/a' : m.peer_weighted_median.toFixed(3) + '×') +
      ', ' + m.peer_n + (m.peer_n === 1 ? ' live peer' : ' live peers') + ', shrunk toward global ' + R.global_multiple.toFixed(3) + '×</td>' +
      '<td class="num">× ' + m.peer_multiple.toFixed(3) + '</td></tr>' +
      '<tr><td>Growth — 7d TVL change ' + (m.growth_missing
        ? '<span class="flag">not reported; category median ' + m.growth_pct.toFixed(1) + '% used</span>'
        : (r.change_7d > 0 ? '+' : '') + r.change_7d.toFixed(1) + '%') + '</td>' +
      '<td class="num">× ' + m.growth_multiplier.toFixed(3) + '</td></tr>' +
      '<tr><td>Maturity — ' + (r.age_days == null ? 'age unknown, counted as 365d' : r.age_days + ' days tracked') + '</td>' +
      '<td class="num">× ' + m.maturity_multiplier.toFixed(3) + '</td></tr>' +
      '<tr><td>Reach — ' + r.chains.length + ' chain' + (r.chains.length === 1 ? '' : 's') + '</td>' +
      '<td class="num">× ' + m.reach_multiplier.toFixed(3) + '</td></tr>' +
      '<tr class="tot"><td>Implied value</td><td class="num">' + usd(r.implied_value_usd) + '</td></tr></table>' +
      '<p class="note">Confidence ' + r.confidence + '/100 from ' + confWhy + '. The band is peer dispersion, ' +
      'widened when evidence is thin — a wide band means "priced on little evidence", not "bad protocol".</p>' +
      '<h3>Farm plan — costed, step by step</h3><ol class="steps">' +
      r.farm_steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol></aside>';
  }

  function movers() {
    var watch = R.rows.filter(function (r) { return r.watchlist && r.change_7d != null; })
      .sort(function (a, b) { return b.change_7d - a.change_7d; });
    var picks = watch.slice(0, 3).concat(watch.slice(-2));
    return '<div class="movers"><span class="lab">Watchlist 7d movers</span>' + picks.map(function (r) {
      return '<button class="chip" data-slug="' + esc(r.slug) + '">' + esc(r.name) + ' ' +
        '<span class="' + (r.change_7d >= 0 ? 'up' : 'dn') + '">' + (r.change_7d > 0 ? '+' : '') +
        r.change_7d.toFixed(1) + '%</span></button>';
    }).join('') + '</div>';
  }

  function render() {
    var top = R.rows[0];
    var html = '<div class="wrap"><header>' +
      '<div class="eyebrow">Token launch radar · snapshot ' + esc(R.as_of) + ' · model ' + esc(R.model_version) + '</div>' +
      '<h1>Peer-Priced <span class="thin">Token Launch Radar</span></h1>' +
      '<p class="lede">What would each pre-token protocol\'s token be worth if the market priced it like the ' +
      '<b>live-token protocols in its own category</b>? ' + R.board_size + ' protocols ranked — all ' + R.watchlist_size +
      ' watchlist names plus ' + R.early_size + ' early protocols below the $50M floor — each with a confidence ' +
      'score, a value band and a farm plan with real costs.</p>' +
      '<div class="kpis">' +
      '<div class="kpi"><div class="v">' + R.board_size + '</div><div class="k">Protocols ranked</div></div>' +
      '<div class="kpi"><div class="v">' + R.watchlist_size + ' / ' + R.watchlist_size + '</div><div class="k">Watchlist covered</div></div>' +
      '<div class="kpi"><div class="v">' + R.global_multiple.toFixed(3) + '×</div><div class="k">Global peer mcap/TVL (' + R.global_peer_n + ' live)</div></div>' +
      '<div class="kpi"><div class="v">' + usd(top.implied_value_usd) + '</div><div class="k">#1 ' + esc(top.name) + '</div></div>' +
      '<div class="kpi"><div class="v">' + R.protocol_total + '</div><div class="k">Protocols in snapshot</div></div>' +
      '</div>' + movers() + '</header>' +
      '<nav class="tabs" role="tablist">' +
      ['board|Ranked board', 'live|Live peers (' + R.live_size + ')', 'model|Model & peer multiples'].map(function (t) {
        var parts = t.split('|');
        return '<button class="tab" role="tab" data-view="' + parts[0] + '" aria-selected="' +
          (state.view === parts[0]) + '">' + parts[1] + '</button>';
      }).join('') + '</nav>' +
      (state.view === 'live' ? liveView() : state.view === 'model' ? modelView() : boardView()) +
      '<footer>Built from the sealed DefiLlama snapshot of ' + esc(R.as_of) + ' (' + R.protocol_total +
      ' protocols). Implied values are this radar\'s own claim, derived only from snapshot figures — not a ' +
      'prediction that any token launches, and not financial advice. Farming steps assume no token or points ' +
      'program is guaranteed; verify every claim link on the protocol\'s own page.</footer></div>';
    var sel = R.rows.filter(function (r) { return r.slug === state.slug; })[0];
    if (sel) html += drawer(sel);
    app.innerHTML = html;
    app.setAttribute('aria-busy', 'false');
    bind();
  }

  function bind() {
    app.querySelectorAll('[data-view]').forEach(function (el) {
      el.addEventListener('click', function () { state.view = el.dataset.view; writeHash(); render(); });
    });
    app.querySelectorAll('tr[data-slug], .chip[data-slug]').forEach(function (el) {
      el.addEventListener('click', function () { state.slug = el.dataset.slug; writeHash(); render(); });
    });
    app.querySelectorAll('[data-close]').forEach(function (el) {
      el.addEventListener('click', function () { state.slug = ''; writeHash(); render(); });
    });
    app.querySelectorAll('[data-sort]').forEach(function (el) {
      el.addEventListener('click', function () {
        var k = el.dataset.sort;
        if (state.sort === k) state.dir = -state.dir;
        else { state.sort = k; state.dir = k === 'rank' ? 1 : -1; }
        render();
      });
    });
    var q = document.getElementById('q');
    if (q) q.addEventListener('input', function () {
      state.q = q.value; writeHash();
      var pos = q.selectionStart; render();
      var nq = document.getElementById('q'); nq.focus(); nq.setSelectionRange(pos, pos);
    });
    var cat = document.getElementById('category');
    if (cat) cat.addEventListener('change', function () { state.category = cat.value; writeHash(); render(); });
    var chain = document.getElementById('chain');
    if (chain) chain.addEventListener('change', function () { state.chain = chain.value; writeHash(); render(); });
    var watch = document.getElementById('watch');
    if (watch) watch.addEventListener('click', function () { state.watchlist = !state.watchlist; writeHash(); render(); });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && state.slug) { state.slug = ''; writeHash(); render(); }
  });
  window.addEventListener('hashchange', function () { readHash(); render(); });
  readHash();
  render();
})();
