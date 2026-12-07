/**
 * 零依赖静态文件服务器（局域网分享 / 本地预览用）
 *
 * 用法：node publish/serve_static.js [端口]
 * 默认服务 site/ 目录；可用 SITE_DIR 环境变量覆盖。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SITE = path.resolve(process.env.SITE_DIR || path.join(ROOT, 'site'));
const PORT = Number(process.argv[2] || process.env.PORT || 8899);
const HOST = process.env.HOST || '0.0.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

if (!fs.existsSync(SITE)) {
  console.error('站点目录不存在: ' + SITE);
  console.error('请先运行: node publish/build_gh.js');
  process.exit(1);
}

http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.join(SITE, p);
  // 防目录穿越
  if (!fp.startsWith(SITE)) { res.writeHead(403); return res.end('403'); }
  fs.readFile(fp, (err, data) => {
    if (err) {
      const fallback = path.join(SITE, '404.html');
      if (fs.existsSync(fallback)) {
        const b = fs.readFileSync(fallback);
        res.writeHead(404, { 'Content-Type': MIME['.html'], 'Content-Length': b.length });
        return res.end(b);
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 ' + p);
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream',
      'Content-Length': data.length
    });
    res.end(data);
  });
}).listen(PORT, HOST, () => {
  const nets = require('os').networkInterfaces();
  let ip = '';
  Object.keys(nets).forEach((k) => nets[k].forEach((n) => {
    if (n.family === 'IPv4' && !n.internal && !ip) ip = n.address;
  }));
  console.log('============================================');
  console.log(' 服务目录: ' + SITE);
  console.log(' 本机访问: http://127.0.0.1:' + PORT + '/');
  if (ip) console.log(' 局域网  : http://' + ip + ':' + PORT + '/');
  console.log(' 按 Ctrl+C 停止');
  console.log('============================================');
});
