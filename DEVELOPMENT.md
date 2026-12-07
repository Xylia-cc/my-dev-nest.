# DEVELOPMENT — 开发环境与运行

本文档面向**在新电脑上接手开发**的工程师。
业务背景请先看 `PROJECT_CONTEXT.md`，接手 WorkBuddy 请看 `WORKBUDDY_GUIDE.md`。

---

## 一、环境要求

| 组件 | 版本要求 | 说明 |
|---|---|---|
| **Node.js** | ≥ 18（推荐 20/22 LTS） | 唯一的开发运行时依赖 |
| npm | ≥ 9 | 随 Node 附带 |
| 浏览器 | Chrome / Edge / Firefox 近两年版本 | 运行 Web 版 |
| Git | ≥ 2.30 | 版本管理 |
| Python | 可选 | 仅 `publish/serve_lan.sh` 优先用；没有也能用 `serve_static.js` |

**不需要**：数据库、后端服务、Docker、任何云账号（除非要发版到 GitHub Pages）。

### 检查环境

```bash
node -v        # 期望 v18+
npm -v
git --version
```

---

## 二、安装依赖

```bash
cd <项目目录>
npm install
```

**唯一运行时依赖**：`xlsx`（SheetJS）^0.18.5 —— 用于读写 Excel。

`package-lock.json` 已入库，**请勿删除**。它锁定精确版本，保证不同机器装出同一套依赖：

```bash
# 精确按锁文件安装（CI/交付场景推荐）
npm ci
```

---

## 三、运行与构建

### 命令一览

| 命令 | 作用 |
|---|---|
| `npm test` | 跑 4 个回归测试（**发布前必跑**） |
| `npm run build` | 构建产物到 `site/`（含 8 项自检） |
| `node publish/serve_static.js` | 本地静态服务（默认 http://127.0.0.1:8899/） |
| `bash publish/serve_lan.sh` | 局域网分享（同网段同事可访问） |
| `bash publish/github_push.sh` | 发版到 GitHub Pages |
| `node publish/package_migration.js` | 生成跨电脑迁移包 |
| `node publish/check_multi.js` | 多模板完整性回归 |

### 开发模式（改代码即时看效果）

```bash
node publish/build_gh.js          # 构建一次
node publish/serve_static.js       # 起服务
# 浏览器打开 http://127.0.0.1:8899/
```

> `assembly_calculator/index.html` 是**开发版**，通过 CDN 加载 SheetJS。
> `site/index.html` 是**发布版**，用本地 `xlsx.full.min.js`（离线可用）。
> 改代码后要重新 build 才能在发布版生效。

### 端口冲突

```bash
PORT=9000 node publish/serve_static.js
# 或
PORT=9000 bash publish/serve_lan.sh
```

---

## 四、测试

### 4 个回归测试

| 文件 | 覆盖内容 |
|---|---|
| `assembly_calculator/test_engine.js` | 基础规则：齐套、封顶、库存限制、共享料分配 |
| `assembly_calculator/test_rule2.js` | 可替换子件：配比来源、分别 floor、消耗顺序、碎片处理 |
| `assembly_calculator/test_rule3.js` | 关系 1/2/3 三批次切分、组内不混用 |
| `assembly_calculator/test_category.js` | 关系类别分组、供应商组隔离、需求独立封顶 |

```bash
npm test
```

**全部输出 `✅ 全部通过` 才可发布。**

### 完整性校验（改动引擎后必做）

```bash
node publish/check_multi.js
```

对每个找到的模板输出：

```
[模板名]
  总组装=xxx  结果行=xxx  明细行=xxx
  负剩余=0 脏行=0 组内混用=0 超扣=0  → 完整性 OK ✓
```

**四项指标必须全为 0**：

| 指标 | 含义 | 出现即说明有 bug |
|---|---|---|
| 负剩余 | `consumption[].remaining < 0` | 扣减超过库存 |
| 脏行 | `setsCovered === 0` 但 `used > 0` | 覆盖 0 却消耗了库存（碎片泄漏） |
| 组内混用 | 同一(仓库,父件,slot,关系)下同时有主件和替代件 | 违反关系1/2/3 定义 |
| 超扣 | 某(仓库,子件)总消耗 > 库存表原始值 | 库存池扣减错误 |

### ★ 逐行对比（改引擎的强制流程）

**只看总量会掩盖「某一行变差」。** 必须做修复前后逐行对比：

```bash
# 1. 取出改动前的引擎
git show HEAD:assembly_calculator/engine.js > .workbuddy/tmp/engine_old.js

# 2. 两个引擎分别跑同一批模板，逐行比对
#    （参考 publish/check_multi.js 的结构，把 OLD/NEW 指向不同文件）
```

判定标准：

- **改善行数 > 0，变差行数 = 0** → 可以接受
- **出现任何变差行** → 必须查明原因，不能直接发布

历史案例：2026-11-06 修复共享料分配缺陷时，1482215 从 53 → 149 套，总组装 28659 → 28756，
**改善 2 行 / 变差 0 行 / 其余 758 行完全不变** —— 这是合格的修复。

---

## 五、模板文件从哪来

开发/测试脚本需要 Excel 模板。**模板按以下顺序查找**（见 `config/paths.js`）：

