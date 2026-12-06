/* The Tables page: the reference tables of chemistry, biochemistry and medicine that AgileSynth reads (its knowledge/
   folder), copied to data/knowledge/ by tools/agilesynth_import.py: index.json (what each table holds, its columns and
   where every value came from) and one gzipped tab-separated file per table, fetched when the table is opened.

     Knowledge.open(name, filter)   show a table (optionally filtered)
     Knowledge.table(name)          → Promise<{header[], columns[], rows[][]}>  the table as read

   Each file: "#" lines (what it holds, the source and how to cite it), then the column names, then the rows. An empty
   cell is unknown or not applicable, never zero. */
(() => {
  'use strict';
  const BASE = (() => {
    const s = document.currentScript && document.currentScript.src;
    return s ? new URL('../data/knowledge/', s).href : 'data/knowledge/';
  })();
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const PAGE = 200;
  let indexP = null;
  const tables = new Map();
  const S = { name: null, filter: '', col: -1, sort: -1, dir: 1, page: 0 };

  function index() {
    if (!indexP) indexP = fetch(BASE + 'index.json').then(r => { if (!r.ok) throw new Error('the reference tables are not on this site (data/knowledge/index.json: ' + r.status + ')'); return r.json(); });
    return indexP;
  }
  async function gunzip(buf) {
    const b = new Uint8Array(buf);
    if (!(b[0] === 0x1f && b[1] === 0x8b)) return new TextDecoder().decode(b);
    if (typeof DecompressionStream !== 'function') throw new Error('this browser cannot unpack the tables (no DecompressionStream)');
    return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  function table(name) {
    if (!tables.has(name)) {
      const p = index().then(I => {
        const t = I.tables.find(x => x.name === name);
        if (!t) throw new Error('no table ' + name);
        return fetch(BASE + t.file).then(r => { if (!r.ok) throw new Error(t.file + ': ' + r.status); return r.arrayBuffer(); }).then(gunzip).then(text => {
          const ls = text.split('\n'), header = [];
          let k = 0;
          while (k < ls.length && ls[k].startsWith('#')) header.push(ls[k++].replace(/^#\s?/, ''));
          const cols = (ls[k++] || '').split('\t');
          const rows = [];
          for (; k < ls.length; k++) if (ls[k]) rows.push(ls[k].split('\t'));
          return { info: t, header, cols, rows };
        });
      });
      p.catch(() => tables.delete(name));
      tables.set(name, p);
    }
    return tables.get(name);
  }

  async function renderList() {
    const box = $('kbList');
    let I;
    try { I = await index(); } catch (e) { box.innerHTML = `<p class="hint">${esc(e.message)}</p>`; return; }
    $('kbAbout').innerHTML = `${esc((I.what_this_is || '').replace(/ Every table is a tab-separated file.*$/, ''))} <span class="hint">From ${esc(I.source || 'agile-glitch/AgileSynth')} (knowledge/), ${I.tables.length} tables, `
      + `${I.tables.reduce((s, t) => s + (t.rows || 0), 0).toLocaleString('en')} rows. An empty cell is unknown or not applicable, never zero.</span>`;
    const q = ($('kbFind').value || '').trim().toLowerCase();
    const list = I.tables.filter(t => !q || t.name.toLowerCase().includes(q) || (t.holds || '').toLowerCase().includes(q)
      || (t.columns || []).some(c => c.name.toLowerCase().includes(q)));
    box.innerHTML = list.map(t => `<button class="kb-item${t.name === S.name ? ' on' : ''}" data-t="${esc(t.name)}" title="${esc((t.holds || '').slice(0, 400))}">`
      + `<b>${esc(t.name.replace(/_/g, ' '))}</b><small>${(t.rows || 0).toLocaleString('en')} rows</small></button>`).join('')
      || '<p class="hint">No table matches.</p>';
  }

  function matches(row, f, col) {
    if (!f) return true;
    if (col >= 0) return (row[col] || '').toLowerCase().includes(f);
    for (const c of row) if (c && c.toLowerCase().includes(f)) return true;
    return false;
  }
  async function renderTable() {
    const box = $('kbTable');
    if (!S.name) { box.innerHTML = '<p class="hint">Choose a table on the left.</p>'; return; }
    box.innerHTML = '<p class="hint">Reading the table…</p>';
    let T;
    try { T = await table(S.name); } catch (e) { box.innerHTML = `<p class="hint">${esc(e.message)}</p>`; return; }
    if (T.info.name !== S.name) return;
    const meaning = new Map((T.info.columns || []).map(c => [c.name, c]));
    const f = S.filter.trim().toLowerCase();
    let rows = T.rows.filter(r => matches(r, f, S.col));
    if (S.sort >= 0) {
      const k = S.sort, num = rows.every(r => r[k] === '' || r[k] == null || !isNaN(+r[k]));
      rows = rows.slice().sort((a, b) => {
        const x = a[k] || '', y = b[k] || '';
        if (x === '' || y === '') return x === y ? 0 : x === '' ? 1 : -1;      // empty (unknown) last either way
        return S.dir * (num ? +x - +y : x.localeCompare(y));
      });
    }
    const pages = Math.max(1, Math.ceil(rows.length / PAGE));
    S.page = Math.min(S.page, pages - 1);
    const shown = rows.slice(S.page * PAGE, (S.page + 1) * PAGE);
    const head = T.cols.map((c, i) => {
      const m = meaning.get(c);
      return `<th data-k="${i}" title="${esc(m ? m.meaning + (m.type ? ' (' + m.type + ')' : '') : c)} · click to sort">${esc(c)}${S.sort === i ? (S.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`;
    }).join('');
    const isSmi = T.cols.map(c => (meaning.get(c) || {}).type === 'smiles' || c === 'smiles');
    const body = shown.map(r => '<tr>' + T.cols.map((_, i) => {
      const v = r[i] || '';
      if (v && isSmi[i] && window.MolView) return `<td><a href="#mol" class="kb-smi" data-smi="${esc(v)}" title="show in the Molecule tab">${esc(v.length > 80 ? v.slice(0, 78) + '…' : v)}</a></td>`;
      return `<td${v.length > 80 ? ` title="${esc(v)}"` : ''}>${esc(v.length > 80 ? v.slice(0, 78) + '…' : v)}</td>`;
    }).join('') + '</tr>').join('');
    const colOpts = '<option value="-1">any column</option>' + T.cols.map((c, i) => `<option value="${i}"${S.col === i ? ' selected' : ''}>${esc(c)}</option>`).join('');
    box.innerHTML = `<h2 style="margin-top:0">${esc(S.name.replace(/_/g, ' '))} <small>${T.rows.length.toLocaleString('en')} rows · ${T.cols.length} columns</small></h2>`
      + `<details class="kb-head"><summary>What it holds, where the values come from, how to cite them</summary><pre>${esc(T.header.join('\n'))}</pre>`
      + ((T.info.columns || []).length ? '<table class="kb-cols"><tr><th>column</th><th>type</th><th>meaning</th></tr>'
        + T.info.columns.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.type || '')}</td><td>${esc(c.meaning || '')}</td></tr>`).join('') + '</table>' : '')
      + '</details>'
      + `<div class="toolbar"><span class="lbl">Find</span><input id="kbFilter" type="search" value="${esc(S.filter)}" placeholder="text in a row" style="width:240px">`
      + `<span class="lbl">in</span><select id="kbCol">${colOpts}</select>`
      + `<span class="hint">${rows.length.toLocaleString('en')} matching${pages > 1 ? ` · page ${S.page + 1} of ${pages}` : ''}</span>`
      + (pages > 1 ? `<button id="kbPrev"${S.page ? '' : ' disabled'}>‹ Previous</button><button id="kbNext"${S.page < pages - 1 ? '' : ' disabled'}>Next ›</button>` : '')
      + `<a class="kb-dl" href="${esc(BASE + T.info.file)}" download="${esc(S.name)}.tsv.gz" title="the table as AgileSynth holds it (tab-separated, gzipped)">Download</a></div>`
      + `<div class="kb-scroll"><table class="kb-rows"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
    const fi = $('kbFilter');
    fi.addEventListener('input', () => { S.filter = fi.value; S.page = 0; clearTimeout(fi._t); fi._t = setTimeout(() => renderTable().then(() => { const g = $('kbFilter'); g.focus(); g.setSelectionRange(g.value.length, g.value.length); }), 250); });
    $('kbCol').addEventListener('change', e => { S.col = +e.target.value; S.page = 0; renderTable(); });
    if ($('kbPrev')) $('kbPrev').addEventListener('click', () => { S.page--; renderTable(); });
    if ($('kbNext')) $('kbNext').addEventListener('click', () => { S.page++; renderTable(); });
    box.querySelectorAll('.kb-smi').forEach(a => a.addEventListener('click', e => {
      e.preventDefault();
      const tab = document.querySelector('.tab[data-page="mol"]'); if (tab) tab.click();
      const inp = document.getElementById('molInput'); if (inp) inp.value = a.dataset.smi;
      window.MolView.show(a.dataset.smi);
    }));
    box.querySelectorAll('.kb-rows th').forEach(th => th.addEventListener('click', () => {
      const k = +th.dataset.k;
      if (S.sort === k) S.dir = -S.dir; else { S.sort = k; S.dir = 1; }
      renderTable();
    }));
  }

  function open(name, filter) {
    S.name = name; S.filter = filter || ''; S.col = -1; S.sort = -1; S.dir = 1; S.page = 0;
    renderList(); return renderTable();
  }

  function init() {
    if (!$('kbList')) return;
    $('kbFind').addEventListener('input', renderList);
    $('kbList').addEventListener('click', e => { const b = e.target.closest('.kb-item'); if (b) open(b.dataset.t); });
    let started = false;
    const start = () => { if (started) return; started = true; renderList(); renderTable(); };
    // read the index only when the page is first shown
    const page = $('page-knowledge');
    if (page.classList.contains('active')) start();
    else new MutationObserver((_, ob) => { if (page.classList.contains('active')) { ob.disconnect(); start(); } }).observe(page, { attributes: true, attributeFilter: ['class'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.Knowledge = { open, table, index, BASE };
})();
