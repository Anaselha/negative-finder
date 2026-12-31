const EXAMPLE = {
  text: `Search term,Clicks,Cost,Conversions
emergency plumber,64,512.40,9
plumber near me,88,640.10,11
plumber near me open now,21,163.80,3
plumber salary,18,96.30,0
plumber jobs leeds,14,77.90,0
how to become a plumber,16,81.20,0
free plumbing advice,9,40.50,0
boiler repair,52,455.00,6
boiler repair manual pdf,11,58.30,0
boiler parts,23,139.00,0
boiler parts online,17,104.50,0
vaillant boiler parts,12,83.40,0
leaking tap repair,30,186.00,4
kitchen tap,41,215.20,0
bathroom fitting,26,197.60,2
drain unblocking,37,281.00,5
drain rods,15,66.10,0`,
  target: '60', level: 2, keep: 'plumber, plumbing, boiler, drain', skipped: [],
};
const BLANK = { text: '', target: '', level: 2, keep: '', skipped: [] };

let state = storage.load() || structuredClone(EXAMPLE);
let found = { words: [], exact: [], all: [] };

// Everything suggested is ticked. What the visitor unticks is remembered.
const picked = () => new Set([...found.words, ...found.exact].map((x) => x.id).filter((id) => !state.skipped.includes(id)));

function update() {
  found = Core.analyse({ text: state.text, target: Core.toNumber(state.target), level: state.level, keep: state.keep });
  const wrong = state.text.trim() && found.missing.length > 0;
  $('data').setAttribute('aria-invalid', String(Boolean(wrong)));
  $('error').replaceChildren(...(wrong ? [message('error', `No column found for: ${found.missing.join(', ')}. Add these columns to the report, then download it again.`)] : []));
  $('level').replaceChildren(segmented([[1, 'Quick'], [2, 'Normal'], [3, 'Careful']], state.level, (v) => { state.level = v; update(); }, 'How sure to be'));
  render();
  storage.save(state);
}

function headline() {
  const ids = picked();
  const cost = Core.saved(found, ids);
  $('sum').textContent = `${fmt(cost)} spent on ${plural(ids.size, 'negative')} to add`;
  $('part').textContent = `That is ${Math.round((cost / found.cost) * 100) || 0}% of the ${fmt(found.cost)} in this report, and it brought no conversion.`;
}

const row = (x) => h('label', { class: 'pick' },
  h('input', { type: 'checkbox', checked: !state.skipped.includes(x.id), onchange: (e) => {
    state.skipped = e.target.checked ? state.skipped.filter((id) => id !== x.id) : [...state.skipped, x.id];
    headline(); storage.save(state);
  } }),
  h('strong', {}, x.id), h('span', { class: 'num' }, fmt(x.cost, 2)),
  h('span', { class: 'note' }, x.terms ? `${plural(x.clicks, 'click')}. In: ${x.terms.slice(0, 4).join(', ')}${x.terms.length > 4 ? ` and ${x.terms.length - 4} more` : ''}` : plural(x.clicks, 'click')));

function part(title, text, list) {
  return list.length > 0 && h('section', { class: 'part' }, h('h3', {}, title), h('p', { class: 'note' }, text), h('div', {}, list.slice(0, 200).map(row)), list.length > 200 && h('p', { class: 'note' }, `The export has the other ${list.length - 200}.`));
}

function render() {
  if (!found.words.length && !found.exact.length) {
    $('result').replaceChildren(!found.total ? empty('Add your report', 'In Google Ads, open Insights and reports, then Search terms. Download it as CSV and open it here.')
      : !found.limit ? empty('Add what a conversion may cost', 'The tool compares each search with it.')
        : empty('Nothing to exclude', `No word in ${plural(found.total, 'search', 'searches')} cost ${fmt(found.limit)} without a conversion.`));
    return;
  }
  $('result').replaceChildren(...[
    h('h2', { id: 'sum' }), h('p', { class: 'note', id: 'part', style: 'margin-top:8px' }),
    part('Not looking to buy', 'Words such as jobs, free or pdf. No search with them converted.', found.words.filter((w) => w.reason === 'intent')),
    part('Words that cost without converting', `Together, the searches with this word cost at least ${fmt(found.limit)}. None converted.`, found.words.filter((w) => w.reason === 'cost')),
    part('Single searches', `Each one cost at least ${fmt(found.limit)} without a conversion.`, found.exact),
  ].filter(Boolean));
  headline();
}

function set(next) {
  state = next;
  $('data').value = state.text;
  $('target').value = state.target;
  $('keep').value = state.keep;
  update();
}

for (const [id, key] of [['data', 'text'], ['target', 'target'], ['keep', 'keep']]) $(id).addEventListener('input', () => { state[key] = $(id).value; update(); });
setupFile($('open'), $('data'), () => { state.text = $('data').value; state.skipped = []; update(); });
setupReset({ get: () => state, set, example: EXAMPLE, blank: BLANK });
setupExport(() => {
  const ids = picked();
  return { formats: [
    { label: 'For Google Ads', file: 'negatives.txt', text: Core.toList(found, ids) },
    { label: 'CSV', file: 'negatives.csv', type: 'text/csv', text: ids.size ? Core.toCsv(found, ids) : '' },
  ], note: ids.size ? 'Paste the list into a negative keyword list. Quotes mean phrase match, brackets exact match.' : '' };
});
set(state);
