/* Decides whether the 3D opening plays, and shows its frame while it loads. The scene itself is splash3d.js.
   The opening is decoration: anything slow, missing or broken just ends it and shows the game. */
(function () {
  var here = document.currentScript.src, box = null, stop = null;
  function read(k) { try { return JSON.parse(localStorage.getItem('mjp.' + k)); } catch (e) { return null; } }

  function wanted() {
    try {
      if (sessionStorage.getItem('mjp.opened')) return false;
      sessionStorage.setItem('mjp.opened', '1');
    } catch (e) { return false; }
    var net = navigator.connection || {}, set = read('set') || {}, slug = location.hash.slice(1);
    if (set.splash === 0 || net.saveData || /2g/.test(net.effectiveType || '')) return false;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    return !(read('signed') && (slug ? read('t.' + slug) : read('g')));      // never in the way of a game in progress
  }

  function end() {
    if (!box) return;
    var b = box, s = stop; box = stop = null;
    removeEventListener('keydown', key, true);
    [].forEach.call(document.body.children, function (e) { if (e._in) { e.inert = false; e._in = 0; } });
    b.classList.add('bye');
    setTimeout(function () { if (s) s(); b.remove(); }, 480);
  }
  function key(e) {
    if (['Tab', 'Shift', 'Control', 'Alt', 'Meta'].indexOf(e.key) >= 0 || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); e.stopPropagation(); end();
  }

  function play(opts) {
    if (box) return;
    var b = box = document.createElement('div');
    b.id = 'splash'; b.tabIndex = -1; b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', 'Opening animation');
    b.innerHTML = '<div class="foot up"><b>Mah Jongg Parlor</b><div class="load in" aria-hidden="true"><i></i></div><button type="button">Skip</button></div>';
    document.body.appendChild(b);
    b.onclick = end; addEventListener('keydown', key, true);
    var fence = function () { [].forEach.call(document.body.children, function (e) { if (e !== b && box === b && e.tagName !== 'SCRIPT' && !e.inert) { e.inert = true; e._in = 1; } }); };
    fence(); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fence);
    b.focus({ preventScroll: true });
    var late = setTimeout(function () { if (box === b) end(); }, 5000);
    import(new URL('splash3d.js', here).href).then(function (m) {
      return m.show(b, { clack: opts && opts.clack, hold: opts && opts.hold, live: function () { return box === b; }, ready: function () { clearTimeout(late); }, done: function () { if (box === b) end(); } });
    }).then(function (s) { if (box === b) stop = s; else if (s) s(); }).catch(function () { clearTimeout(late); if (box === b) end(); });
  }
  window.MJ_SPLASH = { play: play, end: end };
  if (wanted()) play();
})();
