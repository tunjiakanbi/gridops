// Sets the theme before first paint so there is no flash. Kept external so the CSP needs no inline scripts.
try {
  var t = localStorage.getItem('gridops-theme');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  else if (window.matchMedia('(prefers-color-scheme: light)').matches) document.documentElement.dataset.theme = 'light';
} catch (e) {}
