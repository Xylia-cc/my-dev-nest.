/**
 * 等待 GitHub Actions 部署完成并验证线上产物
 */
const https = require('https');
const fs = require('fs');
const path = require('path');

const TOKEN = fs.readFileSync(path.join(process.env.HOME, '.workbuddy', 'github_token.txt'), 'utf8').trim();
const REPO = 'Xylia-cc/my-dev-nest.';
const URL = 'https://xylia-cc.github.io/my-dev-nest./';

function api(p) {
  return new Promise(res => {
    https.get('https://api.github.com' + p, {
      headers: {
        'Authorization': 'Bearer ' + TOKEN,
        'User-Agent': 'WorkBuddy',
        'Accept': 'application/vnd.github+json'
      }
    }, r => {
      let d = '';
      r.on('data', c => d += c);
      r.on('end', () => { let j = null; try { j = JSON.parse(d); } catch (e) {} res({ code: r.statusCode, j: j }); });
    }).on('error', e => res({ code: 'ERR', j: { message: e.code } }));
  });
}

function fetchPage() {
  return new Promise(res => {
    https.get(URL, { headers: { 'User-Agent': 'Mozilla/5.0' } }, r => {
      let d = '';
      r.on('data', c => d += c);
      r.on('end', () => res({ code: r.statusCode, body: d }));
    }).on('error', e => res({ code: 'ERR', body: e.message }));
  });
}

(async function () {
  console.log('=== 等待 Actions 部署 ===');
  let done = false;
  for (let i = 0; i < 40 && !done; i++) {
    const runs = await api('/repos/' + REPO + '/actions/runs?per_page=3');
    const list = (runs.j && runs.j.workflow_runs) || [];
    const mine = list.filter(r => r.head_branch === 'main');
    if (mine.length) {
      const r = mine[0];
      const st = r.status + '/' + (r.conclusion || '-');
      console.log('  [' + new Date().toISOString().slice(11, 19) + '] ' + r.name + ' → ' + st +
        ' (' + r.head_sha.slice(0, 7) + ')');
      if (r.status === 'completed' && r.conclusion === 'success') done = true;
      if (r.status === 'completed' && r.conclusion !== 'success') {
        console.log('  ❌ 部署失败: ' + r.conclusion);
        process.exit(1);
      }
    }
    if (!done) await new Promise(r => setTimeout(r, 8000));
  }
  if (!done) { console.log('  ⚠️ 等待超时'); }

  console.log('\n=== 验证线上产物 ===');
  const page = await fetchPage();
  console.log('  页面 HTTP=' + page.code + ' bytes=' + (page.body || '').length);
  const eng = await api('/repos/' + REPO + '/contents/site/engine.js');
  // 直接抓线上 engine.js
  await new Promise(res => {
    https.get(URL + 'engine.js', { headers: { 'User-Agent': 'Mozilla/5.0' } }, r => {
      let d = '';
      r.on('data', c => d += c);
      r.on('end', () => {
        console.log('  engine.js HTTP=' + r.statusCode + ' bytes=' + d.length);
        console.log('  含新逻辑（单批次 processBatch(ilist)）: ' +
          (d.indexOf('processBatch(ilist)') >= 0 ? '✅' : '❌'));
        console.log('  含旧逻辑（supplierInsts 先跑）: ' +
          (d.indexOf('supplierInsts') >= 0 ? '❌ 仍存在' : '✅ 已删除'));
        console.log('  含 salesByWhCat（按类别存销量）: ' +
          (d.indexOf('salesByWhCat') >= 0 ? '✅' : '❌'));
        console.log('  含 supplierAssembled（应已删除）: ' +
          (d.indexOf('supplierAssembled') >= 0 ? '❌ 仍存在' : '✅ 已删除'));
        res();
      });
    }).on('error', () => res());
  });
})();
