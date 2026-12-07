# WORKBUDDY_GUIDE — 在新电脑用 WorkBuddy 继续开发

本文档写给**拿到这个交付包、在另一台 Windows 电脑上用 WorkBuddy 继续开发**的人。

---

## 一、3 步上手

### 第 1 步：解压

把 `供应链管理系统_V1.0_完整源码交付包.zip` 解压到一个**独立目录**。

推荐：`D:\workbuddy\分仓组装计算\`

> ⚠️ **不要**解压到别的项目目录里面 —— 本包带项目记忆文件，混在一起会导致记忆串味。

### 第 2 步：装依赖 + 验证

```bash
cd D:\workbuddy\分仓组装计算
npm install
npm test
npm run build
```

三个命令都通过，说明环境就绪。

### 第 3 步：让 WorkBuddy 接管

在 WorkBuddy 里**打开这个目录作为工作区**（不是打开某个文件）。

WorkBuddy 会自动加载 `.workbuddy/memory/` 下的项目记忆 —— 里面记着：

- 四条业务规则的完整定义与权威口径
- 关系类别分组机制
- 关系 1/2/3 三批次模型
- 引擎实现要点（Phase 1→4 的分配流程）
- **历史踩坑记录**（哪些改法是错的、不能回退）
- 部署与验证流程

**你不需要重新解释任何业务背景。** 直接说：

```
读一下项目记忆，告诉我这个系统在做什么
```

或：

```
跑一下回归测试，然后看看这个仓库有哪些待改进的地方
```

---

## 二、交付包里有什么

### 2.1 ★ 项目记忆（最重要）

```
.workbuddy/memory/
├── MEMORY.md          ← 权威口径汇总（业务规则/实现要点/踩坑记录）
├── 2026-09-15.md ~ 2026-12-07.md   ← 29 个历史工作日志
└── ...
```

**这是本交付包与普通源码包的核心区别。**

普通源码包只能让人「读懂代码」，这个包让 WorkBuddy「**懂这个项目**」——
知道哪些是刻意设计、哪些是历史 bug、哪些改法会让另一个地方崩掉。

> 例：MEMORY.md 里明确记着「替代件取备注、主件取 C 列」是**曾犯过的错误**，
> 以及「`rel1Sets` 忽略 0 容量组」是**错的**。没有这些，新人（和 AI）很容易改回去。

### 2.2 核心源码

```
assembly_calculator/engine.js      ★ 计算引擎（全部业务逻辑，1160 行，零依赖）
assembly_calculator/index.html     ★ 页面（单文件，含 UI 与导出）
assembly_calculator/test_*.js        4 个回归测试
config/paths.js                    ★ 路径与配置中心
```

### 2.3 构建与发布

```
publish/build_gh.js                构建（8 项自检）
publish/serve_static.js            零依赖静态服务器
publish/github_auto_publish.js     全自动发版
publish/github_push.sh / 一键发布.bat
publish/package_migration.js       再打迁移包
publish/zip_writer.js              纯 Node zip 写入器
```

### 2.4 CI/CD

```
.github/workflows/publish.yml    push main → 自动构建 → 部署 GitHub Pages
```

### 2.5 文档

| 文件 | 什么时候看 |
|---|---|
| `README.md` | 功能概览、快速开始 |
| `PROJECT_CONTEXT.md` | ★ 业务规则为什么这么定、系统架构 |
| `DEVELOPMENT.md` | ★ 开发命令、测试流程、发版流程、已知坑 |
| `DATABASE.md` | 数据结构（Excel 三表 → 引擎内部结构 → 输出四表） |
| `API.md` | 引擎三个函数的详细签名 |
| `CHANGELOG.md` | 改了什么、哪些是历史 bug |
| `交付清单.md` | 交付内容与验证记录 |
| `.env.example` | 环境变量模板 |

---

## 三、给 WorkBuddy 的常用指令

### 了解项目
```
读一下 .workbuddy/memory/MEMORY.md，告诉我这个系统的业务规则
这个引擎的 Phase 1 到 Phase 4 分别做什么？
```

### 日常开发
```
跑一下回归测试
跑一下多模板完整性检查
```

### 改业务规则
```
在引擎里加一条规则：<你的规则>
改完之后按 DEVELOPMENT.md 的流程做修复前后逐行对比
```

> ★ 提改引擎的需求时，**请务必让 WorkBuddy 做逐行对比**。
> 只看总量会掩盖「某一行变差」—— 历史上就是这么漏掉过一个 bug。

### 发版
```
发版
```
（会跑 `publish/github_push.sh`，push 后 Actions 自动部署，链接永久不变）

---

## 四、跨电脑注意事项

### 4.1 哪些是「跟着包走」的

| 项 | 说明 |
|---|---|
| 源码、配置、测试、文档 | ✅ 全在包内 |
| 项目记忆 | ✅ 全在包内（29 个文件） |
| 依赖版本 | ✅ `package-lock.json` 已锁定，`npm ci` 装出完全相同的版本 |
| 构建产物 | ✅ `site/` 已在包内（含离线单文件版，可直接用） |
| git 历史 | ✅ `repo.bundle`（20 个提交） |
| 脱敏样例模板 | ✅ `samples/样例模板.xlsx` |

### 4.2 哪些需要在新机重新弄

| 项 | 怎么做 |
|---|---|
| **业务模板** | 包内**没有**真实 BOM/需求/库存（含真实 SKU 与库存量，属业务数据）。请通过公司渠道单独获取 |
| **GitHub Token** | 包内**故意不含**。新机首次发版前：`bash publish/github_guide.sh`（输入不回显） |
| **`.env`** | 需要时从 `.env.example` 复制。主要是指定模板目录 |
| **node_modules** | `npm install` 重新安装 |

### 4.3 路径已全部改造

源码里**没有**写死的盘符、用户目录或本机 IP。原机上的这些硬编码已全部消除：

| 原状态 | 现状态 |
|---|---|
| `F:/下载/组装量计算模板(1).xlsx` | `config/paths.js` 统一解析（`samples/` → `.env` 的 `TEMPLATE_DIR` → `TEMPLATE_FILE`） |
| `E:/1新建文件夹/桌面/11.xlsx` | 同上 |
| `C:/Users/Administrator/.workbuddy/.../xlsx` | 改为标准 `require('xlsx')` |
| `D:/workbuddy/分仓组装计算/...`（输出路径） | 改为项目内 `output/` 目录 |
| 端口 8899 写死 | `PORT` 环境变量可配 |

**新机只要把模板丢进 `samples/`，或者建个 `.env` 指向模板目录，就能跑所有脚本。**

### 4.4 不需要的东西

本项目**没有**数据库、没有后端服务、没有 Docker、没有 MCP 依赖。
新机不需要装 Python（有更好，没有也能用 `serve_static.js`）。

---

## 五、验证新机环境

按顺序执行，全部应通过：

```bash
# 1. 依赖
npm install                    # 期望：added N packages

