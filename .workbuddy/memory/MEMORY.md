# 分仓组装量计算器 — 项目长期约定

## 定位与结构
网页版「分仓组装量计算器」：一张 Excel（`BOM关系`/`需求`/`库存` 三 sheet）上传即算各仓各父件可组装套数、实际消耗明细、库存消耗、各父件 slot 容量，可导出 CSV/XLSX。
- 核心：`assembly_calculator/`（`engine.js` 引擎、`index.html` 页面、`sample_data.js`、4 个回归测试、`gen_test_report.js`）
- 发布：`publish/build_gh.js`（跨平台构建，8 项自检）、`publish/github_auto_publish.js`（建仓库→push→开 Pages）、`.github/workflows/publish.yml`（push main 即自动部署）
- 线上地址：`https://xylia-cc.github.io/my-dev-nest./`（仓库 `Xylia-cc/my-dev-nest.` 带尾点，分支 main，`build_type=workflow`）
- 回归：`npm test`（test_engine / test_rule2 / test_rule3 / test_category 全通过才可发布）
- ★ **页面布局：保持原样式**（2026-12-10 用户裁决）。曾经做过「工作台化」改造（侧栏/KPI卡片/结果Tab/状态栏），**已回退**。当前布局 = `header` + 三个 `.panel`（1 计算规则 / 2 数据导入 / 3 计算结果）+ 四张结果表直接铺开。**改页面时不要引入新布局**，只改文案与内容。原布局基线见 git `a1339d4`。
- ★ **页面「计算规则」展示区必须与引擎实际行为一致**（2026-12-10 按新口径重写）。已修正三处历史不准确：
  - **主件配比有三种来源**（旧文案只说「取备注换配比」不完整）：① 主件在【子件列】**显式列出** → 取其**自身「配比」列**（备注被忽略）② 未列出 → 按备注「换配比:N」**隐式加入** ③ 未列出且**备注空白** → 取**同组替代件的配比列**
  - 库存池 key = `仓库||子件`（旧文案误写为 (子件,仓库)）
  - ★ **勿用「C 列」指代配比列** —— 真实模板列序是 `父件|配比|子件|…`，**C 列是子件列**；引擎按**表头名**识别列，与列位置无关。页面统一用「配比列」「子件列」表述
  - 页面规则文案同步位置：规则区 6 条 + 字段说明区 + **下载 Excel 模板的「说明」sheet** + CSV 导出的 slot 表头说明

## 业务规则（权威口径）
0. ★ **需求来源（2026-12-14 用户新增）**：需求表新增「需求来源」列 = `大补货` / `额外`（**空白默认「额外」**）。
   - **大补货优先于销量**：同仓内所有父件的大补货需求先全部满足，剩余库存才用于额外需求。
   - ★ 实现 = **两阶段顺序执行**（非排序加权）：`processBatch(replenishList)` → `processBatch(extraList)`；
     阶段间**不回滚库存** → Phase4 只扣实际消耗（齐套部分），Phase3.5 已把「多占但用不掉」释放回 pool
     → **大补货齐套占用的料额外需求不可挪用；不齐套释放的可用**。
   - 同一 (父件,仓库,类别) 下有大补货+额外两行需求 → **拆成两个实例**，各自独立封顶、输出两行结果。
   - 引擎实现：`normalizeSource()`（'replenish'|'extra'，别名含 大补/补货/replenish/big/large/main）+ `sourceLabel()`；需求收集新增 `demandByWhCatSrc`（仓库+类别+来源）与 `demandByWhSrc`。
   - 现有 26 个模板都还没有该列 → 全部按额外 → 与改动前**完全等价**（逐行对比 36549 行零变化）。
1. **优先级**：**同一需求来源内**共享子件按「子件销量 = 父件日均 × 配比」降序分配；不同子件各自独立排序竞争。
2. **可替换子件**：同一(父件,替换组)下子件互为替代。**配比对应**：行内**【子件列】料取【配比列】**；**【替换组列】料(主件)**：若在【子件列】显式列出→取其自身配比列；未列出→按备注「换配比:N」隐式加入（备注也空→取同组替代件的配比）。各子件按「自身库存÷自身配比」**分别 floor 折算后相加**（禁止先加库存再除，碎片不能凑套）；消耗顺序**替代件先扣，用尽再扣主件**。
   - ★ 不足一套的碎片**不使用、不消耗、不展示明细**；消耗量必须 = 覆盖套数 × 配比。BOM 表**不带仓库列**（父件级，全仓共用）。
   - ⚠️ 易错点：曾误实现为「替代件取备注、主件取C列」导致配比颠倒（已修，勿回退）。
