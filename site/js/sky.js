/* Madar sky: a light gold starfield on one canvas. ~60 points, capped DPR, ~30fps,
   stops when the tab is hidden and draws a single still frame under reduced motion. */
(function () {
  'use strict';
  var c = document.getElementById('stars');
  if (!c || !c.getContext) return;
  var x = c.getContext('2d'), root = document.documentElement;
  var mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var W = 0, H = 0, D = 1, stars = [], raf = 0, last = 0;
  function seed() {
    var n = Math.round(Math.min(70, Math.max(34, W * H / 14000)));
    stars = [];
    for (var i = 0; i < n; i++) {
      stars.push({
        x: Math.random() * W, y: Math.random() * H * .9,
        r: Math.random() < .12 ? 1.1 + Math.random() * .7 : .45 + Math.random() * .55,
        a: .25 + Math.random() * .6, s: .4 + Math.random() * 1.4, p: Math.random() * 6.28,
        v: .02 + Math.random() * .05, g: Math.random() < .55
      });
    }
  }
  function size() {
    D = Math.min(window.devicePixelRatio || 1, 2);
    var w = innerWidth, h = innerHeight, re = w !== W || !stars.length;
    W = w; H = h;
    c.width = Math.round(W * D); c.height = Math.round(H * D);
    x.setTransform(D, 0, 0, D, 0, 0);
    if (re) seed();
    draw(0);
  }
  function draw(t) {
    x.clearRect(0, 0, W, H);
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i], tw = .55 + .45 * Math.sin(t / 1000 * s.s + s.p);
      x.globalAlpha = s.a * tw;
      x.fillStyle = s.g ? '#f6d6a6' : '#fff6ea';
      x.beginPath(); x.arc(s.x, s.y, s.r, 0, 6.2832); x.fill();
      if (s.r > 1.1) { x.globalAlpha = s.a * tw * .18; x.beginPath(); x.arc(s.x, s.y, s.r * 3.2, 0, 6.2832); x.fill(); }
    }
    x.globalAlpha = 1;
  }
  function tick(t) {
    raf = requestAnimationFrame(tick);
    if (t - last < 33) return;
    var dt = last ? Math.min(t - last, 100) : 33; last = t;
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i]; s.y -= s.v * dt / 33; if (s.y < -4) { s.y = H + 4; s.x = Math.random() * W; }
    }
    draw(t);
  }
  function run() {
    cancelAnimationFrame(raf); raf = 0; last = 0;
    var still = mq.matches || document.hidden;
    root.classList.toggle('paused', !!document.hidden);
    document.querySelectorAll('svg').forEach(function (g) { if (g.pauseAnimations) { still ? g.pauseAnimations() : g.unpauseAnimations(); } });
    if (!still) raf = requestAnimationFrame(tick);
  }
  var rt; addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(size, 150); });
  document.addEventListener('visibilitychange', run);
  if (mq.addEventListener) mq.addEventListener('change', run);
  size(); run();
})();
