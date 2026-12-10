// 验证「原布局 + 新文案」版本：布局结构 + 规则文案 + 计算功能
const fs = require('fs');
const path = require('path');
const http = require('http');

const SRC = path.join(__dirname, '..', 'assembly_calculator');
const OUT = path.join(__dirname, '..', 'site');
const PORT = 8912;

let html = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');

const probe = `
<script>
window.__L = [];
function L(x){ window.__L.push(x); }
window.addEventListener('load', function(){
  setTimeout(function(){
    try{
      // ---- 布局检查：原布局特征 ----
      L('布局: header=' + (document.querySelector('header h1') ? '有' : '无'));
      L('布局: 三个panel=' + document.querySelectorAll('.panel').length);
      L('布局: rules-compact=' + document.querySelectorAll('.rules-compact').length);
      L('布局: 无工作台侧栏=' + (document.querySelector('.sidebar,.workbench') ? '有(异常)' : '无'));
      L('布局: 无KPI卡片=' + (document.querySelector('.kpi') ? '有(异常)' : '无'));
      L('布局: 无Tab按钮=' + (document.querySelectorAll('.tabbtn,.tab-btn').length) );
      L('布局: 无状态栏=' + (document.getElementById('statusBar') ? '有(异常)' : '无'));
      // 结果区默认隐藏
      var rp = document.getElementById('resultPanel');
      L('结果区默认=' + (getComputedStyle(rp).display === 'none' ? '隐藏' : '显示(异常)'));
      // ---- 规则区文案 ----
      var spans = document.querySelectorAll('.rules-compact span');
      L('规则条数=' + spans.length);
      for (var i=0;i<spans.length;i++){
        var t = spans[i].textContent.replace(/\\s+/g,' ').trim();
        L('  规则' + (i+1) + ': ' + t);
      }
      var chg = document.querySelector('.note.mt');
      L('变更提示: ' + (chg ? chg.textContent.replace(/\\s+/g,' ').trim() : '无'));
      // ---- 旧文案检查 ----
      var body = document.body.innerText;
      ['供应商组先消耗','库存隔离互不抢占','分组隔离','共用池','C列','互斥消耗'].forEach(function(k){
        L('旧词[' + k + ']=' + (body.indexOf(k) >= 0 ? '存在(异常)' : '无'));
      });
      // ---- 计算功能 ----
      var xhr = new XMLHttpRequest();
      xhr.open('GET','tpl10.xlsx',true);
      xhr.responseType='arraybuffer';
      xhr.onload=function(){
        try{
          var wb = XLSX.read(new Uint8Array(xhr.response),{type:'array'});
          var g = function(n){return XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:''});};
          var res = AssemblyEngine.compute(g('BOM关系'),g('需求'),g('库存'),{capByDemand:true});
          L('计算: 总组装=' + res.totals.assembled + ' 结果行=' + res.results.length + ' 明细=' + res.consumptionDetail.length);
          L('计算基准: 7631 / 1424 / 2632');
          // 走真实交互路径：设置文件输入 + 点击计算按钮
          try{
            var f = new File([new Uint8Array(xhr.response)], 't.xlsx', {type:'application/octet-stream'});
            var inp = document.getElementById('excelFile');
            var dt = new DataTransfer();
            dt.items.add(f);
            inp.files = dt.files;
            inp.dispatchEvent(new Event('change',{bubbles:true}));
            L('已注入文件');
            document.getElementById('btnCalc').click();
            L('已点击计算');
          }catch(e){ L('交互注入异常: ' + e.message); }
        }catch(e){ L('计算异常: ' + e.message); }
        // 延后检查表格（btnCalc 的 async handler 需时间）
        setTimeout(function(){
          L('表: 结果=' + document.querySelectorAll('#resultTable tr').length +
            ' 消耗明细=' + document.querySelectorAll('#consDetailTable tr').length +
            ' 库存=' + document.querySelectorAll('#consTable tr').length +
            ' slot=' + document.querySelectorAll('#slotTable tr').length);
          L('结果区=' + (getComputedStyle(document.getElementById('resultPanel')).display==='none'?'隐藏':'显示'));
          L('统计条=' + document.getElementById('totbar').textContent.replace(/\s+/g,' ').substring(0,90));
          var o = document.createElement('pre');
          o.id = 'TESTOUT';
          o.textContent = window.__L.join('\\n');
          document.body.appendChild(o);
        }, 4000);
      };
      xhr.onerror=function(){ L('XHR 失败'); var o2=document.createElement('pre');o2.id='TESTOUT';o2.textContent=window.__L.join('\\n');document.body.appendChild(o2); };
      xhr.send();
    }catch(e){
      var o3 = document.createElement('pre');
      o3.id='TESTOUT';
      o3.textContent = window.__L.join('\\n') + '\\nEXC: ' + e.message;
      document.body.appendChild(o3);
    }
  }, 1200);
});
</script>`;

const i = html.lastIndexOf('</body>');
html = html.slice(0, i) + probe + '\n' + html.slice(i);
fs.writeFileSync(path.join(OUT, 'orig_test.html'), html, 'utf8');

// 复制模板到 site/
const tplSrc = path.join(__dirname, '..', '.workbuddy', 'tmp', 'tpl10.xlsx');
if (fs.existsSync(tplSrc)) fs.copyFileSync(tplSrc, path.join(OUT, 'tpl10.xlsx'));

// 启动静态服务
const mime = { '.html':'text/html; charset=utf-8', '.js':'application/javascript', '.css':'text/css', '.xlsx':'application/octet-stream' };
http.createServer(function (req, res) {
  const p = path.join(OUT, decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '') || 'index.html');
  fs.readFile(p, function (err, buf) {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(p)] || 'application/octet-stream' });
    res.end(buf);
  });
}).listen(PORT, '127.0.0.1', function () {
  console.log('服务已启动: http://127.0.0.1:' + PORT + '/orig_test.html');
});