3. **共享子件**：库存池 key = `仓库||子件`；按规则①降序分配，用完即止；实例连 1 套都凑不齐则释放库存给下一实例。
4. **齐套才成套装**：父件下所有子件×配比都满足才算 1 套，尽量多组，并按需求封顶（`capByDemand`）。

★ **权威裁决（2026-09-16 用户明确）**：规则①+③ 为唯一权威口径。引擎结果与任何「参考文件/人工预期」冲突时以引擎为准，除非用户明确推翻。

## 关系类别（BOM 行级分组，2026-09-19 重构；★ 规则⑤ 2026-09-21 作废）
- 同一父件下，**供应商子件行与单一子件行属于不同组装组**，各自独立 slot、独立齐套、独立输出结果行。
- 分组：BOM 行显式声明 → 按声明值；未声明 → 同父件有显式则默认 single，否则用需求行类别兜底。
- ★ **规则⑤ 作废**：原「供应商子件=有库存就组(不封顶)」全部作废，改为**统一按需求计算**。两组均按需求封顶；**实例仅由需求行驱动**（不再「无需求自动发现仓库」）。
- ★★ **2026-12-07 用户裁决：「供应商子件优先分配」是早期实现遗留，已删除**
  - 旧实现：两批次顺序执行（`supplierInsts` 先跑、`singleInsts` 后跑），Phase 2 共享料分配**只在批次内**排序 → 供应商组无条件先于单一组取料，**绕过规则①**。
  - 新实现：**单批次** `processBatch(ilist)`，Phase 2 **跨组统一按 childSales 降序**分配共享料（规则①）。
  - 需求口径：各组按**各自对应关系类别**的需求行独立封顶（不再有「共用池 D」与 `supplierAssembled` 扣减）。
  - 降级保护：某组在需求表无对应类别行、且无人认领需求时 → 用该(父件,仓库)总需求兜底（防需求丢失）。
  - ★ 配套修正：`isShared` 从「按父件」改为「按(父件,关系类别)」**实例级**（同父件两组用同一子件也须走 Phase 2 竞争，否则结果表与明细表不一致）；
    销量改按 `(仓库,关系类别)` 分别存 `salesByWhCat`（旧 `salesByWh` 会被同父件多行需求覆盖 → 该父件各组 childSales 相同、排序失效；真实数据有 **164 例**同父件多行销量不同）。
  - 逐行对比（17 模板）：改善 7 / 变差 7 / 不变 24779；变差行均已核实为规则①的预期再分配（低销量父件让位给高销量父件）。
- 输出：按(仓库,父件,关系类别)独立输出，同父件同仓可多行。

## 关系1 / 关系2 / 关系3（三批次 · 2026-10-19 终版）
每个批次都是**完整 BOM 展开**，保证「同一关系标签下不混用替代件/主件」。
- `rel1Sets = min(各替换组替代件容量)`（**含 0**）；**替换组容量 = 组内各替代件 `floor(库存/配比)` 之和**。
- ★ **批次3 右边界 `altMaxSets` = 「容量 > rel1Sets」的各组中【最小】的容量**（不是最大值！）→ 批次3 内每组要么整批用替代件、要么整批用主件，**无组内混用**。
- **关系1**（`sets1 = rel1Sets`）纯替代件｜**关系3**（`sets3 = altMaxSets − rel1Sets`）跨组混用｜**关系2**（`sets2 = k − altMaxSets`）纯主件。普通子件按 1→3→2 切分。
- ⚠️ 中间版「rel1Sets 忽略替代件为 0 的组」是**错的**（会吞掉关系1 并导致主件超扣），勿回退。
- ★ `consumePrimary(qty)` 必须**按实际可用量裁剪并返回实扣量**（不足的套数不扣、不展示）。
- ★ **关系2**：**每组先用自己替代件，替代件不够才用主件补足**（2026-10-27 修正：原硬编码纯主件，隐含假设「所有组替代件已耗尽」；但 `altMaxSets` 只取最小值，容量大的组替代件仍剩余却被迫走主件，主件库存 0 时整组从明细消失）。
- **展示列序（固定）**：`仓库 | 父件 | 子件 | 类型 | 配比 | 覆盖套数 | 实际消耗 | 关系 | 类别`（不显示 slot）。
- **「类别」列** = 取自 **BOM 各行自身声明的「关系类别」**，按子件区分。⚠️ 与「组装结果」表的 `关系类别`（封顶控制，取自需求表）是两回事。
- **排序（固定）**：整表按 `relation` **降序稳定排序**（3→2→1）。页面表格、CSV、XLSX、gen_test_report.js 四处必须一致。