1. 环境变量 `TEMPLATE_FILE` 指定的单个文件
2. 环境变量 `TEMPLATE_DIR` 指定的目录
3. 项目内 `samples/` 目录
4. 项目内 `assembly_calculator/sample_files/` 目录

找不到时会给出可操作的报错，不会崩溃。

### 配置模板目录

在项目根目录建 `.env`（从 `.env.example` 复制）：

```bash
# Windows 示例（注意多个目录用分号分隔，不要用冒号）
TEMPLATE_DIR=E:/业务模板目录;D:/另一个模板目录
```

### 仓库自带样例

`samples/样例模板.xlsx` —— **完全虚构的合成数据**，覆盖四种关键场景：

| 场景 | 体现 |
|---|---|
| 共享料竞争 | `2000001` 被 `1000001`(销量10) 与 `1000004`(销量2) 共用，库存 120 |
| 替换组 | `2000004`(替代件,配比2) + `2000005`(主件,配比1) |
| 关系类别 | `1000003` 分供应商子件组与单一子件组 |
| 多仓库 | `WH-A` / `WH-B` |

期望结果：`总组装=240`，`1000001` 拿 100 套、`1000004` 拿 20 套（共享料按销量优先）。

---

## 六、发版到 GitHub Pages

### 前提

- 一个**公开**的 GitHub 仓库（私有仓库在 GitHub 免费版不支持 Pages）
- 一个 Personal Access Token，勾选 `repo` + `workflow`

### 首次配置

```bash
bash publish/github_guide.sh
```

脚本会引导你粘贴 token（**输入不回显**，不经对话），存到 `~/.workbuddy/github_token.txt`（权限 600）。

### 日常发版

```bash
bash publish/github_push.sh
# Windows：双击 publish\一键发布.bat
```

流程：构建 → 提交 → push → GitHub Actions 自动部署 → 链接永久不变。

### ⚠️ 已知坑

| 坑 | 症状 | 解法 |
|---|---|---|
| Pages 部署模式冲突 | Actions 全 success，但线上返回 GitHub 的 **404 页面**（HTTP 200 但内容是 404） | 用 API 开 Pages 时必须 `build_type='workflow'`，不能用 `source:{branch}`（那是 legacy 模式，会从分支根目录发布，而本项目用 artifact 部署）。`github_auto_publish.js` 已内置检测与修正 |
| 仓库名拿不准 | 404 | 先列全部公开仓库：`GET /users/<user>/repos`。注意本项目仓库名是 `my-dev-nest.` —— **末尾的英文句点也是名字的一部分**，克隆地址是**两个点** |
| GitHub 连接时通时断 | `git push` 超时 | 用 `GIT_CURL_VERBOSE=1 git ls-remote <url>` 判断：TLS 成功 + 401 = 认证问题；超时 = 网络抖动，**先重试** |
| git 弹窗不可用 | `/dev/tty: No such device` | 必须用 token + 一次性 `http.extraheader` 的非交互方式（脚本已实现） |

---

## 七、常见开发任务

### 修改业务规则

1. 改 `assembly_calculator/engine.js`
2. 在对应 `test_rule*.js` 里补测试用例
3. `npm test` 全通过
4. `node publish/check_multi.js` 四项指标全 0
5. 逐行对比改动前后，确认无变差行
6. `npm run build && bash publish/github_push.sh`

### 新增导出列

同时改这**四处**，否则列会不一致：

1. `assembly_calculator/index.html` 的页面表格渲染
2. 同文件的 CSV 导出
3. 同文件的 XLSX 导出
4. `assembly_calculator/gen_test_report.js`

### 新增测试

在 `assembly_calculator/` 下新建 `test_xxx.js`，断言风格参考现有 4 个测试文件，
然后在 `package.json` 的 `scripts.test` 里追加（用 `&&` 串联，前一个失败即中断）。

### 打包给别人

```bash
node publish/package_migration.js
```

产出 `dist/migrate-pkg-<时间戳>.zip`，含源码 + 项目记忆 + 构建产物 + git 历史。

---

## 八、目录约定

| 目录 | 用途 | 入库 |
|---|---|---|
| `assembly_calculator/` | 核心源码 | ✅ |
| `config/` | 路径与配置中心 | ✅ |
| `publish/` | 构建与发布脚本 | ✅ |
| `samples/` | 自带脱敏样例 | ✅ |
| `.workbuddy/memory/` | **WorkBuddy 项目记忆** | ✅ |
| `site/` | 构建产物 | ❌ gitignore |
| `dist/` | 迁移包 | ❌ gitignore |
| `output/` | 脚本运行时输出 | ❌ gitignore |
| `.workbuddy/tmp/` | 临时文件 | ❌ gitignore |
| `node_modules/` | 依赖 | ❌ gitignore |
| `.env` | 本地配置（含路径/密钥） | ❌ gitignore |

---

## 九、代码风格约定

- 引擎代码用 `var` + ES5 语法（保证在老浏览器可用），业务脚本可用 ES6+
- 中文注释解释「为什么」而非「做了什么」
- ★ **`String.replace` 的替换串不能含 `$`** —— `$&` / `` $` `` / `$'` 是特殊模式，
  `` $` `` 会插入整个前缀导致字符串指数膨胀、进程 OOM 被杀（**无错误输出、exit 1**）。
  必须用函数形式：`html.replace(tag, function () { return rep; })`
- 新增/修改业务规则后，**必须同步更新** `.workbuddy/memory/MEMORY.md`
