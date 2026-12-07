# 2026-12-07 跨电脑迁移包

## 需求
用户要求「把系统代码打包，另一台电脑的 WorkBuddy 上可以读取」。

**关键理解**：不只是要源码，还要让**新机的 WorkBuddy 能读懂这个项目** —— 即 `.workbuddy/memory/` 项目记忆必须进包，新机打开工作区后 WorkBuddy 自动加载，无需重新交代业务规则。

## 产出
`dist/migrate-pkg-<时间戳>.zip`（约 2.33 MB，76 个文件），由 `publish/package_migration.js` 构建。

**包内结构**：
| 内容 | 来源 |
|---|---|
| `assembly_calculator/` `publish/` `.github/` `package.json` `README.md` | `git ls-files` + `git show HEAD:<path>` 逐个读 |
| `.workbuddy/memory/`（28 个文件） | 同上 ★ 新机 WorkBuddy 的知识来源 |
| `site/`（6 个产物，含离线单文件版） | 复制构建产物 |
| `repo.bundle`（919 KB） | `git bundle create --all`，保留 20 个提交历史 |
| `迁移指南.md` | 脚本生成，含 3 步操作说明 |

**排除**：node_modules、`.workbuddy/tmp`（54 MB）、历史 `site-*/publish-*/dist/`、`engine_debug*.js` 调试副本、GitHub token。

## ★ 两个编码坑（都实测踩过并修复）
1. **`git archive --format=tar | tar -xf -` 会毁掉中文文件名**
   bsdtar 按本地 CP936 解码 tar 里的 UTF-8 名字，`一键发布.bat` → `涓€閿甯_bat`，
   **在磁盘阶段就坏了**，后续任何 zip 方式都只会固化这个错名。
   → 改用 `git ls-files` + `git show`，文件名全程由 Node 的 UTF-8 处理。
2. **`tar -a -c -f x.zip` 转 zip 会二次降级编码**
   → 改用自研 `publish/zip_writer.js`（纯 Node，无第三方依赖）：deflate + CRC32 + **通用位标记 bit11 (0x0800) = UTF-8 文件名**。
   ⚠️ 坑：`cdh.writeUInt32LE(0o100644 << 16, 38)` 会 `ERR_OUT_OF_RANGE`（超出有符号 32 位）→ 必须 `((0o100644 << 16) >>> 0)`。
3. 参考对比：`git archive --format=zip` 直出 zip 的中文名是**正常**的（可作为备选方案）。

## 验证（真实解压到干净目录跑通）
```
解压 → git clone repo.bundle → main 分支 / 20 提交 → npm install(9 包)
     → npm test ✅ 全部通过 → node publish/build_gh.js 8 项自检全过
     → 引擎计算 4622 / 2113 / 1310  ← 与原机完全一致
```
中文名 `一键发布.bat`、`凭据配置说明.md`、`迁移指南.md`、`分仓组装量计算器-离线版.html` 解压后全部正常。

## 新机操作（3 步）
1. 解压到**独立目录**（不要塞进别的项目里，避免记忆串味）
2. WorkBuddy 打开该目录 → 自动读 `.workbuddy/memory/MEMORY.md` → 直接说「读一下项目记忆」即可
3. 需继续开发：`git clone repo.bundle 分仓组装计算` + `git remote set-url origin https://github.com/Xylia-cc/my-dev-nest..git`

发版链接永久不变：`https://xylia-cc.github.io/my-dev-nest./`
（token **故意不打包**，新机用 `bash publish/github_guide.sh` 重新生成）

## 顺带
- **MEMORY.md 已精简**：17.7 KB → 14.2 KB（合并重复条目、压缩 Bug 记录，保留全部权威口径），解决注入截断。

## 附：本次用到的环境坑
- **Node 读不了 `E:/1新建文件夹/桌面/分仓-组装/*.xlsx`**（长中文路径），但 `ls` 可以 → 用 Node `fs.readdirSync` + `copyFileSync` 复制到短路径再用。
- 模板文件名是 `组装量计算模板-261207.xlsx`（**有连字符**），之前误写成 `组装量计算模板261207.xlsx`（无连字符）→ ENOENT。
- Python `http.server` 在 Git Bash 下 `--dump-dom` 抓不到大文件 → 改用自写 `serve_tmp.js`（Node 静态服务器，带 MIME 与 Content-Length）。
