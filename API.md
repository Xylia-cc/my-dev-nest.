# API — 引擎接口说明

本系统**没有 HTTP API / REST 接口 / MCP 服务**。
所有能力都通过下面三个 JavaScript 函数暴露 —— 既是浏览器 `<script>` 全局，也是 Node `require()` 模块。

---

## 一、加载方式

### 浏览器

```html
<script src="engine.js"></script>
<script>
  const res = AssemblyEngine.compute(bomRows, demandRows, invRows, { capByDemand: true });
</script>
```

引擎是 UMD 包装，同时挂载到 `window.AssemblyEngine`（浏览器）和 `module.exports`（Node）。

### Node

```js
const { compute, normalize, parseRemarkRatio } = require('./assembly_calculator/engine.js');
```

**依赖**：零。引擎不引用任何第三方库。

---

## 二、`compute(bom, demand, inv, opts)` —— 核心计算

### 签名

```js
function compute(rawBom, rawDemand, rawInv, opts) → Result
```

### 参数

| 参数 | 类型 | 说明 |
|---|---|---|
| `rawBom` | `any[][]` | BOM关系表的二维数组。**第 0 行是表头**，第 1 行起是数据 |
| `rawDemand` | `any[][]` | 需求表二维数组（同样含表头） |
| `rawInv` | `any[][]` | 库存表二维数组（同样含表头） |
| `opts` | `Object` | 可选配置，见下 |

### `opts`

| 字段 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `capByDemand` | `boolean` | `true` | 是否按需求封顶。`false` = 解除封顶上限（PC 场景需要放开） |

### 返回值

```js
{
  results: ResultRow[],
  consumption: ConsumptionRow[],
  consumptionDetail: DetailRow[],
  warnings: string[],
  totals: { demand: number, assembled: number }
}
```

---

### `results[]` —— 组装结果

一行 = 一个 `(仓库, 父件, 关系类别)`。

| 字段 | 类型 | 说明 |
|---|---|---|
| `warehouse` | `string` | 仓库 |
| `parent` | `string` | 父件编码 |
| `category` | `string` | 关系类别（`供应商子件` / `单一子件`） |
| `sales` | `number` | 日均销量 |
| `demand` | `number` | 需求（封顶上限） |
| `assembled` | `number` | 实际组装套数 |
| `shortfall` | `number` | 缺口 = `max(0, demand - assembled)` |
| `bottleneck` | `string` | 瓶颈说明文本 |
| `slots` | `Slot[]` | 各 slot 的容量明细 |

```js
Slot = {
  slotKey: string,      // 'C:1735572' 普通 | 'G:1822303' 替换组
  cap: number,          // 该 slot 能支撑的套数
  ratio: number,
  children: [{
    child: string,      // 子件编码
    ratio: number,      // 实际配比
    inv: number,        // 该批次开始时的库存快照
    ...
  }]
}
```

### `consumptionDetail[]` —— 父件消耗明细

| 字段 | 类型 | 说明 |
|---|---|---|
| `warehouse` | `string` | |
| `parent` | `string` | |
| `sets` | `number` | 该父件总组装套数 |
| `slotKey` | `string` | |
| `child` | `string` | 子件编码 |
| `used` | `number` | **实际消耗 = `setsCovered × ratio`** |
| `ratio` | `number` | 实际配比 |
| `conv` | `number` | 转化系数 |
| `isPrimary` | `boolean` | `true`=主件，`false`=替代件 |
| `repl` | `number\|null` | 备注「换配比:N」的 N；`null`=主件 |
| `setsCovered` | `number` | 该子件覆盖的套数 |
| `relation` | `number` | 关系标签 1 / 2 / 3 |
| `category` | `string` | 关系类别（取自 BOM 行自身声明） |
| `isSupplier` | `boolean` | 是否供应商组 |

**排序**：按 `relation` 降序稳定排序（3 → 2 → 1），同关系内保持原有顺序。

### `consumption[]` —— 库存消耗

| 字段 | 类型 | 说明 |
|---|---|---|
| `warehouse` | `string` | |
| `child` | `string` | |
| `inv` | `number` | 库存表原始值 |
| `used` | `number` | 被所有父件消耗的总量 |
| `remaining` | `number` | 剩余 = 原始值 − 消耗总量 |

### `warnings[]`

非致命提示，例如：
- `检测到 BOM 关系表列序为「父件|配比|子件」，已自动适配。`

---

## 三、`normalize(rows, mapping)` —— 列名归一

```js
function normalize(rows, mapping) → NormalizedRow[]
```

把任意表头的二维数组转成内部标准结构。

### 参数

| 参数 | 类型 | 说明 |
|---|---|---|
| `rows` | `any[][]` | 含表头的二维数组 |
| `mapping` | `Object` | 标准字段名 → 别名数组 |

### `mapping` 用法

```js
normalize(rawBom, {
  父件:     ['父件', 'parent', '成品', 'mother'],
  子件:     ['子件', 'child', '元件', '组件'],
  配比:     ['配比', 'ratio', '单耗', '用量'],
  替换组:   ['替换组', 'group', '替换', 'altgroup', '替代组'],
  备注:     ['备注', 'remark', '说明', 'note'],
  关系类别: ['关系类别', 'category', '关系', '类别', '类型', 'type']
});
```

