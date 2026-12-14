// 验证「需求来源」功能：页面渲染 + 结果表新列 + 计算正确性
const fs = require('fs');
const path = require('path');
const http = require('http');
const XLSX = require('xlsx');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'site');
const PORT = 8915;

// ── 造一份带「需求来源」列的测试模板 ──
function buildFixture() {
  const BOM = ['父件', '配比', '子件', '替换组', '备注', '关系类别'];
  const DEM = ['父件', '仓库', '需求', '销量', '关系类别', '需求来源'];
  const bom = [
    BOM,
    ['PA', 1, 'SHARED', '', '', ''], ['PA', 1, 'ONLY_A', '', '', ''],
    ['PB', 1, 'SHARED', '', '', ''], ['PB', 1, 'ONLY_B', '', '', '']
  ];
  const dem = [
    DEM,
    ['PA', 'W', 60, 10, '', '大补货'],
    ['PB', 'W', 50, 1, '', '额外']
  ];
  const inv = [['子件', '仓库', '库存'], ['SHARED', 'W', 100], ['ONLY_A', 'W', 100], ['ONLY_B', 'W', 100]];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bom), 'BOM关系');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dem), '需求');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(inv), '库存');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  fs.writeFileSync(path.join(OUT, 'src_fixture.xlsx'), buf);
}
buildFixture();

let html = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
const probe = `
<script>
window.__L = [];
function L(x){ window.__L.push(x); }
window.addEventListener('load', function(){
  setTimeout(function(){
    try{
      var xhr = new XMLHttpRequest();
      xhr.open('GET','src_fixture.xlsx',true);
      xhr.responseType='arraybuffer';
      xhr.onload=function(){
        try{
          var f = new File([new Uint8Array(xhr.response)], 'src.xlsx', {type:'application/octet-stream'});
          var inp = document.getElementById('excelFile');
          var dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files;
          inp.dispatchEvent(new Event('change',{bubbles:true}));
          document.getElementById('btnCalc').click();
          L('已点击计算');
        }catch(e){ L('注入异常: ' + e.message); }
        setTimeout(function(){
          var rt = document.getElementById('resultTable');
          L('结果区=' + (getComputedStyle(document.getElementById('resultPanel')).display==='none'?'隐藏':'显示'));
          L('结果表头: ' + (rt.querySelector('thead') ? rt.querySelector('thead').textContent.replace(/\\s+/g,' ') : '无'));
          var rows = rt.querySelectorAll('tbody tr');
          L('结果行数=' + rows.length);
          for (var i=0;i<rows.length;i++){
            var tds = rows[i].querySelectorAll('td');
            var vals = [];
            for (var j=0;j<tds.length;j++) vals.push(tds[j].textContent.trim());
            L('  行' + (i+1) + ': ' + vals.join(' | '));
          }
          L('统计条=' + document.getElementById('totbar').textContent.replace(/\\s+/g,' '));
          var o = document.createElement('pre');
          o.id = 'TESTOUT';
          o.textContent = window.__L.join('\\n');
          document.body.appendChild(o);
        }, 4500);
      };
      xhr.send();
    }catch(e){
      var o0=document.createElement('pre');o0.id='TESTOUT';o0.textContent=window.__L.join('\\n')+'\\nEXC: '+e.message;document.body.appendChild(o0);
    }
  }, 1200);
});
</script>`;
const i = html.lastIndexOf('</body>');
html = html.slice(0, i) + probe + '\n' + html.slice(i);
fs.writeFileSync(path.join(OUT, 'src_test.html'), html, 'utf8');

const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.xlsx': 'application/octet-stream' };
http.createServer(function (req, res) {
  const p = path.join(OUT, decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '') || 'index.html');
  fs.readFile(p, function (err, buf) {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(p)] || 'application/octet-stream' });
    res.end(buf);
  });
}).listen(PORT, '127.0.0.1', function () {
  console.log('服务已启动: http://127.0.0.1:' + PORT + '/src_test.html');
});
