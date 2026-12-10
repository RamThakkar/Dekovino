// Scales the 1360 x 765 stage so the whole design always fits the window.
(function () {
  var stage = document.querySelector('.stage');
  function fit() {
    var w = document.documentElement.clientWidth || window.innerWidth;
    var h = document.documentElement.clientHeight || window.innerHeight;
    stage.style.setProperty('--fit', Math.min(w / 1360, h / 765));
  }
  window.addEventListener('resize', fit);
  window.addEventListener('load', fit);
  if (window.ResizeObserver) new ResizeObserver(fit).observe(document.documentElement);
  fit();
})();
