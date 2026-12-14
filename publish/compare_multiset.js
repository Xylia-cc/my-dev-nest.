// 多重集逐行对比：键 = 仓库|父件|类别|来源（正确处理同类别双实例）
const XLSX = require('xlsx');
const path = require('path');

function load(p) {
  const rp = path.resolve(p);
  delete require.cache[require.resolve(rp)];
  return require(rp);
}
function run(e, file) {
  const eng = load(e);
  const wb = XLSX.readFile(file);
  const g = n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' });
  return eng.compute(g('BOM关系'), g('需求'), g('库存'), { capByDemand: true });
}
function multiset(results) {
  const m = new Map();
  results.forEach(r => {
    const k = r.warehouse + '|' + r.parent + '|' + r.category + '|' + (r.source || '');
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r.assembled);
  });
  m.forEach(v => v.sort((x, y) => x - y));
  return m;
}

const A = process.argv[2];
const B = process.argv[3] || 'assembly_calculator/engine.js';
const FILE = process.argv[4] || '.workbuddy/tmp/tpl_new.xlsx';

const ra = run(A, FILE);
const rb = run(B, FILE);
console.log('总组装: ' + ra.totals.assembled + ' → ' + rb.totals.assembled + '  结果行: ' + ra.results.length + ' → ' + rb.results.length);

const ma = multiset(ra.results);
const mb = multiset(rb.results);
const keys = new Set([...ma.keys(), ...mb.keys()]);
let changed = 0;
const changes = [];
keys.forEach(k => {
  const va = ma.get(k) || [];
  const vb = mb.get(k) || [];
  if (va.length !== vb.length || va.some((v, i) => v !== vb[i])) {
    changed++;
    changes.push('  变化: ' + k + '  [' + va.join(',') + '] → [' + vb.join(',') + ']');
  }
});
changes.forEach(c => console.log(c));
console.log('');
console.log('有变化的键: ' + changed + ' / ' + keys.size);
