/* The app's version, shown at the right end of the tab bar. To publish a new version run
     python tools/set_version.py 1.1.3        (1.2.0 for new features, 1.1.3 for fixes; the date defaults to today)
   which also puts ?v=<version> on every script and stylesheet the pages load, so browsers fetch the new files instead of
   running old copies they kept. */
window.APP_VERSION = { version: '1.2.1', date: '2026-12-01' };
(() => {
  const v = window.APP_VERSION, el = document.getElementById('appVersion');
  if (!el) return;
  const d = new Date(v.date + 'T00:00:00');
  el.textContent = 'v' + v.version;
  el.title = 'Version ' + v.version + ', ' + (isNaN(d) ? v.date : d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }));
})();
