// 测试：需求来源（大补货 / 额外）优先级
//  2026-12-14 用户新增需求：
//    · 需求表新增「需求来源」列，取值 大补货 / 额外（空白默认按「额外」）
//    · 大补货需求优先于额外需求（且优先于销量排序）
//    · 大补货不齐套释放回库存池的料，额外需求可以使用
//    · 大补货齐套占用的料，额外需求不可挪用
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
console.log('  P_HIGH 大补货 需求 60（销量 10，有独立料 C2）');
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
  console.log('    P_HIGH（大补货）需求=' + hi.demand + ' 组装=' + hi.assembled + ' 来源=' + hi.source);
  console.log('    P_LOW （额外）  需求=' + lo.demand + ' 组装=' + lo.assembled + ' 来源=' + lo.source);
  check('大补货实例标记 source=大补货', hi.source, '大补货');
  check('额外实例标记 source=额外', lo.source, '额外');
  check('大补货优先拿到共享料（销量低但先满足）', hi.assembled, 60);
  check('额外需求只能拿剩余 40（100-60）', lo.assembled, 40);
}

console.log('\n【用例2】大补货齐套占用的料，额外需求不可挪用：');
console.log('  SHARED 库存 100；P_R 大补货需 60；P_E 额外需 50（两者只有这一个料）');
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
console.log('  SHARED 库存 100；P_R 大补货需 40（用掉 40）；P_E 额外需 60');
{
  const r = mk(
    [['P_R', 1, 'SHARED', '', '', ''], ['P_E', 1, 'SHARED', '', '', '']],
    [['P_R', 'W', 40, 10, '', '大补货'],
     ['P_E', 'W', 60, 1, '', '额外']],
    [['SHARED', 'W', 100]]
  );
  const rr = r.results.find(x => x.parent === 'P_R');
  const re = r.results.find(x => x.parent === 'P_E');
  console.log('    P_R（大补货）组装=' + rr.assembled + '  P_E（额外）组装=' + re.assembled);
  check('大补货先满足', rr.assembled, 40);
  check('剩余 60 归额外需求', re.assembled, 60);
  check('总消耗 = 100（库存守恒）', rr.assembled + re.assembled, 100);
}

console.log('\n【用例3b】大补货不齐套 → 多占的共享料释放回池，额外需求可用：');
console.log('  P_R 有两个料：SHARED（共享，充足）+ ONLY_R（P_R 专属，不足）');
console.log('  → P_R 因 ONLY_R 不足只能组 30 套，多占的 SHARED 释放回池 → P_E 额外可用');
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
  console.log('    → SHARED 消耗: P_R=' + ((r.consumptionDetail || []).filter(c => c.parent === 'P_R' && c.child === 'SHARED').reduce((s, c) => s + c.used, 0))
    + '  P_E=' + ((r.consumptionDetail || []).filter(c => c.parent === 'P_E' && c.child === 'SHARED').reduce((s, c) => s + c.used, 0)));
}

console.log('\n【用例4】同一父件同仓有大补货+额外两行需求 → 拆成两个实例：');
{
  const r = mk(
    [['PX', 1, 'C1', '', '', '']],
    [['PX', 'W', 30, 5, '', '大补货'],
     ['PX', 'W', 20, 5, '', '额外']],
    [['C1', 'W', 100]]
  );
  const rows = r.results.filter(x => x.parent === 'PX');
  console.log('    结果行数=' + rows.length);
  rows.forEach(x => console.log('      来源=' + x.source + ' 需求=' + x.demand + ' 组装=' + x.assembled));
  check('拆成两个结果行', rows.length, 2);
  const rq = rows.find(x => x.source === '大补货');
  const re = rows.find(x => x.source === '额外');
  check('大补货实例需求=30', rq.demand, 30);
  check('额外实例需求=20', re.demand, 20);
  check('大补货先满足 30', rq.assembled, 30);
  check('额外再满足剩余 20', re.assembled, 20);
}

console.log('\n【用例5】空白需求来源 → 默认按「额外」处理：');
{
  const r = mk(
    [['PY', 1, 'C1', '', '', '']],
    [['PY', 'W', 25, 3, '', '']],
    [['C1', 'W', 100]]
  );
  const row = r.results.find(x => x.parent === 'PY');
  console.log('    来源=' + row.source + ' 需求=' + row.demand + ' 组装=' + row.assembled);
  check('空白来源标为「额外」', row.source, '额外');
  check('需求与组装不变', row.demand, 25);
}

console.log('\n【用例6】大补货需求跨父件优先（不是仅同父件内）：');
console.log('  三个父件抢同一共享料，销量依次 5 / 3 / 1，但只有 P_A 标了大补货');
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

console.log('\n【用例7】无「需求来源」列的旧模板 → 行为不变（全部按额外，单阶段等价）');
{
  const r = compute(
    [H_BOM, ['PZ', 1, 'C1', '', '', ''], ['PZ', 1, 'C2', '', '', '']],
    [['父件', '仓库', '需求', '销量', '关系类别'], ['PZ', 'W', 10, 2, '']],
    [['子件', '仓库', '库存'], ['C1', 'W', 50], ['C2', 'W', 50]],
    { capByDemand: true }
  );
  const row = r.results.find(x => x.parent === 'PZ');
  console.log('    来源=' + row.source + ' 需求=' + row.demand + ' 组装=' + row.assembled);
  check('旧模板标为「额外」', row.source, '额外');
  check('组装正常', row.assembled, 10);
}

console.log('\n【用例8】类别不匹配走兜底时，保留「大补货」标注：');
console.log('  BOM 只有供应商子件组，需求行标「单一子件」+「大补货」→ 兜底后来源仍应为大补货');
{
  const r = mk(
    [['PW', 1, 'C1', '', '', '供应商子件']],
    [['PW', 'W', 40, 5, '单一子件', '大补货'],
     ['PW', 'W', 20, 5, '单一子件', '额外']],
    [['C1', 'W', 100]]
  );
  const rows = r.results.filter(x => x.parent === 'PW');
  console.log('    结果行数=' + rows.length);
  rows.forEach(x => console.log('      来源=' + x.source + ' 需求=' + x.demand + ' 组装=' + x.assembled + ' 类别=' + x.category));
  const rq = rows.find(x => x.source === '大补货');
  const re = rows.find(x => x.source === '额外');
  check('兜底后大补货实例存在（40 套）', rq ? rq.demand : -1, 40);
  check('兜底后额外实例存在（20 套）', re ? re.demand : -1, 20);
  check('大补货先满足 40', rq ? rq.assembled : -1, 40);
  check('额外再满足 20', re ? re.assembled : -1, 20);
}

console.log('\n需求来源测试:', ok ? '✅ 全部通过' : '❌ 存在失败');
process.exit(ok ? 0 : 1);
