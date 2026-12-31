const test = require('node:test');
const assert = require('node:assert/strict');
const { analyse, saved, toList, toCsv } = require('../core.js');

const HEAD = 'Search term,Clicks,Cost,Conversions\n';
const run = (rows, more) => analyse({ text: HEAD + rows.join('\n'), target: 50, level: 2, ...more });
const ids = (list) => list.map((x) => x.id);

test('suggests a word only when its searches together cost enough', () => {
  const found = run(['boiler parts,10,60,0', 'cheap parts,10,50,0', 'boiler repair,10,50,3']);
  assert.deepEqual(ids(found.words), ['"parts"']);
  assert.equal(found.words[0].cost, 110);
});

test('never suggests a word that converted once', () => {
  assert.deepEqual(ids(run(['boiler parts,10,90,0', 'parts shop,10,90,0', 'parts,1,5,0.5']).words), []);
});

test('uses two words when one alone is not safe', () => {
  const found = run(['red tap kit,9,60,0', 'red tap set,9,60,0', 'red door,9,60,2', 'tap repair,9,60,2']);
  assert.deepEqual(ids(found.words), ['"red tap"']);
});

test('protected words stay, alone or together', () => {
  const rows = ['boiler parts,10,90,0', 'boiler shop,10,90,0'];
  assert.deepEqual(ids(run(rows).words), ['"boiler"']);
  assert.deepEqual(ids(run(rows, { keep: 'Boiler' }).words), []);
});

test('flags words that show no wish to buy, whatever they cost', () => {
  const found = run(['plumber jobs,2,4,0', 'emploi plombier,1,2,0'], { target: 0 });
  assert.deepEqual(ids(found.words), ['"jobs"', '"emploi"']);
  assert.equal(found.words[0].reason, 'intent');
  assert.deepEqual(ids(run(['plumber jobs,2,4,1']).words), []);
});

test('single searches are exact and skip what a word already covers', () => {
  const found = run(['kitchen tap,40,200,0', 'free quote,40,200,0']);
  assert.deepEqual(ids(found.exact), ['[kitchen tap]']);
});

test('the careful level asks for more spend', () => {
  assert.equal(run(['kitchen tap,40,120,0'], { level: 3 }).exact.length, 0);
  assert.equal(run(['kitchen tap,40,120,0'], { level: 2 }).exact.length, 1);
});

test('counts the cost of a search once', () => {
  const found = run(['free pdf,1,10,0', 'free,1,5,0']);
  assert.equal(saved(found, new Set(['"free"', '"pdf"'])), 15);
});

test('reads a French report with a title and total lines', () => {
  const found = analyse({ text: 'Rapport\n1 juin\nTerme de recherche;Clics;Co\u00fbt;Conversions\nplombier gratuit;3;1 200,50;0,00\nTotal : compte;3;1 200,50;0', target: 50 });
  assert.equal(found.total, 1);
  assert.equal(found.cost, 1200.5);
  assert.deepEqual(ids(found.words), ['"gratuit"']);
});

test('small words and other alphabets', () => {
  assert.deepEqual(ids(run(['the of,9,90,0', 'the a,9,90,0']).words), []);
  assert.deepEqual(ids(run(['\u0642\u0637\u0639 \u063a\u064a\u0627\u0631,9,60,0', '\u0642\u0637\u0639,9,60,0']).words), ['"\u0642\u0637\u0639"']);
});

test('exports the chosen negatives only', () => {
  const found = run(['free pdf,1,10,0', 'kitchen tap,40,200,0']);
  const chosen = new Set(['"free"', '[kitchen tap]']);
  assert.equal(toList(found, chosen), '"free"\n[kitchen tap]');
  assert.equal(toCsv(found, chosen).split('\n')[2], 'kitchen tap,Exact,200.00,40,cost without conversion');
});
