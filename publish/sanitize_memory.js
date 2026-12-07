/**
 * 记忆文件脱敏：把本机 IP、机器特定路径泛化为占位符
 * 目的：交付到新电脑后，WorkBuddy 读到的记忆不应指向原机器的路径
 */
const fs = require('fs');
const path = require('path');

const MEM = path.resolve(__dirname, '..', '.workbuddy', 'memory');

const RULES = [
  // 本机内网 IP → 占位
  { re: /\b192\.168\.\d{1,3}\.\d{1,3}\b/g, to: '<本机IP>' },
  // WorkBuddy 安装目录（机器相关）
  { re: /F:\/0411\/WorkBuddy/g, to: '<WorkBuddy安装目录>' },
  { re: /F:\\0411\\WorkBuddy/g, to: '<WorkBuddy安装目录>' },
  // 业务模板目录（个人目录）
  { re: /E:\/1新建文件夹\/桌面/g, to: '<业务模板目录>' },
  { re: /E:\\1新建文件夹\\桌面/g, to: '<业务模板目录>' },
  { re: /F:\/下载/g, to: '<业务模板目录>' },
  { re: /F:\\下载/g, to: '<业务模板目录>' },
  // 项目绝对路径 → 项目根相对
  { re: /D:\/workbuddy\/分仓组装计算/g, to: '<项目目录>' },
  { re: /D:\\workbuddy\\分仓组装计算/g, to: '<项目目录>' }
];

let changed = 0;
for (const f of fs.readdirSync(MEM)) {
  if (!f.endsWith('.md')) continue;
  const p = path.join(MEM, f);
  let s = fs.readFileSync(p, 'utf8');
  const before = s;
  for (const r of RULES) s = s.replace(r.re, r.to);
  if (s !== before) {
    fs.writeFileSync(p, s, 'utf8');
    console.log('  已脱敏: ' + f);
    changed++;
  }
}
console.log('共处理 ' + changed + ' 个文件');
