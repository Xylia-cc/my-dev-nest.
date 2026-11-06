// 等待 Actions 完成 + 验证线上页面已更新
const https = require('https');
const fs = require('fs');

const TOKEN = fs.readFileSync(process.env.HOME + '/.workbuddy/github_token.txt', 'utf8').trim();
const PAGE = 'https://xylia-cc.github.io/my-dev-nest./';

function api(p) {
  return new Promise(function (res) {
    https.get('https://api.github.com' + p, {
      headers: { 'Authorization': 'Bearer ' + TOKEN, 'User-Agent': 'WorkBuddy', 'Accept': 'application/vnd.github+json' }
    }, function (r) {
      let d = ''; r.on('data', function (c) { d += c; });
      r.on('end', function () { let j = null; try { j = JSON.parse(d); } catch (e) { } res({ code: r.statusCode, j: j }); });
    }).on('error', function (e) { res({ code: 'ERR', j: { message: e.code } }); });
  });
}

function fetchPage() {
  return new Promise(function (res) {
    https.get(PAGE, { timeout: 25000, headers: { 'User-Agent': 'Mozilla/5.0' } }, function (r) {
      let d = ''; r.on('data', function (c) { d += c; });
      r.on('end', function () { res({ code: r.statusCode, body: d }); });
    }).on('error', function (e) { res({ code: 'ERR', body: e.message }); });
  });
}

(async function () {
  console.log('=== 等待 Actions ===');
  for (var i = 0; i < 40; i++) {
    var a = await api('/repos/Xylia-cc/my-dev-nest./actions/runs');
    var runs = (a.j && a.j.workflow_runs) || [];
    var latest = runs[0];
    if (latest) {
      console.log('  [' + i + '] ' + latest.name + ': ' + latest.status + '/' + (latest.conclusion || '-') +
        ' | head=' + (latest.head_commit ? latest.head_commit.message.split('\n')[0].substring(0, 40) : '?'));
      if (latest.status === 'completed') {
        console.log('  ★ 最新一次结论: ' + latest.conclusion);
        break;
      }
    } else {
      console.log('  [' + i + '] 暂无运行记录');
    }
    await new Promise(function (r) { setTimeout(r, 8000); });
  }

  console.log('\n=== 验证线上页面 ===');
  for (var k = 0; k < 5; k++) {
    var p = await fetchPage();
    var hasFix = p.body.indexOf('achievableSets') >= 0 || p.body.indexOf('needForSets') >= 0;
    console.log('  HTTP ' + p.code + ' | ' + p.body.length + ' bytes | 含新逻辑: ' + (hasFix ? 'YES ✓' : 'no'));
    if (hasFix) {
      console.log('  标题: ' + ((p.body.match(/<title>([^<]*)<\/title>/) || ['?', '?'])[1]));
      console.log('  上传控件: ' + (p.body.indexOf('excelFile') >= 0 ? 'OK' : '缺'));
      console.log('  引擎: ' + (p.body.indexOf('AssemblyEngine') >= 0 ? 'OK' : '缺'));
      console.log('  剩余库存列: ' + (p.body.indexOf('剩余库存') >= 0 ? 'OK' : '缺'));
      break;
    }
    await new Promise(function (r) { setTimeout(r, 15000); });
  }
})();
