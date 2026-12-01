"""Set the app's version: python tools/set_version.py 1.1.3 [YYYY-MM-DD]

Writes the version and date into js/version.js (shown at the right end of the tab bar) and puts ?v=<version> on every
local script and stylesheet the pages load (app.html, index.html, selftest.html, credits.html). Browsers and GitHub
Pages keep old copies of files whose address has not changed, so without the new ?v= a visitor can go on running the
old code after a release; with it, the first load after a release fetches every file afresh.
"""
import datetime, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ['app.html', 'index.html', 'selftest.html', 'credits.html']
# src="js/x.js", src="data/x.js", src="vendor/...", href="css/x.css" (with or without an old ?v=); never http(s) URLs
TAG = re.compile(r'((?:src|href)=")((?:js|data|vendor|css)/[^"?#]+\.(?:js|css))(?:\?v=[^"#]*)?(")')


def main():
    if len(sys.argv) < 2 or not re.fullmatch(r'\d+\.\d+\.\d+', sys.argv[1]):
        sys.exit(__doc__)
    ver = sys.argv[1]
    date = sys.argv[2] if len(sys.argv) > 2 else datetime.date.today().isoformat()
    vjs = ROOT / 'js' / 'version.js'
    text, n = re.subn(r"window\.APP_VERSION = \{ version: '[^']*', date: '[^']*' \};",
                      f"window.APP_VERSION = {{ version: '{ver}', date: '{date}' }};", vjs.read_text(encoding='utf-8'))
    if n != 1:
        sys.exit('js/version.js: APP_VERSION line not found')
    vjs.write_text(text, encoding='utf-8')
    for name in PAGES:
        p = ROOT / name
        if not p.exists():
            continue
        html, k = TAG.subn(lambda m: f'{m.group(1)}{m.group(2)}?v={ver}{m.group(3)}', p.read_text(encoding='utf-8'))
        p.write_text(html, encoding='utf-8')
        print(f'{name}: {k} files tagged ?v={ver}')
    print(f'js/version.js: {ver}, {date}')


if __name__ == '__main__':
    main()
