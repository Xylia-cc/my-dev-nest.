/**
 * 修复前 vs 修复后 逐行对比
 * 用法：node publish/compare_before_after.js <旧引擎路径> <新引擎路径> [模板目录]
 *
 * ★ 引擎改动后必做：只看总量会掩盖「某一行变差」
 */
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

const OLD = path.resolve(process.argv[2] || '.workbuddy/tmp/engine_old.js');
const NEW = path.resolve(process.argv[3] || 'assembly_calculator/engine.js');
const DIR = process.argv[4] || 'E:/1新建文件夹/桌面/分仓-组装/';

function loadEngine(p) {
  const rp = path.resolve(p);
  delete require.cache[require.resolve(rp)];
  return require(rp);
}

function run(enginePath, file) {
  const eng = loadEngine(enginePath);
  const wb = XLSX.readFile(file);
  const g = (n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' });
  return eng.compute(g('BOM关系'), g('需求'), g('库存'), { capByDemand: true });
}

// 完整性检查
function integrity(res, invRows) {
  const cd = res.consumptionDetail || [];
  let neg = 0, dirty = 0, mixed = 0, over = 0, mismatch = 0;
  const im = new Map();
  invRows.slice(1).forEach(r => {
    const k = String(r[1] || '').toLowerCase() + '||' + String(r[0] || '');
    im.set(k, (im.get(k) || 0) + Number(r[2] || 0));
  });
  const um = new Map();
  cd.forEach(c => {
    if ((c.setsCovered || 0) === 0 && (c.used || 0) > 0) dirty++;
    const k = c.warehouse.toLowerCase() + '||' + c.child;
    um.set(k, (um.get(k) || 0) + (c.used || 0));
  });
  um.forEach((u, k) => { if (u > (im.get(k) || 0) + 0.001) over++; });
  (res.consumption || []).forEach(c => {
    if (c.remaining < 0) neg++;
    // 对账：剩余 + 消耗 == 原始库存
    const orig = im.get(String(c.warehouse).toLowerCase() + '||' + c.child);
    if (orig !== undefined && Math.abs(c.remaining + (c.used || 0) - orig) > 0.001) mismatch++;
  });
  const kk = {};
  cd.forEach(c => {
    const t = c.warehouse + '|' + c.parent + '|' + c.slotKey + '|' + c.relation;
    kk[t] = (kk[t] || 0) + (c.isPrimary ? 2 : 1);
  });
  Object.keys(kk).forEach(t => { if (kk[t] === 3) mixed++; });
  return { neg, dirty, mixed, over, mismatch };
}

const files = fs.readdirSync(DIR).filter(f => f.endsWith('.xlsx')).sort();
let totalUp = 0, totalDown = 0, totalSame = 0;
const allWorse = [];
const allBetter = [];

files.forEach(f => {
  const file = DIR + f;
  let a, b, invRows;
  try {
    a = run(OLD, file);
    b = run(NEW, file);
    const wb = XLSX.readFile(file);
    invRows = XLSX.utils.sheet_to_json(wb.Sheets['库存'], { header: 1 });
  } catch (e) {
    console.log('[' + f + '] 跳过: ' + e.message);
    return;
  }

  const key = r => r.warehouse + '|' + r.parent + '|' + (r.category || '');
  const ma = new Map(a.results.map(r => [key(r), r.assembled]));
  let up = 0, down = 0, same = 0;
  const worse = [], better = [];
  b.results.forEach(r => {
    const o = ma.get(key(r));
    if (o === undefined) { up++; return; }   // 新增行
    if (r.assembled > o) { up++; better.push(key(r) + ': ' + o + '→' + r.assembled); }
    else if (r.assembled < o) { down++; worse.push(key(r) + ': ' + o + '→' + r.assembled); }
    else same++;
  });
  // 旧版有、新版没有的行（消失）
  const mb = new Set(b.results.map(r => key(r)));
  let removed = 0;
  ma.forEach((v, k) => { if (!mb.has(k)) removed++; });

  const ia = integrity(a, invRows);
  const ib = integrity(b, invRows);
  const badA = ia.neg + ia.dirty + ia.mixed + ia.over + ia.mismatch;
  const badB = ib.neg + ib.dirty + ib.mixed + ib.over + ib.mismatch;

  totalUp += up; totalDown += down; totalSame += same;
  allWorse.push(...worse.map(w => f + ' | ' + w));
  allBetter.push(...better.map(w => f + ' | ' + w));

  const flag = down > 0 ? '⚠️' : (up > 0 ? '↑' : '=');
  console.log(flag + ' ' + f.padEnd(32) +
    ' 总组装 ' + String(a.totals.assembled).padStart(6) + ' → ' + String(b.totals.assembled).padStart(6) +
    ' | 改善' + String(up).padStart(3) + ' 变差' + String(down).padStart(3) +
    ' 不变' + String(same).padStart(5) + ' 消失' + String(removed).padStart(3) +
    ' | 完整性 ' + (badA === 0 ? 'OK' : badA) + '→' + (badB === 0 ? 'OK✓' : '✗' + badB));
});

console.log('\n============================================');
console.log(' 合计: 改善 ' + totalUp + ' 行 / 变差 ' + totalDown + ' 行 / 不变 ' + totalSame + ' 行');
console.log('============================================');
if (allWorse.length) {
  console.log('\n⚠️ 变差明细（前 20 条）:');
  allWorse.slice(0, 20).forEach(w => console.log('   ' + w));
}
if (allBetter.length) {
  console.log('\n↑ 改善明细（前 20 条）:');
  allBetter.slice(0, 20).forEach(b => console.log('   ' + b));
}
