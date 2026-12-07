# 2026-12-07 完整源码交付包

## 任务
用户要求把项目整理成可在**其他 Windows 电脑的 WorkBuddy** 上继续二次开发的完整源码交付包，
要求 7 大步骤：盘点 → 源码整理 → WorkBuddy 配置 → 环境适配 → 文档集 → 迁移验证 → 打包。

## 交付物
`D:\workbuddy\供应链管理系统_V1.0_完整源码交付包.zip`（2.42 MB / 90 文件）
- **放在项目上级目录**（按要求，避免 ZIP 把自己重复打包）
- 构建器：`publish/package_delivery.js`
- 交付清单：包内 `交付清单.md`（含完整文件清单、排除原因、验证记录、未验证项）

## 项目盘点结论
| 项 | 结论 |
|---|---|
| 技术栈 | **纯前端原生 HTML/CSS/JS**，无框架无打包器；Node 仅用于构建/测试/发布 |
| 第三方依赖 | **仅 `xlsx` (SheetJS) ^0.18.5** |
| 后端 | **无** —— 全部计算在浏览器，数据不出本机 |
| 数据库 | **无** —— 数据模型就是 Excel 三表（`BOM关系`/`需求`/`库存`） |
| 入口 | `site/index.html`（发布版）/ `assembly_calculator/index.html`（开发版） |
| 命令 | `npm test` / `npm run build` / `node publish/serve_static.js` |
| 外部依赖 | 仅 GitHub API（发版用，可选） |
| WorkBuddy 配置 | 原项目**无** `.codebuddy/`、`AGENTS.md` 等；只有 `.workbuddy/memory/`（29 个记忆文件） |
| 线上地址 | `https://xylia-cc.github.io/my-dev-nest./` |

## ★ 环境适配（跨电脑可用的关键）
新增 `config/paths.js`（零依赖路径配置中心，自动加载 `.env`），改造了 5 个含硬编码路径的文件：

| 原硬编码 | 现状 |
|---|---|
| `F:/下载/组装量计算模板(1).xlsx` | `cfg.template()` → `samples/` → `.env` 的 `TEMPLATE_DIR` → `TEMPLATE_FILE` |
| `E:/1新建文件夹/桌面/11.xlsx` | 同上 |
| `C:/Users/Administrator/.workbuddy/.../xlsx` | 改为标准 `require('xlsx')` |
| `D:/workbuddy/分仓组装计算/...`（输出） | 改为项目内 `output/` |
| 端口 8899 写死 | `PORT` 环境变量可配 + 新增零依赖 `publish/serve_static.js` |

**记忆文件也做了脱敏**（`publish/sanitize_memory.js`）：11 个文件里的本机 IP（`192.168.8.33/94`）、
机器特定路径（`F:/0411/WorkBuddy`、`E:/1新建文件夹/桌面`）→ 泛化为 `<本机IP>` / `<WorkBuddy安装目录>` / `<业务模板目录>`。

**新增扫描器** `publish/scan_env_deps.js`：扫盘符/用户目录/内网IP/端口/密钥，**区分「说明性内容」与「真实依赖」**
（.md 与 .env.example 里的示例、记忆文件的历史叙述、`%USERPROFILE%` 环境变量引用都判为无害）。
最终结果：**严重 0 / 高危 0 / 低危 0**。

## 自带样例（跨机自检的关键）
`publish/` 新生成 `samples/样例模板.xlsx` —— **完全虚构的合成数据**，覆盖 4 种场景：
共享料竞争 / 替换组 / 关系类别 / 多仓。
期望结果：总组装 240；`1000001` 拿 100 套、`1000004` 拿 20 套（共享料按销量优先）。
这样新机 `npm test && npm run build && node publish/check_multi.js` 就能自证可用，无需业务模板。

## 文档集（8 份）
README（重写）/ PROJECT_CONTEXT（业务背景+架构图+数据流）/ DEVELOPMENT（命令+测试流程+逐行对比+发版坑）/
DATABASE（无数据库；Excel三表→内部结构→输出四表）/ API（三个函数完整签名）/ CHANGELOG（V1.0+沿革）/
WORKBUDDY_GUIDE（新机接手指南）/ .env.example / 交付清单.md

## 验证记录（干净目录解压实测）
```
解压 → npm install(9包) → npm test(4文件 exit=0) → npm run build(8项自检全过)
     → check_multi(负剩余0 脏行0 组内混用0 超扣0)
     → Node 引擎: 4622/2113/1310  ← 与原机基准一致
     → 浏览器端: 4622/2113/1310  ← 与 Node 一致
     → git clone repo.bundle: main / 23 提交 / 工作区干净
     → 中文名全部正常；环境扫描 0/0/0
```
**未验证项已如实写入交付清单**：真实异机环境未实测、新机首次 Pages 发版未验证、
资源管理器/7-Zip 解压未逐一实测、局域网多机连通未实测。

## 被排除的内容
node_modules / .workbuddy/tmp(54MB) / site-* publish-* dist* / engine_debug* / output/ /
`.env` / GitHub Token / **真实业务模板（业务数据）** / 旧版离线包

## 附：本次踩的坑
- **Node 读不了 `E:/1新建文件夹/桌面/*.xlsx`**（长中文路径），但 `ls` 可以 → 用 Node `fs.readdirSync` + `copyFileSync` 复制到短路径再用。
- **模板文件名是 `组装量计算模板-261207.xlsx`（有连字符）**，之前误写成无连字符版 → ENOENT。
- **bash 里 `node -e` 的多层引号/反斜杠会被吃掉** → 长脚本写成 `.js` 文件执行（本次踩了 2 次）。
- **`String.replace` 替换串含 `$` 会指数膨胀**（历史坑，见 MEMORY.md）。