匹配规则：表头名**包含**任一别名即命中（大小写不敏感）。未命中的字段该列为 `undefined`。

### 返回

数组，每项形如 `{ 父件: ..., 子件: ..., 配比: ..., ... }`。
第 0 行（表头）被剔除；全空行也被剔除。

---

## 四、`parseRemarkRatio(remark)` —— 解析「换配比」

```js
function parseRemarkRatio(remark) → number | null
```

从备注文本里提取配比数。

| 输入 | 输出 |
|---|---|
| `'换配比:1'` | `1` |
| `'换配比：2.5'` | `2.5`（兼容全角冒号） |
| `'换配比 3'` | `3` |
| `'换配比:1 备用'` | `1` |
| `null` / `''` / `'无'` | `null` |

**`null` 表示「这是主件」** —— 主件的配比默认 1，或取同组替代件行的 C 列。

---

## 五、调用示例

### 浏览器：完整流程

```html
<script src="xlsx.full.min.js"></script>
<script src="engine.js"></script>
<script>
document.getElementById('file').addEventListener('change', function (e) {
  const reader = new FileReader();
  reader.onload = function (ev) {
    const wb = XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
    const aoa = (name) => XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '' });

    const res = AssemblyEngine.compute(
      aoa('BOM关系'), aoa('需求'), aoa('库存'),
      { capByDemand: true }
    );

    console.log('总组装:', res.totals.assembled);
    console.log('明细行:', res.consumptionDetail.length);
    res.warnings.forEach(w => console.warn(w));
  };
  reader.readAsArrayBuffer(e.target.files[0]);
});
</script>
```

### Node：批量核对

```js
const XLSX = require('xlsx');
const { compute } = require('./assembly_calculator/engine.js');

const wb = XLSX.readFile('模板.xlsx');
const aoa = (n) => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' });

const res = compute(aoa('BOM关系'), aoa('需求'), aoa('库存'), { capByDemand: true });

// 完整性校验
const bad = res.consumption.filter(c => c.remaining < 0).length
          + res.consumptionDetail.filter(c => !c.setsCovered && c.used).length;
console.log(bad === 0 ? '完整性 OK' : '有异常');
```

---

## 六、⚠️ 导出列序不一致（历史遗留）

**页面表格**与 **CSV/XLSX 导出**的「各父件 slot 容量」表列序不同。

| | 页面 | CSV / XLSX |
|---|---|---|
| 列序 | 仓库\|父件\|slot\|子件(主/替代)\|配比\|库存\|转化系数\|slot容量\|**剩余库存** | 仓库\|父件\|slot\|slot容量\|配比\|子件\|库存\|转化系数\|**剩余库存** |

其余三张表（组装结果 / 消耗明细 / 库存消耗）页面与导出**一致**。

**父件消耗明细**的固定列序（页面与导出均一致）：

```
仓库 | 父件 | 子件 | 类型 | 配比 | 覆盖套数 | 实际消耗 | 关系 | 类别
```

（不显示 slot 列）

---

## 七、导出格式细节

| 格式 | 数字处理 | 文本保留 |
|---|---|---|
| **XLSX** | `xnum(v)`：纯数字字符串/数字 → 数字类型；空 → `null` | 仓库、slot（如 `C:1735572`）、类型、关系类别、类别、关系（`关系1` 带前缀） |
| **CSV** | `csvCell(x)`：数字**不加引号** | 同上 |

- slot 表子件列**去掉 `(替代件)` 后缀** —— 否则混合类型使整列变成文本
- `childDetail` **没有 `ratio` 字段** → slot 表配比必须用 `ch.repl`（它等于 ratio）。
  ⚠️ 曾误用 `ch.ratio` 导致配比列长期导出为空

---

## 八、错误处理

`compute` **不抛异常**，问题通过两种方式暴露：

1. `warnings[]` —— 非致命（如列序自动适配）
2. `bottleneck` 字段 —— 业务层面的瓶颈说明

而**输入数据缺失**（找不到模板文件）在脚本层由 `config/paths.js` 抛出带操作指引的错误：

```
找不到模板文件: test模板
用途: 生成测试结果报告

请任选一种方式提供：
  1) 把文件放到项目 samples/ 目录（推荐，跨机通用）
  2) 在项目根目录建 .env，写入：
       TEMPLATE_DIR=E:/你的模板目录
     或 TEMPLATE_FILE=E:/你的模板目录/test模板
  当前已搜索：
  - <项目>/samples
  - <项目>/assembly_calculator/sample_files
```

---

## 九、扩展点

| 想做什么 | 改哪里 |
|---|---|
| 加一条业务规则 | `assembly_calculator/engine.js` → 对应 Phase → 补 `test_rule*.js` |
| 加一个输出字段 | `engine.js` 返回值 + `index.html` 的**四处**渲染/导出（页面/CSV/XLSX）+ `gen_test_report.js` |
| 支持新的 Excel 列名 | `engine.js` 里 `normalize()` 的 `mapping` |
| 新增导出格式 | `index.html` 的导出函数区 |
| 改需求封顶行为 | `compute()` 的 `opts.capByDemand` |
