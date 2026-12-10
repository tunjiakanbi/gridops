// Sample GridOps plugin: how much headroom each feeder has before its limit.
// Needs only `telemetry:read`.
(async function () {
  var state = document.getElementById('state');
  var list = document.getElementById('feeders');
  var foot = document.getElementById('foot');
  var FEEDERS = [
    { key: 'a', name: 'Feeder A', site: 'Northgate' },
    { key: 'b', name: 'Feeder B', site: 'Lakeside' },
    { key: 'c', name: 'Feeder C', site: 'West yards' },
  ];
  var SCALE = 150; // MW shown across the full bar

  var gridops;
  try {
    gridops = await GridOpsSDK.connect();
  } catch (err) {
    state.textContent = err.message;
    state.className = 'error';
    return;
  }
  if (!gridops.can('telemetry:read')) {
    state.textContent = 'This plugin needs the "Read live telemetry" permission.';
    return;
  }

  // Build rows once, update them in place.
  var rows = {};
  FEEDERS.forEach(function (f) {
    var li = document.createElement('li');
    li.className = 'row';
    li.innerHTML =
      '<span><span class="name"></span> <span class="muted"></span></span>' +
      '<span class="value"><span class="status"><span class="dot" aria-hidden="true"></span><span class="mono label"></span></span></span>' +
      '<span class="bar" aria-hidden="true"><span class="fill"></span><span class="limit"></span></span>';
    li.querySelector('.name').textContent = f.name;
    li.querySelector('.muted').textContent = f.site;
    list.appendChild(li);
    rows[f.key] = li;
  });

  gridops.on('telemetry', function (t) {
    state.hidden = true;
    list.hidden = false;
    foot.hidden = false;
    FEEDERS.forEach(function (f) {
      var mw = t.feeders[f.key];
      var headroom = t.limitMw - mw;
      var level = headroom < 0 ? 'critical' : headroom < 20 ? 'warning' : 'good';
      var li = rows[f.key];
      var fill = li.querySelector('.fill');
      fill.style.width = Math.min(100, (mw / SCALE) * 100) + '%';
      fill.className = 'fill ' + (level === 'good' ? '' : level);
      li.querySelector('.limit').style.left = (t.limitMw / SCALE) * 100 + '%';
      li.querySelector('.dot').className = 'dot ' + level;
      li.querySelector('.label').textContent =
        headroom < 0 ? Math.abs(headroom).toFixed(1) + ' MW over' : headroom.toFixed(1) + ' MW left';
    });
    foot.textContent = 'Limit ' + t.limitMw + ' MW · updated ' + new Date(t.t).toLocaleTimeString();
  });
})();