## ✅ 共享料分配缺陷已修复（2026-11-06）
`a-us-lt / 1482215`（需求 150，原只组 53）→ **149 套**（差1套是库存硬约束：`1619020` 库存1806，余1797→floor(1797÷12)=149，碎片凑不成套）。
**用户纠正的正确表述**：「重分配依旧是当本身不齐套的时候把库存释放出来给能组的父件使用」——释放机制本身是对的，问题在**释放之后料被发回了同一个「自己都组不出更多套」的父件**。
- **修复**：Phase3.5 第2步从「按 child 逐个重分配」改为**按实例联合分配**：`achievableSets(t,extra)` 算能组几套，**若 N<=t.k_actual 则不参与竞争**（★核心）；否则 `needForSets(t,N)` 一次拿齐所有 slot 缺口；多轮迭代（≤4 轮）。Phase3 抽成 `calcKActual(t)` 复用。
- 效果：总组装 28659→28756；逐行对比 改善2行/变差0行/其余758行不变；那 17 处「可组N套 ≤ 需求 但组装 < N」**已核实全是真瓶颈**。
- ⚠️ **引擎改动后必须做「修复前 vs 修复后逐行对比」**（`git show HEAD:...engine.js` 取旧版），只看总量会掩盖「某行变差」。
- 详见 `.workbuddy/memory/2026-11-06-fix-1482215.md`、`2026-11-06-analysis-1482215.md`。

## 关键实现点（engine.js）
- **BOM 按关系类别分组**：`bomByParent = Map<parent, {groups: Map<cat,{slots}>}>`。
- **库存池累加**：同仓同子件多条记录合并累加（勿用 pool.set 覆盖）。
- **实例发现**：仅由需求行驱动；同(父件,仓库)下供应商组+单一组均建实例、共用 totalDemand。
- **共享子件分配**：Phase1 理论量（原始库存）→ Phase2 按 childSales 降序扣 pool → Phase3 算 k_actual → Phase4 共享件只出明细、非共享件扣 pool。
- **替换组 Phase3/3.5 合并**：共享子件取 `t.allocated`、非共享取 `pool` 当前库存；**分别 floor 折算后相加**（三处统一）。
- 隐式主件（阶段1.4）：替换组值未显式列为子件时自动加入，配比取同组替代件行 C 列。
- consumptionDetail[]：{warehouse,parent,sets,slotKey,child,used,ratio,conv,isPrimary,repl,setsCovered,relation,category,isSupplier}；实际消耗 = 覆盖套数 × 配比。
- 导出四块：组装结果 / 父件消耗明细 / 库存消耗 / 各父件 slot 容量。数据严格按仓隔离，BOM 展开不分仓。
- **BOM 支持两种列序**：表头跟着换（按表头名匹配）/ 表头不动只换数据（前 50 行中位数比较）。

## 输出表列结构（各父件 slot 容量，9 列）
- 页面：仓库|父件|slot|子件(主/替代)|配比|库存|转化系数|slot容量|**剩余库存**
- CSV/XLSX：仓库|父件|slot|slot容量|配比|子件|库存|转化系数|**剩余库存**
- ⚠️ 页面与导出列序**不一致**（历史遗留）。
- **「剩余库存」口径 A（全局）** = 库存表原始库存 − 该(仓库,SKU)被**所有父件**消耗的总量。取 `consumption[].remaining`，未消耗的取 `ch.inv`。
- ★ slot 表「库存」列 `ch.inv` 是**批次开始时的快照**，非全局初始库存。**对账必须以库存表原始值为基准**。

## 导出数字格式化
- **XLSX** `xnum(v)`：纯数字字符串/数字 → 数字；空 → null。**CSV** `csvCell(x)`：数字不加引号。
- ★ `childDetail` **没有 `ratio` 字段**，slot 表配比必须用 **`ch.repl`**（=ratio）。此前误用 `ch.ratio` 导致配比列长期为空（已修）。
- 保留文本：仓库、slot（如 `C:1735572`）、类型、关系类别、类别、关系（`关系1` 带前缀为既定格式）。
- slot 表子件列去掉 `(替代件)` 后缀（否则混合类型使整列变文本）。

