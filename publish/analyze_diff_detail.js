/**
 * 深入分析：新旧版在同一仓库的逐父件对比
 * 目的：确认「总量变化」是规则①的正常再分配，还是逻辑缺陷
 */
const XLSX = require('xlsx');
const path = require('path');

function load(p) {
  const rp = path.resolve(p);
  delete require.cache[require.resolve(rp)];
  return require(rp);
}
function run(enginePath, file) {
  const eng = load(enginePath);
  const wb = XLSX.readFile(file);
  const g = (n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' });
  return eng.compute(g('BOM关系'), g('需求'), g('库存'), { capByDemand: true });
}

const F = process.argv[2];
const WH = process.argv[3] || 'a-ca-jm';
const a = run('.workbuddy/tmp/engine_old.js', F);
const b = run('assembly_calculator/engine.js', F);

const key = r => r.parent + '|' + (r.isSupplier ? '供' : '单');
const ma = new Map(a.results.filter(r => r.warehouse === WH).map(r => [key(r), r]));
const mb = new Map(b.results.filter(r => r.warehouse === WH).map(r => [key(r), r]));

console.log('=== ' + WH + ' 逐父件对比（只看有变化的）===');
const rows = [];
const allKeys = new Set([...ma.keys(), ...mb.keys()]);
allKeys.forEach(k => {
  const ra = ma.get(k), rb = mb.get(k);
  const av = ra ? ra.assembled : 0, bv = rb ? rb.assembled : 0;
  if (av !== bv) {
    rows.push({
      k: k, av: av, bv: bv, d: bv - av,
      sales: rb ? rb.sales : (ra ? ra.sales : '?'),
      dem: rb ? rb.demand : (ra ? ra.demand : '?'),
      lim: rb ? rb.bottleneck.substring(0, 45) : (ra ? ra.bottleneck.substring(0, 45) : '')
    });
  }
});
rows.sort((x, y) => x.d - y.d);
rows.forEach(r => {
  console.log('  ' + r.k.padEnd(16) + ' 销量=' + String(r.sales).padEnd(6) +
    ' 需求=' + String(r.dem).padEnd(6) +
    String(r.av).padStart(5) + ' → ' + String(r.bv).padStart(5) +
    ' (' + (r.d >= 0 ? '+' : '') + r.d + ')');
});
console.log('  变化行数=' + rows.length +
  '  减少合计=' + rows.filter(r => r.d < 0).reduce((s, r) => s + r.d, 0) +
  '  增加合计=' + rows.filter(r => r.d > 0).reduce((s, r) => s + r.d, 0));

// 校验：所有减少的行，其共享子件是否都被更高销量的父件拿走了
console.log('\n=== 减少行的共享子件去向核查 ===');
rows.filter(r => r.d < 0).slice(0, 5).forEach(r => {
  const p = r.k.split('|')[0];
  const detA = (a.consumptionDetail || []).filter(c => c.warehouse === WH && c.parent === p);
  const detB = (b.consumptionDetail || []).filter(c => c.warehouse === WH && c.parent === p);
  const childSet = new Set(detA.map(c => c.child));
  console.log('  ' + r.k + ' (销量' + r.sales + '):');
  // 找出它在旧版消耗、但新版被别人消耗的共享子件
  const shared = childSet.size ? [...childSet] : [];
  shared.slice(0, 3).forEach(c => {
    const usersA = (a.consumptionDetail || []).filter(x => x.warehouse === WH && x.child === c)
      .map(x => x.parent + '+' + x.used);
    const usersB = (b.consumptionDetail || []).filter(x => x.warehouse === WH && x.child === c)
      .map(x => x.parent + '+' + x.used);
    if (JSON.stringify(usersA) !== JSON.stringify(usersB)) {
      console.log('    子件' + c + ': 旧[' + usersA.join(',') + '] → 新[' + usersB.join(',') + ']');
    }
  });
});
