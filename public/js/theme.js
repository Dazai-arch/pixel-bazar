(function () {
  try {
    var t = localStorage.getItem('pb-theme');
    if (t) document.documentElement.setAttribute('data-theme', t);
  } catch (e) { /* storage unavailable */ }
})();
