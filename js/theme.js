// Applied before first paint so the chosen theme never flashes.
(function () {
  try {
    var t = localStorage.getItem('mutuals-theme');
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  } catch (e) {}
})();
