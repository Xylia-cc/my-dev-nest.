/**
 * 工作台页面验证（同步执行，不依赖 XHR / async —— 规避 headless 虚拟时间问题）
 * 用项目自带的 samples/样例模板.xlsx（22KB，内联 base64 无压力）
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.resolve(__dirname, '..');
const PORT = 8907;
const SITE = path.join(ROOT, 'site');
const TPL = path.join(ROOT, 'samples', '样例模板.xlsx');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
};

http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const fp = path.join(SITE, p);
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'Content-Length': data.length });
    res.end(data);
  });
}).listen(PORT, '127.0.0.1');

const b64 = fs.readFileSync(TPL).toString('base64');

const script = `
<script>
window.__L = [];
function L(x){ window.__L.push(x); }
window.addEventListener('error', function(e){ L('ERR: ' + e.message + ' @' + e.lineno); });
(function(){
  try{
    // ---------- 1) 引擎计算（同步，样例模板内联） ----------
    var bin = atob(${JSON.stringify(b64)});
    var buf = new Uint8Array(bin.length);
    for (var i=0;i<bin.length;i++) buf[i] = bin.charCodeAt(i);
    var wb = XLSX.read(buf, {type:'array'});
    var g = function(n){ return XLSX.utils.sheet_to_json(wb.Sheets[n], {header:1, defval:''}); };
    var res = AssemblyEngine.compute(g('BOM关系'), g('需求'), g('库存'), {capByDemand:true});
    L('引擎: 总组装=' + res.totals.assembled + ' 结果行=' + res.results.length + ' 明细=' + res.consumptionDetail.length);

    // ---------- 2) 模拟选文件 → 状态栏 ----------
    var inp = document.getElementById('excelFile');
    var dt = new DataTransfer();
    dt.items.add(new File([buf], '样例模板.xlsx', {type:'application/octet-stream'}));
    inp.files = dt.files;
    inp.dispatchEvent(new Event('change', {bubbles:true}));
    L('文件名显示=' + document.getElementById('excelName').textContent);
    L('状态栏=' + document.getElementById('statusBar').textContent.trim());

    // ---------- 3) 布局 ----------
    L('--- 布局 ---');
    L('grid列=' + getComputedStyle(document.querySelector('.app')).gridTemplateColumns);
    L('侧栏position=' + getComputedStyle(document.querySelector('.sidebar')).position);
    L('顶栏position=' + getComputedStyle(document.querySelector('.topbar')).position);
    L('顶栏高=' + Math.round(document.querySelector('.topbar').getBoundingClientRect().height) + 'px');
    L('KPI区在=' + !!document.getElementById('kpis'));
    L('结果区初始=' + (getComputedStyle(document.getElementById('resultPanel')).display==='none'?'HIDDEN ✓':'SHOWN ✗'));

    // ---------- 4) 规则区 ----------
    L('--- 计算规则（按当前引擎口径）---');
    var rules = document.querySelectorAll('.rule');
    L('规则条数=' + rules.length);
    for (var i=0;i<rules.length;i++){
      var rb = rules[i].querySelector('.rule-b');
      L('  ' + (i+1) + '. ' + rb.querySelector('b').textContent + ' → ' + rb.querySelector('p').textContent.replace(/\\s+/g,' ').trim().substring(0,52));
    }
    var chg = document.querySelector('.rule-chg');
    L('口径变更提示=' + (chg ? chg.textContent.replace(/\\s+/g,' ').trim() : '(无)'));
    L('★ 旧文案残留检查:');
    L('  含「供应商组先消耗」=' + (document.body.innerHTML.indexOf('供应商组先消耗')>=0?'是 ✗':'否 ✓'));
    L('  含「库存隔离互不抢占」=' + (document.body.innerHTML.indexOf('库存隔离互不抢占')>=0?'是 ✗':'否 ✓'));

    // ---------- 5) 数据源 Tab ----------
    L('--- 数据源 Tab ---');
    var stabs = document.querySelectorAll('.src-tab');
    L('Tab数=' + stabs.length + ' → ' + stabs[0].textContent.trim() + ' | ' + stabs[1].textContent.trim());
    stabs[1].click();
    L('点CSV: excel面板=' + (document.getElementById('paneExcel').classList.contains('on')?'on':'off') + ' csv面板=' + (document.getElementById('paneCsv').classList.contains('on')?'on':'off'));
    stabs[0].click();
    L('点Excel: excel面板=' + (document.getElementById('paneExcel').classList.contains('on')?'on':'off'));

    // ---------- 6) 结果 Tab ----------
    L('--- 结果 Tab ---');
    var rtabs = document.querySelectorAll('.rtab');
    L('Tab数=' + rtabs.length);
    for (var i=0;i<rtabs.length;i++) L('  ' + rtabs[i].textContent.replace(/\\s+/g,' ').trim());
    rtabs[1].click();
    var on = document.querySelectorAll('.rpane.on');
    L('切Tab2: 可见面板=' + on.length + ' → ' + (on[0]?on[0].id:'-'));
    rtabs[0].click();
    on = document.querySelectorAll('.rpane.on');
    L('切回Tab1: 可见面板=' + on.length + ' → ' + (on[0]?on[0].id:'-'));

    // ---------- 7) 真实渲染：触发 runCompute 的等价路径 ----------
    L('--- 渲染 ---');
    // 页面内部 render 是私有函数，通过点击计算按钮触发（async 但引擎本身同步）
    document.getElementById('btnCalc').click();
    setTimeout(function(){
      L('结果区=' + (getComputedStyle(document.getElementById('resultPanel')).display==='none'?'HIDDEN ✗':'SHOWN ✓'));
      var kpis = document.querySelectorAll('#kpis .kpi');
      L('KPI卡片数=' + kpis.length);
      for (var i=0;i<kpis.length;i++){
        L('  ' + kpis[i].querySelector('.kpi-l').textContent + ' = ' + kpis[i].querySelector('.kpi-v').textContent + '  (' + kpis[i].querySelector('.kpi-x').textContent + ')');
      }
      L('结果表行数=' + document.querySelectorAll('#resultTable tbody tr').length);
      L('明细表行数=' + document.querySelectorAll('#consDetailTable tbody tr').length);
      L('库存表行数=' + document.querySelectorAll('#consTable tbody tr').length);
      L('slot表行数=' + document.querySelectorAll('#slotTable tbody tr').length);
      L('Tab计数: 结果=' + document.getElementById('nResult').textContent + ' 明细=' + document.getElementById('nDetail').textContent + ' 库存=' + document.getElementById('nCons').textContent + ' slot=' + document.getElementById('nSlot').textContent);
      L('状态栏=' + document.getElementById('statusBar').textContent.trim());
      L('导出按钮: CSV=' + (document.getElementById('btnCsv').style.display==='none'?'隐藏 ✗':'显示 ✓') + ' XLSX=' + (document.getElementById('btnXlsx').style.display==='none'?'隐藏 ✗':'显示 ✓'));
      L('提示区=' + document.getElementById('warnBox').textContent.replace(/\\s+/g,' ').trim());
      // slot 表头是否含「剩余库存」
      var th = document.querySelectorAll('#slotTable thead th');
      var hasRemain = false;
      for (var i=0;i<th.length;i++) if (th[i].textContent.indexOf('剩余库存')>=0) hasRemain = true;
      L('slot表头含剩余库存=' + (hasRemain?'✓':'✗'));
      out();
    }, 500);
  }catch(e){ L('EXC: ' + e.message + ' | ' + (e.stack||'').substring(0,300)); out(); }

  function out(){
    var o = document.createElement('pre');
    o.id = 'TESTOUT';
    o.textContent = window.__L.join('\\n');
    document.body.appendChild(o);
  }
})();
</script>`;

const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
const i = html.lastIndexOf('</body>');
fs.writeFileSync(path.join(SITE, 'wb_test2.html'), html.slice(0, i) + script + '\n' + html.slice(i), 'utf8');

setTimeout(() => {
  console.log('服务已启动: http://127.0.0.1:' + PORT + '/wb_test2.html');
}, 800);
