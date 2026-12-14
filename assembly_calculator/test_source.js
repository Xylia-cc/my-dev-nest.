// 测试：需求来源（大补货 / 额外）优先级 + 输出合并
//  2026-12-14 用户新增需求：
//    · 需求表新增「需求来源」列，取值 大补货 / 额外（空白默认按「额外」）
//    · 大补货需求优先于额外需求（且优先于销量排序）
//    · 大补货不齐套释放回库存池的料，额外需求可以使用
//    · 大补货齐套占用的料，额外需求不可挪用
//  输出口径（2026-12-14 用户裁决）：
//    · 组装结果：同(仓库,父件,关系类别) 累加为一行，不区分来源
//    · 父件消耗明细：同(仓库,父件,slot,子件,关系) 合并
//  → 优先级语义通过「组装量」验证（来源列已从输出移除）
const { compute } = require('./engine.js');

let ok = true;
function check(name, actual, expected) {
  const pass = actual === expected;
  if (!pass) ok = false;
  console.log((pass ? '  ✓ ' : '  ✗ ') + name + '  实际=' + actual + '  期望=' + expected);
}

const H_BOM = ['父件', '配比', '子件', '替换组', '备注', '关系类别'];
const H_DEM = ['父件', '仓库', '需求', '销量', '关系类别', '需求来源'];

function mk(bomRows, demRows, invRows) {
  return compute(
    [H_BOM].concat(bomRows),
    [H_DEM].concat(demRows),
    [['子件', '仓库', '库存']].concat(invRows),
    { capByDemand: true }
  );
}

console.log('\n【用例1】大补货优先于销量：');
console.log('  共享料 SHARED 库存 100');
console.log('  P_HIGH 大补货 需求 60（销量 10）');
console.log('  P_LOW  额外   需求 100（销量 1，独立料 C3 充足 → 只受 SHARED 限制）');
{
  const r = mk(
    [['P_HIGH', 1, 'SHARED', '', '', ''], ['P_HIGH', 1, 'C2', '', '', ''],
     ['P_LOW', 1, 'SHARED', '', '', ''], ['P_LOW', 1, 'C3', '', '', '']],
    [['P_HIGH', 'W', 60, 10, '', '大补货'],
     ['P_LOW', 'W', 100, 1, '', '额外']],
    [['SHARED', 'W', 100], ['C2', 'W', 100], ['C3', 'W', 100]]
  );
  const hi = r.results.find(x => x.parent === 'P_HIGH');
  const lo = r.results.find(x => x.parent === 'P_LOW');
  console.log('    P_HIGH（大补货）需求=' + hi.demand + ' 组装=' + hi.assembled);
  console.log('    P_LOW （额外）  需求=' + lo.demand + ' 组装=' + lo.assembled);
  check('大补货优先拿到共享料（销量低但先满足）', hi.assembled, 60);
  check('额外需求只能拿剩余 40（100-60）', lo.assembled, 40);
}

console.log('\n【用例2】大补货齐套占用的料，额外需求不可挪用：');
{
  const r = mk(
    [['P_R', 1, 'SHARED', '', '', ''], ['P_E', 1, 'SHARED', '', '', '']],
    [['P_R', 'W', 60, 10, '', '大补货'],
     ['P_E', 'W', 50, 1, '', '额外']],
    [['SHARED', 'W', 100]]
  );
  const rr = r.results.find(x => x.parent === 'P_R');
  const re = r.results.find(x => x.parent === 'P_E');
  console.log('    P_R（大补货）需求=' + rr.demand + ' 组装=' + rr.assembled);
  console.log('    P_E（额外）  需求=' + re.demand + ' 组装=' + re.assembled);
  check('大补货先满足', rr.assembled, 60);
  check('额外需求拿到剩余 40（齐套占用 60 不可挪用）', re.assembled, 40);
  check('总消耗 = 100（库存守恒）', rr.assembled + re.assembled, 100);
}

console.log('\n【用例3】大补货齐套后剩余库存归额外需求：');
{
  const r = mk(
    [['P_R', 1, 'SHARED', '', '', ''], ['P_E', 1, 'SHARED', '', '', '']],
    [['P_R', 'W', 40, 10, '', '大补货'],
     ['P_E', 'W', 60, 1, '', '额外']],
    [['SHARED', 'W', 100]]
  );
  const rr = r.results.find(x => x.parent === 'P_R');
  const re = r.results.find(x => x.parent === 'P_E');
  check('大补货先满足', rr.assembled, 40);
  check('剩余 60 归额外需求', re.assembled, 60);
  check('总消耗 = 100（库存守恒）', rr.assembled + re.assembled, 100);
}

console.log('\n【用例3b】大补货不齐套 → 多占的共享料释放回池，额外需求可用：');
{
  const r = mk(
    [['P_R', 1, 'SHARED', '', '', ''], ['P_R', 1, 'ONLY_R', '', '', ''],
     ['P_E', 1, 'SHARED', '', '', '']],
    [['P_R', 'W', 100, 10, '', '大补货'],
     ['P_E', 'W', 50, 1, '', '额外']],
    [['SHARED', 'W', 200], ['ONLY_R', 'W', 30]]
  );
  const rr = r.results.find(x => x.parent === 'P_R');
  const re = r.results.find(x => x.parent === 'P_E');
  console.log('    P_R（大补货）需求=' + rr.demand + ' 组装=' + rr.assembled + ' | ' + rr.bottleneck);
  console.log('    P_E（额外）  需求=' + re.demand + ' 组装=' + re.assembled);
  check('大补货受 ONLY_R 限制只能组 30', rr.assembled, 30);
  check('多占的 SHARED 释放回池 → 额外需求可用', re.assembled, 50);
  const shRep = (r.consumptionDetail || []).filter(c => c.parent === 'P_R' && c.child === 'SHARED').reduce((s, c) => s + c.used, 0);
  check('P_R 实际只消耗 SHARED 30 个', shRep, 30);
}

