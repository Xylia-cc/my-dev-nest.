/**
 * 分析真实模板中「供应商组 / 单一组」与需求行数的关系
 * 目的：确定「两组的(父件,仓库)均按各自对应需求封顶」在真实数据里的确切含义
 */
const XLSX = require('xlsx');

const FILE = process.argv[2] || 'D:/workbuddy/分仓组装计算/.workbuddy/tmp/tpl.xlsx';
const wb = XLSX.readFile(FILE);
const aoa = (n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' });

const bom = aoa('BOM关系');
const dem = aoa('需求');

// BOM 表头探测
console.log('=== 表头 ===');
console.log('BOM  :', JSON.stringify(bom[0]));
console.log('需求 :', JSON.stringify(dem[0]));
console.log('');

// 归一
function findCol(headers, names) {
  for (let i = 0; i < headers.length; i++) {
    const h = String(headers[i] || '').trim();
    for (const n of names) if (h === n || h.includes(n)) return i;
  }
  return -1;
}
const bh = bom[0], dh = dem[0];
const cParentB = findCol(bh, ['父件', 'parent', '成品']);
const cCatB = findCol(bh, ['关系类别', 'category', '类别', '类型']);
const cParentD = findCol(dh, ['父件', 'parent', '成品']);
const cWhD = findCol(dh, ['仓库', 'wh', 'warehouse', '仓']);
const cCatD = findCol(dh, ['关系类别', 'category', '类别', '类型']);
const cDemD = findCol(dh, ['需求', 'demand', '数量']);

console.log('列位: BOM父件=' + cParentB + ' BOM类别=' + cCatB +
  ' | 需求父件=' + cParentD + ' 需求仓库=' + cWhD + ' 需求类别=' + cCatD + ' 需求量=' + cDemD);

// BOM 侧：每个父件有哪几类
const parentCats = new Map();
for (let i = 1; i < bom.length; i++) {
  const r = bom[i];
  const p = String(r[cParentB] || '').trim();
  if (!p) continue;
  const cat = String(r[cCatB] || '').trim() || '(未声明)';
  if (!parentCats.has(p)) parentCats.set(p, new Set());
  parentCats.get(p).add(cat);
}

// 需求侧：每个 (父件,仓库) 有几行 + 各类别
const demandRows = new Map();
for (let i = 1; i < dem.length; i++) {
  const r = dem[i];
  const p = String(r[cParentD] || '').trim();
  const wh = String(r[cWhD] || '').trim();
  const cat = String(r[cCatD] || '').trim() || '(未声明)';
  if (!p) continue;
  const k = p + '||' + wh;
  if (!demandRows.has(k)) demandRows.set(k, []);
  demandRows.get(k).push({ cat: cat, dem: Number(r[cDemD] || 0) });
}

console.log('\n=== 统计：父件有多个 BOM 组时，需求表行数分布 ===');
const stat = {};
const samples = {};
for (const [p, cats] of parentCats) {
  if (cats.size < 2) continue;
  // 找该父件所有 (父件,仓库) 组合
  for (const [k, rows] of demandRows) {
    if (!k.startsWith(p + '||')) continue;
    const key = cats.size + '组BOM × ' + rows.length + '行需求';
    stat[key] = (stat[key] || 0) + 1;
    if (!samples[key]) samples[key] = [];
    if (samples[key].length < 3) {
      samples[key].push({
        p: p, wh: k.split('||')[1],
        bomCats: [...cats].join('+'),
        demCats: rows.map(r => r.cat + ':' + r.dem).join(', ')
      });
    }
  }
}
Object.keys(stat).sort().forEach(k => {
  console.log('  ' + k.padEnd(28) + ' → ' + stat[k] + ' 例');
  (samples[k] || []).forEach(s => {
    console.log('      父件=' + s.p + ' 仓=' + s.wh +
      ' | BOM组=[' + s.bomCats + '] | 需求行=[' + s.demCats + ']');
  });
});

console.log('\n=== 关键：单一需求行 + 多 BOM 组 的案例（BOM有供应商组但需求只有1行）===');
let cnt = 0;
for (const [p, cats] of parentCats) {
  if (cats.size < 2) continue;
  for (const [k, rows] of demandRows) {
    if (!k.startsWith(p + '||')) continue;
    if (rows.length !== 1) continue;
    cnt++;
    if (cnt <= 8) {
      console.log('  父件=' + p + ' 仓=' + k.split('||')[1] +
        ' | BOM组=[' + [...cats].join('+') + ']' +
        ' | 需求行=[' + rows.map(r => r.cat + ':' + r.dem).join(', ') + ']');
    }
  }
}
console.log('  合计: ' + cnt + ' 例');

console.log('\n=== 需求行带类别标注的情况 ===');
let withCat = 0, withoutCat = 0;
const catSamples = {};
for (const [, rows] of demandRows) {
  for (const r of rows) {
    if (r.cat === '(未声明)') withoutCat++; else withCat++;
    if (!catSamples[r.cat]) catSamples[r.cat] = 0;
    catSamples[r.cat]++;
  }
}
console.log('  带类别标注: ' + withCat + ' 行；未声明: ' + withoutCat + ' 行');
console.log('  类别分布: ' + JSON.stringify(catSamples));
