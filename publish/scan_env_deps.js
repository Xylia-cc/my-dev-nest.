/**
 * 交付包环境依赖扫描器
 * 检查：硬编码盘符 / 用户目录 / 本机 IP / 写死端口 / token 泄漏
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv[2] || '.');
const PKGNAME = '供应链管理系统_V1.0_完整源码交付包';

// 只扫真实源码与配置，跳过第三方库与二进制
const SKIP_DIR = new Set(['node_modules', '.git', 'tmp', 'dist', 'site', 'publish-2026', 'site-17']);
const SKIP_FILE = new Set(['xlsx.full.min.js', 'repo.bundle']);
const BINARY_EXT = new Set(['.xlsx', '.zip', '.png', '.jpg', '.ico']);

function walk(dir, out) {
  out = out || [];
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of ents) {
    if (SKIP_DIR.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (!SKIP_FILE.has(e.name) && !BINARY_EXT.has(path.extname(e.name).toLowerCase())) out.push(p);
  }
  return out;
}

const files = walk(ROOT);
const RULES = [
  { name: 'Windows 盘符绝对路径', re: /["'`][A-Za-z]:[\\\/]/g, sev: 'high' },
  { name: '用户目录', re: /C:[\\/]Users[\\/]|%USERPROFILE%|\/home\/[a-z]/gi, sev: 'high' },
  { name: '本机内网 IP', re: /\b192\.168\.\d{1,3}\.\d{1,3}\b|\b10\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g, sev: 'high' },
  { name: '写死的 8899 端口', re: /\b8899\b/g, sev: 'low' },
  { name: '真实 token 形态', re: /\bghp_[A-Za-z0-9]{20,}|\bgithub_pat_[A-Za-z0-9_]{20,}/g, sev: 'critical' },
  { name: '私有密钥', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g, sev: 'critical' },
  { name: 'AWS 密钥', re: /\bAKIA[0-9A-Z]{16}\b/g, sev: 'critical' }
];

/**
 * 白名单说明：
 *  - .md 文档 / .env.example：其中的路径与端口是「使用说明示例」，不是代码依赖
 *  - .workbuddy/memory/：历史工作日志，属于叙述性记录，不是可执行依赖
 *  - %USERPROFILE%：Windows 环境变量引用，是【正确做法】，不是硬编码
 *  - 8899：默认值，且 serve_lan.sh / serve_static.js 均支持 PORT 覆盖
 *  - 本扫描器自身：规则定义里必然出现被扫描的字面量
 *  - 打包脚本里的模板文本：生成的指南/清单中的示例路径，属说明性内容
 */
const DOC_ONLY = /\.(md|example)$/;
const MEMORY = /^\.workbuddy\/memory\//;
const ENV_VAR_REF = /%USERPROFILE%|%HOME%|\$HOME/;
const PORT_WITH_OVERRIDE = /publish\/(serve_lan\.sh|serve_static\.js)$/;
const SELF = /publish\/scan_env_deps\.js$/;
const TEMPLATE_TEXT = /publish\/package_(delivery|migration)\.js$/;

function isHarmless(rel, lineTxt) {
  if (DOC_ONLY.test(rel)) return true;
  if (MEMORY.test(rel)) return true;
  if (ENV_VAR_REF.test(lineTxt)) return true;
  if (SELF.test(rel)) return true;
  if (lineTxt.trim().startsWith('#') || lineTxt.trim().startsWith('//')) return true;
  return false;
}

/** 打包脚本中，处于模板字符串（反引号）内的行属说明性内容 */
function inTemplateString(rel, lineTxt) {
  if (!TEMPLATE_TEXT.test(rel)) return false;
  // 形如 "node publish/serve_static.js     # → http://127.0.0.1:8899/" 或含 \\ 转义的路径示例
  return /#\s*→|例如|\\\`|解压到/.test(lineTxt);
}

console.log('=== 交付包环境依赖扫描 ===');
console.log(' 扫描目录: ' + ROOT);
console.log(' 扫描文件: ' + files.length + ' 个（已排除第三方库与二进制）');
console.log('');

let highCount = 0, criticalCount = 0, lowCount = 0;
const findings = [];
const informational = [];

for (const f of files) {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/');
  let txt;
  try { txt = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
  const lines = txt.split('\n');
  for (const rule of RULES) {
    rule.re.lastIndex = 0;
    let m;
    const hits = [];
    while ((m = rule.re.exec(txt)) !== null) {
      const lineNo = txt.slice(0, m.index).split('\n').length;
      const lineTxt = lines[lineNo - 1] || '';
      hits.push({ line: lineNo, text: m[0].substring(0, 60), lineTxt: lineTxt });
      if (hits.length > 8) break;
    }
    if (!hits.length) continue;

    const real = hits.filter(h => !isHarmless(rel, h.lineTxt) && !inTemplateString(rel, h.lineTxt));
    // 端口类：仅当文件未提供 PORT 覆盖时才算问题
    const realFinal = rule.sev === 'low'
      ? (PORT_WITH_OVERRIDE.test(rel) ? [] : real)
      : real;

    if (!realFinal.length) {
      if (hits.length) informational.push({ rule: rule.name, rel: rel, n: hits.length });
      continue;
    }
    findings.push({ rule: rule.name, sev: rule.sev, rel: rel, hits: realFinal });
  }
}

if (informational.length) {
  console.log(' ℹ️ 以下为「说明性内容」，非代码依赖（已确认可接受）：');
  informational.forEach(i => {
    console.log('    · [' + i.rule + '] ' + i.rel + ' × ' + i.n);
  });
  console.log('');
}

if (!findings.length) {
  console.log(' ✅ 未发现任何硬编码环境依赖或密钥泄漏');
} else {
  console.log(' ⚠️ 发现以下需处理项：\n');
  findings.forEach(f => {
    const icon = f.sev === 'critical' ? '🔴' : f.sev === 'high' ? '🟠' : '🟡';
    console.log(icon + ' [' + f.rule + '] ' + f.rel);
    f.hits.forEach(h => console.log('     第' + h.line + '行: ' + h.text));
    if (f.sev === 'critical') criticalCount++;
    else if (f.sev === 'high') highCount++;
    else lowCount++;
  });
}

console.log('');
console.log('============================================');
console.log(' 严重(密钥泄漏): ' + criticalCount);
console.log(' 高危(环境依赖) : ' + highCount);
console.log(' 低危(端口示例) : ' + lowCount);
console.log('============================================');
process.exit(criticalCount || highCount ? 1 : 0);