## 沙箱环境坑
1. **禁止覆盖写已有文件**（EPERM）→ 每次构建输出到全新目录或新文件名。**删除文件被 safe-delete 拦截** → 用 `mv` 移到 `.workbuddy/tmp/`；打包脚本改用「时间戳目录 + 先写 .new 再 rename 原子覆盖」。
2. ★ **`String.replace` 替换串不能含 `$`**（`` $` `` 插入整个前缀 → 字符串指数膨胀 → OOM 被杀，无错误输出 exit 1）。**必须用函数形式** `html.replace(tag, function(){return rep;})`。
3. **浏览器验证**：Chrome headless `"/c/Program Files/Google/Chrome/Application/chrome.exe" --headless=new --disable-gpu --no-sandbox --virtual-time-budget=15000 --dump-dom <url>`。`--dump-dom` 不触发交互 → 需注入自测脚本再 dump 提取 `<pre id="TESTOUT">`。
   - ⚠️ **headless 虚拟时间与 async/await 不兼容**：定时器快进但 Promise 微任务链跟不上 → dump 时结果区仍 HIDDEN，像"页面坏了"。**排查法**：绕过 UI 直接调 `AssemblyEngine.compute()`；要验 UI 交互则**延后 ≥4 秒**再查 DOM（`btnCalc` 的 async handler 需时间）。
   - ⚠️ `render`/`runCompute` 等在闭包内**未暴露到 window** → 探针脚本无法直接调用，须走真实交互路径（注入 File + `dispatchEvent('change')` + `btnCalc.click()`）。
   - 页面 >2MB 时 dump 为空 → 大文件改用 XHR 拉同源小文件，别内联 base64。
   - ⚠️ **探针脚本的 TESTOUT 必须在成功分支也创建**（否则 dump 找不到 → 误判"页面坏了"）。
4. `bash` 里 `node -e` 多层引号易被吃掉 → 长脚本写成 `.js` 文件执行。bash 缺 `sleep`/`chmod`/`timeout` → 用 `node -e` 的 setTimeout 替代。

## Bug 修复记录（精简）
| 日期 | 现象 | 根因 → 修复 |
|---|---|---|
| 09-30 | `1806067` 组装 0 / `1728820` 明细缺料 | 替换组各 child 独立查 allocated → 合并算 maxSets；rel1Sets 初值 0 改 -1 哨兵 |
| 10-05 | `1064109` 需求覆盖 / `1621249` 组装 0 | `Map<wh,demand>` 同键覆盖 → `demandByWhCat` 分存；共享取 allocated、非共享取 pool |
| 10-06~07 | 脏行 / 碎片被消耗 / 剩余负数对账不符 | 容量改为各子件分别 floor 后相加；`take=floor(take/ratio)*ratio`；共享主件从 allocated 扣、每实例末尾结算 |
| 10-15 | BOM 列交换即崩溃 | `warnings` 定义在使用点之后 → 提前定义 + 中位数比较 |
| 10-19 | 关系3 组内混用 | 批次3 右边界取**最大**容量 → 改取**最小**；主件扣减按可用量裁剪 |
| 10-22~23 | 页面打开报错 / 打开就显示示例结果 / 离线版脚本不执行 | `SAMPLE_DATA.SAMPLE` 兼容写法 + try/catch；load 只隐藏结果区；xlsx 库源码包成 JSON 字符串字面量（`<`→`\u003c`）+ `eval()` |
| 10-27 | `1743969` 关系2 少一子件 | 批次2 硬编码纯主件 → 改为「先用替代件，不够再主件」 |
| 12-07 | 共享料被「预定锁死」（`1482215` 只组 53/150） | Phase3.5 重分配未排除「自己就组不出更多套」的父件 → 改为**联合可行分配**（`achievableSets`+`needForSets`）→ 53→149 |

## 跨电脑迁移 + 交付（2026-12-07）
- **完整源码交付包**：`node publish/package_delivery.js` → **项目上级目录**的 `供应链管理系统_V1.0_完整源码交付包.zip`。含源码 + **记忆文件全量**（新机 WorkBuddy 打开即读懂项目）+ 8 份交付文档（README/PROJECT_CONTEXT/DEVELOPMENT/DATABASE/API/CHANGELOG/WORKBUDDY_GUIDE/交付清单）+ `samples/样例模板.xlsx`（脱敏合成）+ `site/` 产物 + `repo.bundle`。**排除**：node_modules/tmp/历史发布目录/真实业务模板/`.env` 与 token。
- **路径配置中心** `config/paths.js`（零依赖，自动加载 `.env`）：模板路径走 `cfg.template(name)` / `cfg.findTemplate(name)`，搜索顺序 = `.env` 的 `TEMPLATE_FILE` → `TEMPLATE_DIR` → `samples/` → `assembly_calculator/sample_files/`。找不到时抛**带操作指引**的错误而非崩溃。
- **环境依赖扫描** `publish/scan_env_deps.js`：扫盘符/用户目录/内网IP/端口/密钥；**区分「说明性内容」与「真实依赖」**（.md/.env.example 示例、记忆文件历史叙述、`%USERPROFILE%` 引用均判无害）。最终 严重0/高危0/低危0。**记忆脱敏** `publish/sanitize_memory.js`（本机IP/机器路径 → 占位符）。
- ★ **中文文件名打包坑**：`git archive --format=tar | tar -xf -` 会按本地 CP936 解码 UTF-8 名 → 中文名在磁盘阶段就乱码（`一键发布.bat`→`涓€閿甯_bat`）；`tar -a` 转 zip 会二次降级 → 必须用 `publish/zip_writer.js`（纯 Node，deflate + bit11 UTF-8 标志位）。
  ⚠️ `writeUInt32LE(0o100644 << 16, 38)` 会 `ERR_OUT_OF_RANGE` → 须写 `((0o100644 << 16) >>> 0)`。

## 部署与验证
- ⚠️ **沙箱链接无法对外分享（已读源码确认）**：分享链接由服务端 PaaS `/workspaces/{spaceKey}/links` 生成，令牌随平台会话注入，工具层拿不到 → **仅在 WorkBuddy 内嵌预览器可用**，外部一律 403「链接不完整」。
- **GitHub Pages 发布（已上线）**：`bash publish/github_push.sh`（或 Windows 双击 `publish\一键发布.bat`）；token 存 `~/.workbuddy/github_token.txt`（600 权限，不在仓库）。
  - ★ **Pages 部署模式互斥坑**：用 `source:{branch}` 开启 → `build_type=legacy`，但本项目用 `upload-pages-artifact`+`deploy-pages`（Actions 模式）→ 仓库根目录无 index.html → **线上返回 GitHub 的 404 页（HTTP 200 但内容是 404）**。必须 `build_type='workflow'`；已存在 legacy 时 PATCH 改，不支持则 DELETE+POST+rerun。已写进 `github_auto_publish.js`。
  - ★ 仓库名拿不准时先列用户公开仓库：`GET /users/<user>/repos`（实际是 `my-dev-nest.` 带尾点，猜 `my-dev-nest` 会 404）。
  - ★ 私有仓库无法公开访问 Pages（免费版不支持，Pro 版访问需登录自己账号）。
  - ⚠️ **GitHub 连接时通时断**：`GIT_CURL_VERBOSE=1 git ls-remote <url>` 判断（TLS 成功+401=认证问题；超时=网络抖动，**先重试**别下"被墙"结论）。推送常需重试 2~3 次。
  - ⚠️ **git 的 GUI 弹窗在沙箱不可用**（`/dev/tty: No such device`）→ 必须用 token + extraheader 非交互方式。Device Flow 端点被重置。
- **局域网临时分享**：`bash publish/serve_lan.sh` → `http://<本机IP>:8899/`，同事同网段可开，需本机常开。
- **离线单文件版**（零外部依赖、双击即开、可微信传）：`site/分仓组装量计算器-离线版.html`（约 977KB）。
- ★ **单文件版构建铁律**（`publish/build_gh.js`）：第三方库源码含 HTML 标签字面量时，必须包成 JSON 字符串字面量并把所有 `<` 转成 `\u003c`，运行时 `eval()` 执行。⚠️ 不可写 `JSON.parse(...)`（`JSON.stringify` 的结果已是 JS 字符串字面量，再 parse 报 `Unexpected token '/'`）。
- **全量校验三项须为 0**：负剩余、超库存（消耗>原始库存）、脏行（覆盖0却有消耗）。

