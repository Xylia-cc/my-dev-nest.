/**
 * 项目路径与配置中心（零依赖）
 *
 * 目的：消除源码里写死的盘符 / 用户目录 / 本机路径，
 *       让同一份代码能在任意 Windows 电脑上直接跑。
 *
 * 优先级：
 *   1. 环境变量（可写进 .env，由本模块自动加载）
 *   2. 项目内相对路径（samples/ 目录等，跨机天然可用）
 *   3. 兜底默认值
 *
 * 用法：
 *   const cfg = require('../config/paths.js');
 *   const wb = XLSX.readFile(cfg.template('组装量计算模板-261207.xlsx'));
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

// ---------- 自动加载 .env（不引第三方 dotenv） ----------
(function loadEnv() {
  const envFile = path.join(ROOT, '.env');
  if (!fs.existsSync(envFile)) return;
  try {
    const txt = fs.readFileSync(envFile, 'utf8');
    txt.split(/\r?\n/).forEach((line) => {
      const s = line.trim();
      if (!s || s.startsWith('#')) return;
      const i = s.indexOf('=');
      if (i <= 0) return;
      const k = s.slice(0, i).trim();
      let v = s.slice(i + 1).trim();
      // 去掉可能的引号
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (process.env[k] === undefined) process.env[k] = v;
    });
  } catch (e) { /* .env 解析失败不应阻断运行 */ }
})();

function env(key, fallback) {
  const v = process.env[key];
  return (v === undefined || v === '') ? fallback : v;
}

/** 模板搜索目录（按顺序） */
const TEMPLATE_DIRS = [
  env('TEMPLATE_DIR', ''),
  path.join(ROOT, 'samples'),
  path.join(ROOT, 'assembly_calculator', 'sample_files')
].filter(Boolean).map((p) => path.resolve(p));

/**
 * 定位一个 Excel 模板文件。
 * @param {string} name 文件名（可带或不带扩展名）
 * @returns {string|null} 绝对路径；找不到返回 null
 */
function findTemplate(name) {
  const candidates = [];
  const withExt = /\.xlsx$/i.test(name) ? name : name + '.xlsx';
  for (const dir of TEMPLATE_DIRS) {
    candidates.push(path.join(dir, withExt));
    candidates.push(path.join(dir, name));
  }
  // 环境变量指定的单个文件
  if (process.env.TEMPLATE_FILE) candidates.unshift(path.resolve(process.env.TEMPLATE_FILE));

  for (const c of candidates) {
    try { if (fs.existsSync(c) && fs.statSync(c).isFile()) return c; } catch (e) { /* ignore */ }
  }
  // 宽松匹配：目录下按文件名包含关系找
  for (const dir of TEMPLATE_DIRS) {
    try {
      const hit = fs.readdirSync(dir).find((f) => f.includes(name.replace(/\.xlsx$/i, '')));
      if (hit) return path.join(dir, hit);
    } catch (e) { /* ignore */ }
  }
  return null;
}

/**
 * 取模板路径；找不到时给出可操作的报错而不是崩溃。
 * @param {string} name
 * @param {string} purpose 用途说明（写进错误提示）
 */
function template(name, purpose) {
  const p = findTemplate(name);
  if (p) return p;
  const where = TEMPLATE_DIRS.map((d) => '  - ' + d).join('\n');
  throw new Error(
    '找不到模板文件: ' + name +
    (purpose ? '\n用途: ' + purpose : '') +
    '\n\n请任选一种方式提供：\n' +
    '  1) 把文件放到项目 samples/ 目录（推荐，跨机通用）\n' +
    '  2) 在项目根目录建 .env，写入：\n' +
    '       TEMPLATE_DIR=E:/你的模板目录\n' +
    '     或 TEMPLATE_FILE=E:/你的模板目录/' + name + '\n' +
    '  当前已搜索：\n' + where
  );
}

/** 项目内输出目录（保证写在自己身上，不污染用户目录） */
function outDir(sub) {
  const d = path.join(ROOT, 'output', sub || '');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function outPath(name, sub) {
  return path.join(outDir(sub), name);
}

module.exports = {
  ROOT,
  TEMPLATE_DIRS,
  env,
  findTemplate,
  template,
  outDir,
  outPath
};
