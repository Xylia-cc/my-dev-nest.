# 分仓组装量计算器

> 供应链管理 · 组装量测算工具 —— V1.0 完整源码交付包

一个**纯前端**的 BOM 组装量计算工具：导入一张 Excel（`BOM关系` / `需求` / `库存` 三个 sheet），
立即算出各仓库各父件的**可组装套数**、**实际消耗明细**、**库存消耗**、**各父件 slot 容量**，
并可导出 CSV / XLSX。

---

## 一、它解决什么问题

分仓备货时，一个父件（成品）可能由多个子件组成，且**多个父件共用同一个子件**（共享料）。
子件还分「**可替换件**」——A 供应商缺货时可以改用 B 供应商的料，配比可能不同。

手工算这类问题会遇到三个典型麻烦：

1. **共享料抢不到**：某个高销量父件把库存占光，另一个父件明明有需求却组不出套。
2. **替代件配比搞混**：替代件和主件的配比来源不同（一个取 BOM 的「配比」列，一个取「备注」里的「换配比:N」），容易取反。
3. **碎片凑套**：库存 19 个、配比 2 的料，实际只能组 9 套而不是 9.5 套，但很多算法会把碎片算进去。

本工具把这三件事按明确规则处理，并给出**可追溯到每一件子件**的消耗明细。

---

## 二、核心业务规则

引擎是唯一权威口径。完整定义见 `PROJECT_CONTEXT.md`，此处列要点：

| 规则 | 说明 |
|---|---|
| **① 优先级** | 同仓内共享子件按「子件销量 = 父件日均 × 配比」降序分配；不同子件各自独立排序竞争 |
| **② 可替换子件** | 同一(父件, 替换组)下子件互为替代。替代件配比取 BOM「配比」列，主件配比取备注「换配比:N」。各子件按「自身库存÷自身配比」**分别 floor 后相加**（碎片不能互相凑套）；消耗顺序**替代件先扣，用尽再扣主件** |
| **③ 共享子件** | 库存池 key = `仓库\|\|子件`；按规则①降序分配，用完即止；实例连 1 套都凑不齐则释放库存给下一实例 |
| **④ 齐套才成套装** | 父件下所有子件×配比都满足才算 1 套，尽量多组，并按需求封顶 |

另有两层分组概念：

- **关系类别**：同一父件下，「供应商子件」行与「单一子件」行属于**不同组装组**，各自独立齐套、独立输出结果行。
- **关系 1 / 2 / 3**：同一替换组在不同批次里可能用替代件、跨组混用、或纯主件，引擎按「每批次都是完整 BOM 展开」的原则切分，保证**同一关系标签下不混用替代件/主件**。

---

## 三、功能一览

| 功能 | 说明 |
|---|---|
| 导入 Excel | 三个 sheet：`BOM关系` / `需求` / `库存`。支持 BOM 列序自动适配 |
| 组装结果表 | 每行 = 一个(仓库, 父件, 关系类别)，含需求、销量、组装量、缺口、齐套率、瓶颈说明 |
| 父件消耗明细 | 每件子件的实际消耗量、覆盖套数、配比、关系标签、类别 |
| 库存消耗表 | 每个(仓库, 子件)的原始库存、消耗量、**剩余库存** |
| 各父件 slot 容量 | 每个 slot（替代组）的容量上限与剩余库存 |
| 导出 | CSV / XLSX，列序与页面一致 |
| 离线单文件版 | 零外部依赖，双击即开，可直接分发 |

---

## 四、快速开始

```bash
# 1. 安装依赖（唯一第三方依赖：xlsx）
npm install

# 2. 跑回归测试（4 个测试文件）
npm test

# 3. 构建产物到 site/
npm run build

# 4. 本地预览
node publish/serve_static.js        # → http://127.0.0.1:8899/
```

浏览器打开后**导入 Excel → 点「计算」**即可。仓库自带 `samples/样例模板.xlsx`
（完全虚构数据，覆盖共享料/替换组/关系类别/多仓四种场景）可直接用于试跑。

> 详细步骤见 `DEVELOPMENT.md`，接手开发见 `WORKBUDDY_GUIDE.md`。

---

## 五、目录结构

