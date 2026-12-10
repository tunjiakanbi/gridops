// Sample GridOps plugin: ranks assets by their worst recent alert and lets the operator select one.
// Needs `alerts:read` and `selection:read`; selecting needs `selection:write`.
(async function () {
  var RANK = { critical: 3, serious: 2, warning: 1, good: 0 };
  var LABEL = { critical: 'Critical', serious: 'Serious', warning: 'Warning', good: 'Healthy' };
  var state = document.getElementById('state');
  var app = document.getElementById('app');
  var rowsEl = document.getElementById('rows');
  var selectedEl = document.getElementById('selected');
  var message = document.getElementById('message');
  var selectedId = null;
  var lastAlerts = [];

  var gridops;
  try {
    gridops = await GridOpsSDK.connect();
  } catch (err) {
    state.textContent = err.message;
    state.className = 'error';
    return;
  }
  if (!gridops.can('alerts:read')) {
    state.textContent = 'This plugin needs the "Read alerts" permission.';
    return;
  }
  state.hidden = true;
  app.hidden = false;
  if (!gridops.can('selection:write')) {
    message.textContent = 'Read-only: "Change the selected asset" is not granted.';
    message.className = 'mono muted';
  }

  function render() {
    var byAsset = {};
    lastAlerts.forEach(function (a) {
      var e = byAsset[a.asset] || (byAsset[a.asset] = { asset: a.asset, region: a.region, worst: 'good', count: 0 });
      e.count++;
      if (RANK[a.severity] > RANK[e.worst]) e.worst = a.severity;
    });
    var top = Object.keys(byAsset)
      .map(function (k) { return byAsset[k]; })
      .sort(function (x, y) { return RANK[y.worst] - RANK[x.worst] || y.count - x.count; })
      .slice(0, 6);

    rowsEl.textContent = '';
    top.forEach(function (e) {
      var tr = document.createElement('tr');
      if (e.asset === selectedId) tr.className = 'is-selected';
      tr.innerHTML =
        '<td><span class="mono name"></span><br><span class="muted region"></span></td>' +
        '<td><span class="status"><span class="dot" aria-hidden="true"></span><span class="sev"></span></span></td>' +
        '<td class="mono count"></td><td><button type="button"></button></td>';
      tr.querySelector('.name').textContent = e.asset;
      tr.querySelector('.region').textContent = e.region;
      tr.querySelector('.dot').className = 'dot ' + e.worst;
      tr.querySelector('.sev').textContent = LABEL[e.worst];
      tr.querySelector('.count').textContent = String(e.count);
      var btn = tr.querySelector('button');
      var isSel = e.asset === selectedId;
      btn.textContent = isSel ? 'Selected' : 'Select';
      btn.setAttribute('aria-label', (isSel ? 'Selected: ' : 'Select ') + e.asset);
      btn.disabled = isSel;
      btn.addEventListener('click', function () { select(e.asset); });
      rowsEl.appendChild(tr);
    });
  }

  async function select(id) {
    try {
      await gridops.selectAsset(id);
      message.className = 'mono muted';
      message.textContent = 'Selected ' + id + ' in GridOps.';
    } catch (err) {
      message.className = 'mono error';
      message.textContent = err.message;
    }
  }

  gridops.on('alerts', function (alerts) {
    lastAlerts = alerts;
    render();
  });
  if (gridops.can('selection:read')) {
    gridops.on('selection', function (asset) {
      selectedId = asset ? asset.id : null;
      selectedEl.textContent = asset ? asset.id + ' · ' + LABEL[asset.status] + ' · ' + asset.region : 'None';
      render();
    });
  } else {
    selectedEl.textContent = 'Hidden (no "See the selected asset" permission)';
  }
})();