console.log('\n【用例4】同一父件同仓有大补货+额外两行需求 → 结果累加为一行：');
{
  const r = mk(
    [['PX', 1, 'C1', '', '', '']],
    [['PX', 'W', 30, 5, '', '大补货'],
     ['PX', 'W', 20, 5, '', '额外']],
    [['C1', 'W', 100]]
  );
  const rows = r.results.filter(x => x.parent === 'PX');
  console.log('    结果行数=' + rows.length);
  rows.forEach(x => console.log('      需求=' + x.demand + ' 组装=' + x.assembled));
  check('合并为一行（不区分来源）', rows.length, 1);
  const row = rows[0];
  check('需求累加 = 30+20 = 50', row.demand, 50);
  check('组装累加 = 50（库存充足两段都满足）', row.assembled, 50);
}

console.log('\n【用例4b】合并场景下大补货优先仍然生效：');
console.log('  同一父件 大补货40 + 额外100，SHARED 库存 60 → 只能组 60，全部给大补货段');
{
  const r = mk(
    [['PY', 1, 'C1', '', '', '']],
    [['PY', 'W', 40, 5, '', '大补货'],
     ['PY', 'W', 100, 5, '', '额外']],
    [['C1', 'W', 60]]
  );
  const row = r.results.find(x => x.parent === 'PY');
  console.log('    需求=' + row.demand + ' 组装=' + row.assembled);
  check('需求累加 = 140', row.demand, 140);
  check('库存 60 全部给大补货段（组装 60）', row.assembled, 60);
  const cd = (r.consumptionDetail || []).filter(c => c.parent === 'PY' && c.child === 'C1');
  check('明细合并为一行', cd.length, 1);
  check('明细消耗 = 60', cd.reduce((s, c) => s + c.used, 0), 60);
}

console.log('\n【用例5】空白需求来源 → 默认按「额外」处理：');
{
  const r = mk(
    [['PZ0', 1, 'C1', '', '', '']],
    [['PZ0', 'W', 25, 3, '', '']],
    [['C1', 'W', 100]]
  );
  const row = r.results.find(x => x.parent === 'PZ0');
  console.log('    需求=' + row.demand + ' 组装=' + row.assembled);
  check('需求与组装不变', row.demand, 25);
  check('组装正常', row.assembled, 25);
}

console.log('\n【用例6】大补货需求跨父件优先（不是仅同父件内）：');
{
  const r = mk(
    [['P_A', 1, 'SHARED', '', '', ''], ['P_B', 1, 'SHARED', '', '', ''], ['P_C', 1, 'SHARED', '', '', '']],
    [['P_A', 'W', 40, 1, '', '大补货'],
     ['P_B', 'W', 40, 9, '', '额外'],
     ['P_C', 'W', 40, 5, '', '额外']],
    [['SHARED', 'W', 40]]
  );
  const a = r.results.find(x => x.parent === 'P_A');
  const b = r.results.find(x => x.parent === 'P_B');
  const c = r.results.find(x => x.parent === 'P_C');
  console.log('    P_A(大补货,销量1)=' + a.assembled + '  P_B(额外,销量9)=' + b.assembled + '  P_C(额外,销量5)=' + c.assembled);
  check('大补货优先于高销量额外需求', a.assembled, 40);
  check('额外需求 P_B 拿不到', b.assembled, 0);
  check('额外需求 P_C 拿不到', c.assembled, 0);
}

console.log('\n【用例7】无「需求来源」列的旧模板 → 行为不变：');
{
  const r = compute(
    [H_BOM, ['PZZ', 1, 'C1', '', '', ''], ['PZZ', 1, 'C2', '', '', '']],
    [['父件', '仓库', '需求', '销量', '关系类别'], ['PZZ', 'W', 10, 2, '']],
    [['子件', '仓库', '库存'], ['C1', 'W', 50], ['C2', 'W', 50]],
    { capByDemand: true }
  );
  const row = r.results.find(x => x.parent === 'PZZ');
  console.log('    需求=' + row.demand + ' 组装=' + row.assembled);
  check('组装正常', row.assembled, 10);
}

console.log('\n【用例8】类别不匹配吸入现有 BOM 组，且大补货/额外累加为一行：');
console.log('  BOM 只有供应商子件组，需求行标「单一子件」→ 吸收后合并输出');
{
  const r = mk(
    [['PW', 1, 'C1', '', '', '供应商子件']],
    [['PW', 'W', 40, 5, '单一子件', '大补货'],
     ['PW', 'W', 20, 5, '单一子件', '额外']],
    [['C1', 'W', 100]]
  );
  const rows = r.results.filter(x => x.parent === 'PW');
  console.log('    结果行数=' + rows.length);
  rows.forEach(x => console.log('      需求=' + x.demand + ' 组装=' + x.assembled + ' 类别=' + x.category));
  check('合并为一行', rows.length, 1);
  check('需求累加 = 60', rows[0].demand, 60);
  check('组装累加 = 60', rows[0].assembled, 60);
  check('类别 = 吸收目标组（供应商子件）', rows[0].category, '供应商子件');
}

console.log('\n需求来源测试:', ok ? '✅ 全部通过' : '❌ 存在失败');
process.exit(ok ? 0 : 1);