```
分仓组装量计算器/
├── assembly_calculator/          ← 核心源码
│   ├── engine.js                 ★ 计算引擎（1160 行，规则①②③④ 全在此）
│   ├── index.html                ★ 页面（单文件，含全部 UI 与导出逻辑）
│   ├── sample_data.js              页面内置示例数据
│   ├── sample_files/               CSV 样例（BOM关系/需求/库存）
│   ├── test_engine.js              回归测试：基础规则
│   ├── test_rule2.js               回归测试：可替换子件
│   ├── test_rule3.js               回归测试：关系1/2/3
│   ├── test_category.js            回归测试：关系类别分组
│   ├── gen_test_report.js          生成测试结果报告（xlsx）
│   ├── gen_report.js               与参考结果对拍，生成比对报告
│   ├── compare_ref.js              独立算法对拍（算法正确性交叉验证）
│   └── gen_and_verify.js           生成并校验
│
├── config/
│   └── paths.js                   ★ 路径与配置中心（消除硬编码路径）
│
├── publish/                       ← 构建与发布
│   ├── build_gh.js                 构建产物到 site/（8 项自检）
│   ├── serve_static.js             零依赖静态服务器
│   ├── serve_lan.sh                局域网分享（端口可用 PORT 覆盖）
│   ├── github_auto_publish.js      全自动发版（建仓库→push→开 Pages）
│   ├── github_push.sh / github_guide.sh / 一键发布.bat
│   ├── package_migration.js        跨电脑迁移包构建器
│   ├── zip_writer.js               纯 Node zip 写入器（UTF-8 文件名）
│   ├── check_multi.js              多模板完整性回归
│   ├── check_bottleneck.js         瓶颈文案核查
│   ├── verify_*.js                 部署/页面验证脚本
│   ├── xlsx.full.min.js            本地 xlsx 库副本（离线版用）
│   └── 凭据配置说明.md
│
├── .github/workflows/
│   └── publish.yml               GitHub Actions：push main 即自动部署
│
├── .workbuddy/memory/              ★ WorkBuddy 项目记忆（29 个文件）
│   └── MEMORY.md                    业务规则/实现要点/踩坑记录（权威口径）
│
├── samples/                        自带脱敏样例模板
├── config/, output/                运行时输出（gitignore）
├── .env.example                    环境变量模板
│
├── README.md / PROJECT_CONTEXT.md / DEVELOPMENT.md
├── DATABASE.md / API.md / CHANGELOG.md / WORKBUDDY_GUIDE.md
├── 交付清单.md
└── package.json / package-lock.json
```

---

## 六、技术栈

| 项 | 说明 |
|---|---|
| 运行时 | Node.js ≥ 18（开发/构建用）；浏览器 ES5+ |
| 前端 | **纯原生 HTML/CSS/JS**，无框架、无打包器 |
| 第三方库 | `xlsx` (SheetJS) ^0.18.5 —— 唯一的运行时依赖，用于读写 Excel |
| 后端 | **无**。全部计算在浏览器内完成，数据不出本机 |
| 数据库 | **无**。输入是 Excel，输出是 Excel/CSV |
| CI/CD | GitHub Actions（自动部署到 GitHub Pages） |
| 发布形态 | GitHub Pages / 局域网 HTTP / 离线单文件 HTML |

---

## 七、线上地址

**https://xylia-cc.github.io/my-dev-nest./**

发版一条命令（链接永久不变）：

```bash
bash publish/github_push.sh          # Linux/macOS/Git Bash
# 或 Windows：双击 publish\一键发布.bat
```

---

## 八、文档索引

| 文档 | 内容 |
|---|---|
| `PROJECT_CONTEXT.md` | 完整业务背景、系统架构、模块关系、数据流 |
| `DEVELOPMENT.md` | 开发环境安装、运行、构建、测试、发版 |
| `DATABASE.md` | 数据结构说明（无数据库，Excel 三表即数据模型） |
| `API.md` | 引擎 API 详解（`compute` / `normalize` / `parseRemarkRatio`） |
| `CHANGELOG.md` | 版本变更记录 |
| `WORKBUDDY_GUIDE.md` | **新电脑如何用 WorkBuddy 继续开发** |
| `交付清单.md` | 交付物清单与验证记录 |

---

## 九、许可与数据说明

- 交付包内 `samples/样例模板.xlsx` 为**完全虚构的合成数据**，不含任何真实 SKU、仓库名或业务数据。
- 真实业务模板（BOM / 需求 / 库存）属业务数据，**不在交付包内**，请通过公司渠道单独获取后放入 `samples/` 或 `.env` 指定目录。
- 交付包内**不含任何真实密码、Token、API Key、私钥**。GitHub Token 需在新机自行生成。
