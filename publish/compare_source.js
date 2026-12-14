// 需求来源改动：修复前后逐行对比（26 个模板）
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

function load(p) {
  const rp = path.resolve(p);
  delete require.cache[require.resolve(rp)];
  return require(rp);
}
function run(enginePath, file) {
  const eng = load(enginePath);
  const wb = XLSX.readFile(file);
  const g = n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' });
  return eng.compute(g('BOM关系'), g('需求'), g('库存'), { capByDemand: true });
}

const OLD = process.argv[2] || '.workbuddy/tmp/engine_old_src.js';
const NEW = 'assembly_calculator/engine.js';
const DIR = 'E:/1新建文件夹/桌面/分仓-组装/';

const files = fs.readdirSync(DIR).filter(f => f.endsWith('.xlsx')).sort();
let totalUp = 0, totalDown = 0, totalSame = 0, totalGone = 0, totalAdded = 0;
const allWorse = [];

console.log('=== 逐模板对比 ===');
files.forEach(f => {
  const file = DIR + f;
  let a, b;
  try {
    a = run(OLD, file);
    b = run(NEW, file);
  } catch (e) {
    console.log('  ⚠ ' + f + ' → ' + e.message);
    return;
  }
  const key = r => r.warehouse + '|' + r.parent + '|' + (r.category || '') + '|' + (r.source || '');
  const ka = r => r.warehouse + '|' + r.parent + '|' + (r.category || '');
  const ma = new Map(a.results.map(r => [ka(r), r.assembled]));
  const mb = new Map(b.results.map(r => [ka(r), r.assembled]));
  let up = 0, down = 0, same = 0;
  const worse = [];
  b.results.forEach(r => {
    const o = ma.get(ka(r));
    if (o === undefined) return;
    if (r.assembled > o) up++;
    else if (r.assembled < o) { down++; worse.push(ka(r) + ':' + o + '→' + r.assembled); }
    else same++;
  });
  const sa = new Set(a.results.map(ka));
  const sb = new Set(b.results.map(ka));
  const gone = [...sa].filter(k => !sb.has(k));
  const added = [...sb].filter(k => !sa.has(k));
  totalUp += up; totalDown += down; totalSame += same;
  totalGone += gone.length; totalAdded += added.length;
  worse.forEach(w => allWorse.push(f + ' → ' + w));
  console.log('  ' + (up + down + gone.length + added.length === 0 ? '✓' : '△') + ' ' + f.padEnd(30)
    + ' 旧=' + String(a.totals.assembled).padStart(6) + ' 新=' + String(b.totals.assembled).padStart(6)
    + ' | 改善' + String(up).padStart(3) + ' 变差' + String(down).padStart(3)
    + ' 不变' + String(same).padStart(6)
    + (gone.length ? ' 消失' + gone.length : '') + (added.length ? ' 新增' + added.length : ''));
  if (gone.length) console.log('       消失: ' + gone.slice(0, 5).join(', '));
  if (added.length) console.log('       新增: ' + added.slice(0, 5).join(', '));
  if (worse.length) console.log('       变差: ' + worse.slice(0, 5).join(', '));
});

console.log('');
console.log('=== 汇总 ===');
console.log('  改善 ' + totalUp + ' 行 / 变差 ' + totalDown + ' 行 / 不变 ' + totalSame + ' 行');
console.log('  结果行消失 ' + totalGone + ' / 新增 ' + totalAdded);
if (allWorse.length) {
  console.log('  变差明细:');
  allWorse.slice(0, 20).forEach(w => console.log('    ' + w));
}
