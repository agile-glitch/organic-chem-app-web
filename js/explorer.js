/* Compound Explorer — search and browse the AgileCHEM library (4,735,254 entries from AgileSynth's AG4 index).
   Search by name, SMILES, InChIKey, CAS number, ChEMBL/ChEBI/PubChem/UniProt id or AG4 entry number.
   Each result shows identifiers and links to external databases; "View in Molecule tab" opens the compound
   with 2D/3D structure and all ten label types. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const page = $('page-explorer');
  if (!page) return;
  const AG4 = window.AG4;
  if (!AG4) { page.innerHTML = '<p>The AG4 index is not loaded.</p>'; return; }

  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const input = $('explInput'), goBtn = $('explGo'), randomBtn = $('explRandom'), clearBtn = $('explClear');
  const suggestBox = $('explSuggest'), statusEl = $('explStatus'), resultsEl = $('explResults'), detailEl = $('explDetail');
  const countEl = $('explCount');
  let suggestTimer = null, suggestIdx = -1;

  AG4.meta().then(m => {
    countEl.textContent = m.entries.toLocaleString() + ' compounds from AgileSynth';
    resultsEl.innerHTML = '<div class="expl-welcome">' +
      '<p>Search the AgileCHEM library — <b>' + m.entries.toLocaleString() + '</b> compounds from AgileSynth\'s AG4 database.</p>' +
      '<p class="expl-examples"><b>Try:</b> ' +
      '<span class="expl-eg" data-q="aspirin">aspirin</span> · ' +
      '<span class="expl-eg" data-q="50-78-2">50-78-2</span> · ' +
      '<span class="expl-eg" data-q="CHEMBL25">CHEMBL25</span> · ' +
      '<span class="expl-eg" data-q="CHEBI:15365">CHEBI:15365</span> · ' +
      '<span class="expl-eg" data-q="CID 2244">CID 2244</span> · ' +
      '<span class="expl-eg" data-q="BSYNRYMUTXBXSQ-UHFFFAOYSA-N">BSYNRYMUTXBXSQ…</span> · ' +
      '<span class="expl-eg" data-q="entry 302">entry 302</span>' +
      '</p></div>';
    resultsEl.querySelectorAll('.expl-eg').forEach(el => {
      el.addEventListener('click', () => { input.value = el.dataset.q; doSearch(el.dataset.q); });
    });
  }).catch(() => {});

  function setStatus(text, busy) {
    if (!text) { statusEl.hidden = true; return; }
    statusEl.hidden = false;
    statusEl.innerHTML = (busy ? '<span class="mv-spin" aria-hidden="true"></span> ' : '') + esc(text);
  }

  function formulaHTML(f) {
    if (!f) return '';
    return f.replace(/(\d+)/g, '<sub>$1</sub>');
  }

  function kindShort(kind) {
    if (!kind) return '';
    if (kind.startsWith('name only')) return 'name only';
    const parts = kind.split(';').map(s => s.trim());
    if (parts.length <= 2) return kind;
    return parts.slice(0, 2).join('; ') + ' …';
  }

  /* ================================================================ search */
  async function doSearch(text) {
    const q = (text || input.value).trim();
    if (!q) return;
    detailEl.hidden = true;
    setStatus('Searching…', true);
    resultsEl.innerHTML = '';
    try {
      const hits = await AG4.find(q);
      if (!hits.length) {
        setStatus('No compounds found for "' + q + '".', false);
        return;
      }
      setStatus(hits.length + (hits.length === 50 ? '+' : '') + ' result' + (hits.length !== 1 ? 's' : ''), false);
      renderResults(hits);
      if (hits.length === 1) showDetail(hits[0]);
    } catch (e) {
      setStatus('Error: ' + e.message, false);
    }
  }

  function renderResults(hits) {
    resultsEl.innerHTML = hits.map(h => `<div class="expl-card" data-id="${h.id}">
      <div class="expl-card-name">${esc(h.name)}</div>
      <div class="expl-card-formula">${formulaHTML(h.formula)}</div>
      <div class="expl-card-ids">${[
        h.cas ? 'CAS ' + esc(h.cas) : '',
        h.chembl ? esc(h.chembl) : '',
        h.chebi ? esc(h.chebi) : '',
        h.pubchem ? 'PubChem ' + esc(h.pubchem) : ''
      ].filter(Boolean).join(' · ') || '<span class="expl-dim">entry ' + h.id + '</span>'}</div>
      <div class="expl-card-kind">${esc(kindShort(h.kind))}</div>
    </div>`).join('');
    resultsEl.querySelectorAll('.expl-card').forEach(card => {
      card.addEventListener('click', async () => {
        const entry = await AG4.entry(+card.dataset.id);
        if (entry) showDetail(entry);
      });
    });
  }

  function showDetail(h) {
    detailEl.hidden = false;
    $('explName').textContent = h.name;
    $('explFormula').innerHTML = formulaHTML(h.formula);
    const rows = [
      ['Entry', '#' + h.id],
      ['SMILES', h.smiles || '—'],
      ['InChIKey', h.inchikey || '—'],
      ['Formula', h.formula || '—'],
      ['CAS', h.cas || '—'],
      ['Kind', h.kind || '—'],
    ];
    $('explInfo').innerHTML = rows.map(([k, v]) =>
      `<tr><th>${esc(k)}</th><td>${k === 'Formula' ? formulaHTML(v) : esc(v)}</td></tr>`
    ).join('');

    const links = [];
    if (h.chembl) links.push(`<a href="https://www.ebi.ac.uk/chembl/compound_report_card/${esc(h.chembl)}/" target="_blank" rel="noopener">${esc(h.chembl)}</a>`);
    if (h.chebi) links.push(`<a href="https://www.ebi.ac.uk/chebi/searchId.do?chebiId=${esc(h.chebi)}" target="_blank" rel="noopener">${esc(h.chebi)}</a>`);
    if (h.pubchem) links.push(`<a href="https://pubchem.ncbi.nlm.nih.gov/compound/${esc(h.pubchem)}" target="_blank" rel="noopener">PubChem ${esc(h.pubchem)}</a>`);
    if (h.uniprot) links.push(`<a href="https://www.uniprot.org/uniprot/${esc(h.uniprot)}" target="_blank" rel="noopener">UniProt ${esc(h.uniprot)}</a>`);
    if (h.cas) links.push(`<a href="https://commonchemistry.cas.org/detail?cas_rn=${esc(h.cas)}" target="_blank" rel="noopener">CAS ${esc(h.cas)}</a>`);
    $('explLinks').innerHTML = links.length ? '<h4>External databases</h4>' + links.join(' · ') : '';

    const also = h.also && h.also.length ? h.also : [];
    const alsoEl = $('explAlso');
    if (also.length) {
      alsoEl.hidden = false;
      $('explAlsoList').innerHTML = also.map(a => `<span class="expl-alias">${esc(a)}</span>`).join('');
    } else {
      alsoEl.hidden = true;
    }

    $('explViewMol').onclick = () => {
      if (!h.smiles || !window.MolView) return;
      const molIn = document.getElementById('molInput');
      if (molIn) molIn.value = h.smiles;
      window.MolView.show(h.smiles, { source: 'AgileCHEM library entry ' + h.id + ': ' + h.name });
      const molTab = document.querySelector('.tab[data-page="mol"]');
      if (molTab) molTab.click();
    };
    $('explCopySmiles').onclick = () => {
      if (h.smiles) navigator.clipboard.writeText(h.smiles).catch(() => {});
    };
    $('explCopyInchi').onclick = () => {
      if (h.inchikey) navigator.clipboard.writeText(h.inchikey).catch(() => {});
    };

    detailEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ================================================================ suggestions (autocomplete) */
  function showSuggestions(prefix) {
    if (prefix.length < 2) { suggestBox.hidden = true; return; }
    clearTimeout(suggestTimer);
    suggestTimer = setTimeout(async () => {
      try {
        const hits = await AG4.suggest(prefix, 12);
        if (!hits.length) { suggestBox.hidden = true; return; }
        suggestIdx = -1;
        suggestBox.innerHTML = hits.map((h, i) =>
          `<div data-i="${i}" data-id="${h.id}">${esc(h.name)} <span>entry ${h.id}</span></div>`
        ).join('');
        suggestBox.hidden = false;
        suggestBox.querySelectorAll('div').forEach(div => {
          div.addEventListener('click', async () => {
            input.value = div.textContent.replace(/\s*entry \d+$/, '');
            suggestBox.hidden = true;
            const entry = await AG4.entry(+div.dataset.id);
            if (entry) {
              renderResults([entry]);
              showDetail(entry);
              setStatus('1 result', false);
            }
          });
        });
      } catch (e) { suggestBox.hidden = true; }
    }, 180);
  }

  input.addEventListener('input', () => showSuggestions(input.value));
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { suggestBox.hidden = true; doSearch(); return; }
    const items = suggestBox.querySelectorAll('div');
    if (!items.length || suggestBox.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); suggestIdx = Math.min(suggestIdx + 1, items.length - 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); suggestIdx = Math.max(suggestIdx - 1, -1); }
    else if (e.key === 'Escape') { suggestBox.hidden = true; return; }
    else return;
    items.forEach((d, i) => d.classList.toggle('on', i === suggestIdx));
    if (suggestIdx >= 0) input.value = items[suggestIdx].textContent.replace(/\s*entry \d+$/, '');
  });
  input.addEventListener('blur', () => setTimeout(() => { suggestBox.hidden = true; }, 200));

  goBtn.addEventListener('click', () => doSearch());
  clearBtn.addEventListener('click', () => {
    input.value = '';
    resultsEl.innerHTML = '';
    detailEl.hidden = true;
    setStatus('', false);
  });

  /* ================================================================ random compound */
  randomBtn.addEventListener('click', async () => {
    suggestBox.hidden = true;
    setStatus('Loading a random compound…', true);
    try {
      const m = await AG4.meta();
      const id = 1 + Math.floor(Math.random() * m.entries);
      const entry = await AG4.entry(id);
      if (entry) {
        input.value = entry.name;
        renderResults([entry]);
        showDetail(entry);
        setStatus('Random: entry ' + entry.id, false);
      } else {
        setStatus('Could not load entry ' + id, false);
      }
    } catch (e) {
      setStatus('Error: ' + e.message, false);
    }
  });

  /* ================================================================ public API (for hand-offs from other tabs) */
  window.Explorer = {
    search(text) { input.value = text; return doSearch(text); },
    show(id) {
      return AG4.entry(id).then(entry => {
        if (entry) { input.value = entry.name; renderResults([entry]); showDetail(entry); setStatus('Entry ' + entry.id, false); }
      });
    }
  };
})();
