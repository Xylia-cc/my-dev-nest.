// 页面端到端验证：结果表无「需求来源」列 + 合并行输出
const fs = require('fs');
const path = require('path');
const http = require('http');
const XLSX = require('xlsx');

const ROOT = 'D:/workbuddy/分仓组装计算';
const SITE = path.join(ROOT, 'site');
const PORT = 8916;

// 1) 造带需求来源的测试模板
const bom = [['父件','配比','子件','替换组','备注','关系类别'],
  ['PA',1,'SHARED','','',''], ['PA',1,'ONLY_A','','',''],
  ['PB',1,'SHARED','','',''], ['PB',1,'ONLY_B','','','']];
const dem = [['父件','仓库','需求','销量','关系类别','需求来源'],
  ['PA','W',60,10,'','大补货'],
  ['PB','W',50,1,'','额外']];
const inv = [['子件','仓库','库存'], ['SHARED','W',100], ['ONLY_A','W',100], ['ONLY_B','W',100]];
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(bom), 'BOM关系');
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dem), '需求');
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(inv), '库存');
fs.writeFileSync(path.join(SITE, 'src_fixture.xlsx'), XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));

// 2) 注入探针
let html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
const probe = [
  '<script>',
  'window.__L=[];',
  'function L(x){window.__L.push(x);}',
  "window.addEventListener('load',function(){setTimeout(function(){",
  "  var xhr=new XMLHttpRequest();xhr.open('GET','src_fixture.xlsx',true);xhr.responseType='arraybuffer';",
  '  xhr.onload=function(){',
  '    try{',
  "      var f=new File([new Uint8Array(xhr.response)],'s.xlsx',{type:'application/octet-stream'});",
  "      var inp=document.getElementById('excelFile');",
  '      var dt=new DataTransfer();dt.items.add(f);inp.files=dt.files;',
  "      inp.dispatchEvent(new Event('change',{bubbles:true}));",
  "      document.getElementById('btnCalc').click();",
  "    }catch(e){L('inject ERR: '+e.message);}",
  '    setTimeout(function(){',
  "      var rt=document.getElementById('resultTable');",
  "      L('result head='+(rt.querySelector('thead')?rt.querySelector('thead').textContent.replace(/\\s+/g,' '):'none'));",
  "      L('no source col='+(rt.querySelector('thead').textContent.indexOf('需求来源')<0?'YES':'NO'));",
  "      var rows=rt.querySelectorAll('tbody tr');",
  "      L('result rows='+rows.length+' (expect 2)');",
  '      for(var i=0;i<rows.length;i++){var tds=rows[i].querySelectorAll("td");var v=[];for(var j=0;j<tds.length;j++)v.push(tds[j].textContent.trim());L("  row"+(i+1)+": "+v.join(" | "));}',
  "      var cd=document.getElementById('consDetailTable');",
  "      L('detail rows='+cd.querySelectorAll('tbody tr').length);",
  "      var o=document.createElement('pre');o.id='TESTOUT';o.textContent=window.__L.join('\\n');document.body.appendChild(o);",
  '    },4500);',
  '  };',
  '  xhr.send();',
  '},1200);});',
  '</script>'
].join('\n');
const i = html.lastIndexOf('</body>');
fs.writeFileSync(path.join(SITE, 'src_test.html'), html.slice(0, i) + probe + '\n' + html.slice(i), 'utf8');
console.log('src_test.html 已生成');

// 3) 启动静态服务
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.xlsx': 'application/octet-stream' };
http.createServer(function (req, res) {
  const p = path.join(SITE, decodeURIComponent(req.url.split('?')[0]).replace(/^\//, '') || 'index.html');
  fs.readFile(p, function (err, buf) {
    if (err) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': mime[path.extname(p)] || 'application/octet-stream' });
    res.end(buf);
  });
}).listen(PORT, '127.0.0.1', function () {
  console.log('服务已启动: http://127.0.0.1:' + PORT + '/src_test.html');
});
