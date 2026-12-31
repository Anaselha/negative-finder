(function (root) {
  'use strict';

  // --- reading exports -------------------------------------------------------
  const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\u2019/g, "'").replace(/\s+/g, ' ').trim();

  function parseCsv(text, sep, limit = Infinity) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length && rows.length < limit; i++) {
      const c = text[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else if (c === '"' && !cell) quoted = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  // Reads 1,234.5 and 1 234,5 alike. "1,234" is taken as a thousand, "0,123" and "3,4" as decimals.
  function toNumber(value) {
    let s = String(value ?? '').replace(/[^\d.,-]/g, '').replace(/^[.,]+|[.,]+$/g, '');
    const comma = s.lastIndexOf(',');
    const dot = s.lastIndexOf('.');
    if (comma >= 0 && dot >= 0) s = comma > dot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (comma >= 0) s = /^-?[1-9]\d{0,2}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
    else if (s.split('.').length > 2) s = s.replace(/\./g, '');
    return Number(s) || 0;
  }

  // Finds the header row by name, so extra columns, report titles and any separator are fine.
  function readTable(text, columns, required) {
    let best = { map: {}, size: 0 };
    for (const sep of ['\t', ',', ';']) {
      parseCsv(text, sep, 12).forEach((cells, at) => {
        const header = cells.map(plain);
        const map = {};
        for (const [key, names] of Object.entries(columns)) {
          const i = header.findIndex((name) => names.includes(name));
          if (i >= 0) map[key] = i;
        }
        const size = Object.keys(map).length;
        if (size > best.size) best = { map, size, sep, at };
      });
    }
    const missing = required.filter((key) => !(key in best.map));
    if (missing.length) return { rows: [], missing, map: best.map };
    const rows = parseCsv(text, best.sep).slice(best.at + 1)
      .filter((cells) => cells.some((c) => c.trim()) && !/^total ?:/.test(plain(cells[0])))
      .map((cells) => Object.fromEntries(Object.entries(best.map).map(([key, i]) => [key, (cells[i] || '').trim()])));
    return { rows, missing, map: best.map };
  }

  // A cell that starts like a formula gets a quote mark, so a spreadsheet shows it instead of running it.
  function csvLine(cells) {
    return cells.map((v) => {
      const s = typeof v === 'string' && /^[=+@-]/.test(v) ? "'" + v : String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(',');
  }
  // ---------------------------------------------------------------------------

  const COLUMNS = {
    term: ['search term', 'search terms', 'terme de recherche', 'termes de recherche', 'search query'],
    clicks: ['clicks', 'clics'],
    cost: ['cost', 'cout', 'cost (converted currency)', 'spend'],
    conversions: ['conversions', 'conv.'],
  };
  // Words that usually mean the person is not buying. In English and in French.
  const NOT_BUYING = new Set('free job jobs salary salaries career careers internship diy meaning definition wikipedia reddit youtube pdf gratuit gratuite gratuits gratuites emploi emplois recrutement salaire stage stages formation tuto tutoriel definition'.split(' '));
  const SMALL = new Set('a an the of for in on at to and or with my your is are how what le la les l un une des du de d et ou en au aux a pour avec sur dans mon ma mes votre est comment quel quelle'.split(' '));

  const wordsOf = (s) => s.toLowerCase().normalize('NFC').match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  const contains = (words, phrase) => words.some((_, i) => phrase.every((w, j) => words[i + j] === w));

  function analyse({ text, target = 0, level = 2, keep = '' }) {
    const { rows, missing } = readTable(text, COLUMNS, ['term', 'clicks', 'cost', 'conversions']);
    const terms = new Map();
    for (const r of rows) {
      const term = r.term.toLowerCase().trim();
      if (!term) continue;
      const t = terms.get(term) || { term, words: wordsOf(term), clicks: 0, cost: 0, conversions: 0 };
      t.clicks += toNumber(r.clicks);
      t.cost += toNumber(r.cost);
      t.conversions += toNumber(r.conversions);
      terms.set(term, t);
    }
    const all = [...terms.values()];
    const limit = target * level;
    const safe = new Set(wordsOf(keep));

    const groups = new Map();
    for (const t of all) {
      const phrases = new Set();
      for (let n = 1; n <= 2; n++) for (let i = 0; i + n <= t.words.length; i++) phrases.add(t.words.slice(i, i + n).join(' '));
      for (const phrase of phrases) {
        const g = groups.get(phrase) || { phrase, words: phrase.split(' '), clicks: 0, cost: 0, conversions: 0, terms: [] };
        g.clicks += t.clicks; g.cost += t.cost; g.conversions += t.conversions; g.terms.push(t.term);
        groups.set(phrase, g);
      }
    }
    // A phrase is only suggested when no search that contains it ever converted.
    const usable = [...groups.values()].filter((g) => g.conversions === 0 && g.clicks > 0 && !g.words.every((w) => safe.has(w) || SMALL.has(w) || w.length < 2));
    const words = [];
    const take = (g, reason) => words.push({ id: `"${g.phrase}"`, phrase: g.phrase, words: g.words, clicks: g.clicks, cost: g.cost, terms: g.terms, reason });
    const covered = (g) => words.some((w) => contains(g.words, w.words));
    for (const g of usable) if (g.words.length === 1 && NOT_BUYING.has(plain(g.phrase))) take(g, 'intent');
    if (limit > 0) {
      for (const size of [1, 2]) {
        for (const g of usable) if (g.words.length === size && g.terms.length > 1 && g.cost >= limit && !covered(g)) take(g, 'cost');
      }
    }
    words.sort((a, b) => b.cost - a.cost);

    const exact = limit > 0 ? all.filter((t) => t.conversions === 0 && t.cost >= limit && !words.some((w) => contains(t.words, w.words)))
      .map((t) => ({ id: `[${t.term}]`, term: t.term, clicks: t.clicks, cost: t.cost, reason: 'cost' })).sort((a, b) => b.cost - a.cost) : [];
    const sum = (key) => all.reduce((n, t) => n + t[key], 0);
    return { words, exact, all, missing, total: all.length, cost: sum('cost'), conversions: sum('conversions'), limit };
  }

  // One search can match several negatives. Its cost is counted once.
  function saved(found, ids) {
    const phrases = found.words.filter((w) => ids.has(w.id));
    return found.all.filter((t) => ids.has(`[${t.term}]`) || phrases.some((p) => contains(t.words, p.words))).reduce((n, t) => n + t.cost, 0);
  }

  const toList = (found, ids) => [...found.words, ...found.exact].filter((x) => ids.has(x.id)).map((x) => x.id).join('\n');
  const toCsv = (found, ids) => [csvLine(['negative keyword', 'match type', 'cost', 'clicks', 'reason']),
    ...[...found.words, ...found.exact].filter((x) => ids.has(x.id)).map((x) => csvLine([x.phrase || x.term, x.phrase ? 'Phrase' : 'Exact', x.cost.toFixed(2), x.clicks, x.reason === 'intent' ? 'not buying' : 'cost without conversion']))].join('\n');

  const api = { analyse, saved, toList, toCsv, toNumber };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof self !== 'undefined' ? self : this);
