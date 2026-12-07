/**
 * 分析各模板中「BOM 组类别」与「需求行类别」的对应关系
 * 目的：确认改用「各组按自身类别需求封顶」后，是否会有 (父件,仓库) 变成 0 需求
 */
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

const DIR = 'E:/1新建文件夹/桌面/分仓-组装/';

function findCol(headers, names) {
  for (let i = 0; i < headers.length; i++) {
    const h = String(headers[i] || '').trim();
    for (const n of names) if (h === n || h.includes(n)) return i;
  }
  return -1;
}
function normCat(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return 'single';
  const l = s.toLowerCase();
  if (s.indexOf('供应商') >= 0 || l === 'supplier' || l === 'vendor' || l.indexOf('supply') >= 0) return 'supplier';
  return 'single';
}

const files = fs.readdirSync(DIR).filter(f => f.endsWith('.xlsx'));

files.forEach(f => {
  let wb;
  try { wb = XLSX.readFile(DIR + f); } catch (e) { console.log(f + ' → 读取失败'); return; }
  if (!wb.Sheets['BOM关系'] || !wb.Sheets['需求']) { console.log(f + ' → 缺少 sheet'); return; }
  const bom = XLSX.utils.sheet_to_json(wb.Sheets['BOM关系'], { header: 1, defval: '' });
  const dem = XLSX.utils.sheet_to_json(wb.Sheets['需求'], { header: 1, defval: '' });
  if (bom.length < 2 || dem.length < 2) { console.log(f + ' → 数据为空'); return; }

  const cPB = findCol(bom[0], ['父件', 'parent', '成品']);
  const cCB = findCol(bom[0], ['关系类别', 'category', '类别', '类型']);
  const cPD = findCol(dem[0], ['父件', 'parent', '成品']);
  const cWD = findCol(dem[0], ['仓库', 'wh', 'warehouse', '仓']);
  const cCD = findCol(dem[0], ['关系类别', 'category', '类别', '类型']);
  const cDD = findCol(dem[0], ['需求', 'demand', '数量']);

  // BOM: 父件 → 组类别集合
  const bomCats = new Map();
  for (let i = 1; i < bom.length; i++) {
    const p = String(bom[i][cPB] || '').trim();
    if (!p) continue;
    if (!bomCats.has(p)) bomCats.set(p, new Set());
    bomCats.get(p).add(normCat(bom[i][cCB]));
  }
  // 需求: (父件,仓库) → 类别 → 需求
  const demMap = new Map();
  for (let i = 1; i < dem.length; i++) {
    const p = String(dem[i][cPD] || '').trim();
    const wh = String(dem[i][cWD] || '').trim();
    const cat = normCat(dem[i][cCD]);
    const d = Number(dem[i][cDD] || 0);
    if (!p) continue;
    const k = p + '||' + wh;
    if (!demMap.has(k)) demMap.set(k, {});
    demMap.get(k)[cat] = (demMap.get(k)[cat] || 0) + d;
  }

  let total = 0, matched = 0, unmatched = 0, noDemand = 0;
  const badSamples = [];
  for (const [k, cats] of demMap) {
    const p = k.split('||')[0];
    const bCats = bomCats.get(p);
    if (!bCats) continue;   // 需求里的父件不在 BOM（引擎会 warn 并跳过）
    total++;
    let anyMatch = false;
    bCats.forEach(bc => { if (cats[bc] !== undefined && cats[bc] > 0) anyMatch = true; });
    if (anyMatch) matched++;
    else {
      unmatched++;
      if (badSamples.length < 3) {
        badSamples.push(p + '@' + k.split('||')[1] +
          ' BOM组=[' + [...bCats].join('+') + '] 需求类别=[' + Object.keys(cats).join('+') + ']');
      }
    }
  }
  // 反向：父件在 BOM 有组，但没有任何需求
  for (const p of bomCats.keys()) {
    let has = false;
    for (const k of demMap.keys()) if (k.startsWith(p + '||')) { has = true; break; }
    if (!has) noDemand++;
  }

  const flag = unmatched > 0 ? '⚠️' : '✓';
  console.log(flag + ' ' + f.padEnd(34) +
    ' (父件,仓库)=' + String(total).padStart(4) +
    ' 类别可匹配=' + String(matched).padStart(4) +
    ' 无匹配=' + String(unmatched).padStart(3) +
    ' BOM有组无需求父件=' + noDemand);
  badSamples.forEach(s => console.log('      无匹配: ' + s));
});