# 2. 回归测试
npm test                       # 期望：4 个测试文件全部 ✅ 全部通过

# 3. 构建
npm run build                  # 期望：8 项自检全 ✓，产物列表齐全

# 4. 完整性检查
node publish/check_multi.js    # 期望：样例模板 → 负剩余=0 脏行=0 组内混用=0 超扣=0

# 5. 浏览器验证
node publish/serve_static.js   # 打开 http://127.0.0.1:8899/
#   导入 samples/样例模板.xlsx → 点计算
#   期望：总组装 240；1000001 组装 100；1000004 组装 20

# 6. git 历史恢复（可选）
git clone repo.bundle 分仓组装计算
cd 分仓组装计算 && git remote set-url origin https://github.com/Xylia-cc/my-dev-nest..git
```

---

## 六、常见问题

| 现象 | 原因 | 解决 |
|---|---|---|
| 找不到模板文件 | 业务模板不在包内 | 放进 `samples/`，或建 `.env` 写 `TEMPLATE_DIR` |
| WorkBuddy 不知道项目背景 | 没打开目录作为工作区 | 在 WorkBuddy 里打开**目录**（不是单个文件） |
| `git push` 超时 | GitHub 网络抖动 | 先重试；用 `GIT_CURL_VERBOSE=1 git ls-remote <url>` 判断是认证问题还是网络问题 |
| 发版后线上是 404 页 | Pages 部署模式不对 | 必须 `build_type='workflow'`（脚本已内置修正逻辑） |
| 改了引擎但某行变差 | 没做逐行对比 | 见 `DEVELOPMENT.md`「逐行对比」一节 |
| npm install 很慢或失败 | 网络 | 可用 `npm ci`（严格按锁文件）；或配置国内镜像 |

---

## 七、交付边界说明

**包内不包含**：

- ❌ 真实业务数据（BOM / 需求 / 库存模板，含真实 SKU 编码、仓库编码、销量、库存量）
- ❌ 任何真实密码 / Token / API Key / 私钥
- ❌ `node_modules`、缓存、日志、临时目录
- ❌ 历史发布目录（`site-*/`、`publish-*/`）
- ❌ 引擎调试副本（`engine_debug*.js`）

**包内包含**：

- ✅ 全部业务源代码、前端页面、构建/发布/测试脚本
- ✅ 依赖定义与锁定文件（`package.json` + `package-lock.json`）
- ✅ 完整项目记忆（29 个文件）—— 新机 WorkBuddy 的知识来源
- ✅ CI/CD 工作流
- ✅ 构建产物（含离线单文件版）
- ✅ git 历史（`repo.bundle`，20 提交）
- ✅ 脱敏合成样例模板
- ✅ 完整交付文档集

---

## 八、一句话总结

> 这个包不只有代码，还有**代码背后的判断**。
> 拿到包的新 WorkBuddy 不用问你「这个替换组配比该取哪一列」，
> 因为答案已经写在记忆里，而且标明了「取反过一次，别再犯」。
