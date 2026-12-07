/**
 * 进一步验证：供应商组「先处理」的边界
 *
 * 关键区分：
 *   A. 「消耗顺序」= 供应商组先扣自己的料 —— 这是设计意图（隔离），记忆明确记载
 *   B. 「优先分配」 = 供应商组在抢共享料时无条件压过销量更高的单一组 —— 这是更强的效果
 *
 * 用例 A：两组用【不同的料】 → 供应商优先不应有影响
 * 用例 B：供应商组与单一组抢【同一共享料】，且供应商组销量更低 → 验证是否压制销量规则
 * 用例 C：两个【不同父件】，一个是供应商组、一个是单一组，抢同一共享料
 *         → 这才是「跨父件」的优先级，最贴近真实场景
 * 用例 D：供应商组内部两个父件 → 供应商组内部是否仍按销量排？
 */
const { compute } = require('../assembly_calculator/engine.js');

function run(title, bomRows, demRows, invRows, sharedChild) {
  const res = compute(
    [['父件', '配比', '子件', '替换组', '备注', '关系类别'], ...bomRows],
    [['父件', '仓库', '需求', '销量', '关系类别'], ...demRows],
    [['子件', '仓库', '库存'], ...invRows],
    { capByDemand: true }
  );
  console.log('\n=== ' + title + ' ===');
  res.results.forEach(r => {
    console.log('  ' + r.parent.padEnd(10) + ' [' + (r.isSupplier ? '供应商组' : '单一组  ') + ']' +
      ' 销量=' + String(r.sales).padEnd(5) + ' 需求=' + String(r.demand).padEnd(5) +
      ' 组装=' + r.assembled);
  });
  const uses = res.consumptionDetail.filter(d => d.child === sharedChild)
    .map(d => d.parent + '=' + d.used);
  console.log('  共享料 ' + sharedChild + ': ' + (uses.join(', ') || '(未被消耗)'));
  const total = res.consumptionDetail.filter(d => d.child === sharedChild)
    .reduce((s, d) => s + d.used, 0);
  console.log('  合计消耗=' + total + ' / 库存=' + invRows.find(r => r[0] === sharedChild)[2]);
  return res;
}

// ── 用例 A：两组用不同料 → 应完全无影响 ──
run('用例A：两组用不同料（供应商优先不应有影响）',
  [
    ['P_SUP', 1, 'SUP_ONLY', '', '', '供应商子件'],
    ['P_SIN', 1, 'SIN_ONLY', '', '', '单一子件']
  ],
  [
    ['P_SUP', 'W1', 50, 1, '供应商子件'],
    ['P_SIN', 'W1', 50, 10, '单一子件']
  ],
  [['SUP_ONLY', 'W1', 500], ['SIN_ONLY', 'W1', 500]],
  'SUP_ONLY');

// ── 用例 B：同父件，供应商组销量低、单一组销量高，抢同一共享料 ──
run('用例B：同父件两组抢同一共享料（供应商组销量更低）',
  [
    ['P1', 1, 'SHARED', '', '', '供应商子件'],
    ['P1', 1, 'SHARED', '', '', '单一子件']
  ],
  [
    ['P1', 'W1', 100, 1, '供应商子件'],
    ['P1', 'W1', 100, 10, '单一子件']
  ],
  [['SHARED', 'W1', 100]],
  'SHARED');

// ── 用例 C：跨父件，供应商组(销量低) vs 单一组(销量高)，抢同一共享料 ──
//    这是最贴近真实业务的场景
run('用例C：跨父件抢料 —— 供应商组销量1 vs 单一组销量10',
  [
    ['P_SUP', 1, 'SHARED', '', '', '供应商子件'],
    ['P_SIN', 1, 'SHARED', '', '', '单一子件']
  ],
  [
    ['P_SUP', 'W1', 100, 1, '供应商子件'],
    ['P_SIN', 'W1', 100, 10, '单一子件']
  ],
  [['SHARED', 'W1', 100]],
  'SHARED');

// ── 用例 D：供应商组内部两个父件 → 组内是否仍按销量排？ ──
run('用例D：供应商组内部两父件抢料（组内是否按销量）',
  [
    ['P_SUP_A', 1, 'SHARED', '', '', '供应商子件'],
    ['P_SUP_B', 1, 'SHARED', '', '', '供应商子件']
  ],
  [
    ['P_SUP_A', 'W1', 100, 1, '供应商子件'],
    ['P_SUP_B', 'W1', 100, 10, '供应商子件']
  ],
  [['SHARED', 'W1', 100]],
  'SHARED');

// ── 用例 E：单一组内部两父件（对照） ──
run('用例E：单一组内部两父件抢料（对照组）',
  [
    ['P_SIN_A', 1, 'SHARED', '', '', '单一子件'],
    ['P_SIN_B', 1, 'SHARED', '', '', '单一子件']
  ],
  [
    ['P_SIN_A', 'W1', 100, 1, '单一子件'],
    ['P_SIN_B', 'W1', 100, 10, '单一子件']
  ],
  [['SHARED', 'W1', 100]],
  'SHARED');
