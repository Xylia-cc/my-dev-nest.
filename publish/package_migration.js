/**
 * 跨电脑迁移包构建器
 * 产出：dist/migrate-pkg-<时间戳>.zip
 *
 * 包含：
 *   1. git archive HEAD  —— 已跟踪的源码 + .workbuddy/memory 项目记忆（新机 WorkBuddy 可直接读取）
 *   2. site/             —— 已构建产物（离线单文件版 + 页面），新机可直接双击使用
 *   3. repo.bundle       —— git 历史单文件，新机可 git clone 恢复完整仓库
 *   4. 迁移指南.md        —— 新机操作说明
 * 排除：node_modules / .workbuddy/tmp / 历史发布目录 / engine_debug* 调试副本
 *
 * ★ zip 编码：使用 publish/zip_writer.js（纯 Node，UTF-8 文件名标志位 bit11），
 *   避免 `tar -a` 转换链路把中文文件名降级成乱码。
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { zipDir } = require('./zip_writer');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'dist');

// ---------- 时间戳（用系统命令取，避免沙箱对 Date 的限制）----------
const stamp = execFileSync('node', ['-e', 'console.log(new Date().toISOString().replace(/[-:T]/g,"").slice(0,14))'], {
  encoding: 'utf8'
}).trim();
const PKG_NAME = 'migrate-pkg-' + stamp;
const STAGE = path.join(OUT_DIR, PKG_NAME);
const ZIP = path.join(OUT_DIR, PKG_NAME + '.zip');

function log(s) { console.log('  ' + s); }

function copyDir(src, dst, filter) {
  if (!fs.existsSync(src)) return 0;
  fs.mkdirSync(dst, { recursive: true });
  let n = 0;
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) { n += copyDir(s, d, filter); continue; }
    if (filter && !filter(e.name, s)) continue;
    fs.copyFileSync(s, d);
    n++;
  }
  return n;
}

console.log('=== 构建迁移包 ===');
console.log('  阶段目录: ' + STAGE);
fs.mkdirSync(STAGE, { recursive: true });

// ---------- 1. 取已跟踪文件 ----------
// ★ 注意：不要用 `git archive --format=tar | tar -xf -` —— bsdtar 会按本地 CP936
//   解码 tar 里的 UTF-8 文件名，导致中文名在磁盘上就变成乱码
//   （实测 `一键发布.bat` → `涓€閿甯_bat`，且后续 zip 只会固化这个错名）。
//   改为 `git ls-files` + `git show` 逐个读取，文件名全程由 Node 的 UTF-8 处理。
console.log('\n[1/5] 导出已跟踪文件 (git ls-files + git show)');
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'buffer', maxBuffer: 32 * 1024 * 1024 })
  .toString('utf8').split('\0').filter(Boolean);
let fileN = 0;
for (const rel of tracked) {
  const abs = path.join(STAGE, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const buf = execFileSync('git', ['show', 'HEAD:' + rel], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
  fs.writeFileSync(abs, buf);
  fileN++;
}
log(fileN + ' 个文件（源码 + .workbuddy/memory）');

// ---------- 2. site/ 构建产物 ----------
console.log('\n[2/5] 复制构建产物 site/');
const siteN = copyDir(path.join(ROOT, 'site'), path.join(STAGE, 'site'));
log(siteN + ' 个文件');

// ---------- 3. git bundle：保留完整历史 ----------
console.log('\n[3/5] 生成 git bundle（保留提交历史）');
execFileSync('git', ['bundle', 'create', path.join(STAGE, 'repo.bundle'), '--all'], { cwd: ROOT, stdio: 'inherit' });
log('repo.bundle = ' + (fs.statSync(path.join(STAGE, 'repo.bundle')).size / 1024).toFixed(0) + ' KB');

// ---------- 4. 迁移指南 ----------
console.log('\n[4/5] 编写迁移指南');
const guide = `# 分仓组装量计算器 — 迁移指南

本压缩包用于把整个项目迁移到**另一台电脑的 WorkBuddy**。

## 一、包内内容

| 路径 | 说明 |
|---|---|
| \`assembly_calculator/\` | **核心源码**。\`engine.js\` 是计算引擎，\`index.html\` 是页面，另有 4 个回归测试 |
| \`publish/\` | 构建与发布脚本（\`build_gh.js\` 构建、\`github_auto_publish.js\` 自动发版、\`一键发布.bat\`） |
| \`.github/workflows/publish.yml\` | GitHub Actions：push 到 main 即自动部署到 Pages |
| \`.workbuddy/memory/\` | **★ 项目记忆**。新电脑的 WorkBuddy 打开此文件夹后会自动读取这些文件，立刻掌握业务规则与历史决策 |
| \`site/\` | 已构建产物，含**离线单文件版**（双击即用、零依赖） |
| \`repo.bundle\` | git 历史单文件，可恢复完整仓库 |
| \`迁移指南.md\` | 本文件 |

## 二、在新电脑上使用（3 步）

### 第 1 步：解压
把 zip 解压到一个**独立目录**，例如 \`D:\\workbuddy\\分仓组装计算\`。

> ⚠️ 不要解压到其他项目目录里面，避免记忆文件串味。
> ⚠️ 用 Windows 资源管理器或 7-Zip 解压（zip 内文件名已按 UTF-8 存储，中文名正常）。

### 第 2 步：让 WorkBuddy 接管
在 WorkBuddy 中打开上一步的目录作为工作区。WorkBuddy 会自动读取 \`.workbuddy/memory/MEMORY.md\`
（含四条业务规则、关系1/2/3 口径、共享料分配修复记录等），无需重新交代背景。

可直接对 WorkBuddy 说：
- 「读一下项目记忆，告诉我这个系统是干什么的」
- 「跑一下回归测试」
- 「发版」（见下）

### 第 3 步（可选）：恢复 git 历史
如果需要在新机继续提交与发版：

\`\`\`bash
cd <解压目录>
git clone repo.bundle 分仓组装计算
cd 分仓组装计算
git remote set-url origin https://github.com/Xylia-cc/my-dev-nest..git
npm install
npm test
\`\`\`

> 注意：\`git clone repo.bundle\` 会在**当前目录下**新建一个 \`分仓组装计算\` 子目录。
> 如果希望代码就直接在解压目录里，可以改用：
> \`git init && git remote add bundle repo.bundle && git fetch bundle main && git checkout main\`

## 三、发版（链接永久不变）

线上地址：**https://xylia-cc.github.io/my-dev-nest./**

\`\`\`bash
bash publish/github_push.sh          # Linux/macOS/Git Bash
# 或 Windows：双击 publish\\一键发布.bat
\`\`\`

**前提**：需要 GitHub Personal Access Token（勾选 \`repo\` + \`workflow\`）。
新机首次发版前先准备：

\`\`\`bash
bash publish/github_guide.sh          # 交互输入 token，隐藏回显
\`\`\`

token 存放在 \`~/.workbuddy/github_token.txt\`（权限 600，**不在仓库内**）。
> 本包**故意不包含** token。旧 token 已在对话中明文出现过，建议在新机重新生成一个。

## 四、只想用、不想开发？

直接打开 \`site/分仓组装量计算器-离线版.html\`（约 977KB）：
- 零外部依赖，不联网也能跑
- 双击即开，可直接微信发给同事
- 功能与线上版完全一致

## 五、验证新机环境是否正常

\`\`\`bash
npm install        # 装 xlsx 依赖
npm test           # 4 个回归测试，应全部通过
node publish/build_gh.js   # 构建，8 项自检应全过
\`\`\`

三个命令都通过，说明新机环境完全就绪。

## 六、注意事项

1. **BOM 表不带仓库列**（父件级，全仓共用）；需求表带仓库列。
2. **引擎结果是唯一权威口径**，与人工参考文件冲突时以引擎为准。
3. 引擎改动后**必须做「修复前 vs 修复后逐行对比」**（\`git show HEAD:...engine.js\`），只看总量会掩盖某一行变差。
4. \`publish/xlsx.full.min.js\` 是本地库副本，\`build_gh.js\` 实际从 \`node_modules\` 取。
5. 本次迁移的模板样例：\`组装量计算模板-261207.xlsx\`（在原机桌面 \`分仓-组装\` 目录，**不含在包内**，属业务数据）。

---
生成时间：${stamp}
`;
fs.writeFileSync(path.join(STAGE, '迁移指南.md'), guide, 'utf8');
log('迁移指南.md 已生成');

// ---------- 5. 打包（纯 Node zip writer，UTF-8 文件名）----------
console.log('\n[5/5] 压缩为 zip（UTF-8 文件名标志位）');
const n = zipDir(STAGE, ZIP, PKG_NAME);
const zSize = (fs.statSync(ZIP).size / 1024 / 1024).toFixed(2);

console.log('\n============================================');
console.log(' ✅ 迁移包已生成');
console.log('');
console.log(' 压缩包: ' + ZIP);
console.log(' 体积  : ' + zSize + ' MB');
console.log(' 文件数: ' + n);
console.log(' 阶段目录（可删）: ' + STAGE);
console.log('============================================');
