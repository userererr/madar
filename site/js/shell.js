/* Madar app shell: compact title in the glass bar once the large title scrolls away. */
(function () {
  'use strict';
  var big = document.querySelector('.large h1'), root = document.documentElement;
  if (!big || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(function (e) { root.classList.toggle('scrolled', !e[0].isIntersecting); },
    { rootMargin: '-60px 0px 0px 0px', threshold: 0 }).observe(big);
})();
