// 线上端到端验证：把真实模板注入 GitHub Pages 页面副本，跑完整计算
// 用 file:// + XHR 拉同目录模板文件（避免 base64 让页面过大）
const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');

const PUB = process.argv[2];
const SRC_NAME = process.argv[3];
const OUT_NAME = process.argv[4];
const TEMPLATE = process.argv[5];
const XLSX_REL = process.argv[6] || 'full.xlsx';

// 抽取目标父件的 BOM + 库存（保持文件小）
const wb = XLSX.readFile(TEMPLATE);
const bom = XLSX.utils.sheet_to_json(wb.Sheets['BOM关系'], { header: 1 });
const inv = XLSX.utils.sheet_to_json(wb.Sheets['库存'], { header: 1 });
const dem = XLSX.utils.sheet_to_json(wb.Sheets['需求'], { header: 1 });

const PARENTS = ['1482215', '1358238'];
const need = new Set();
const bomRows = [bom[0]];
bom.slice(1).forEach(function (r) {
  if (PARENTS.indexOf(String(r[0] || '')) < 0) return;
  bomRows.push(r);
  need.add(String(r[2] || ''));
  if (r[3]) need.add(String(r[3]));
});
const whs = new Set();
const demRows = [dem[0]];
dem.slice(1).forEach(function (r) {
  if (PARENTS.indexOf(String(r[0] || '')) < 0) return;
  demRows.push(r);
  whs.add(String(r[1] || '').toLowerCase());
});
const invRows = [inv[0]];
inv.slice(1).forEach(function (r) {
  if (need.has(String(r[0] || '')) && whs.has(String(r[1] || '').toLowerCase())) invRows.push(r);
});

const w2 = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(w2, XLSX.utils.aoa_to_sheet(bomRows), 'BOM关系');
XLSX.utils.book_append_sheet(w2, XLSX.utils.aoa_to_sheet(demRows), '需求');
XLSX.utils.book_append_sheet(w2, XLSX.utils.aoa_to_sheet(invRows), '库存');
fs.writeFileSync(path.join(PUB, XLSX_REL), XLSX.write(w2, { type: 'buffer', bookType: 'xlsx' }));

console.log('子模板: BOM ' + (bomRows.length - 1) + ' 行 / 需求 ' + (demRows.length - 1) + ' 行 / 库存 ' + (invRows.length - 1) + ' 行');

let html = fs.readFileSync(path.join(PUB, SRC_NAME), 'utf8');
const script = `
<script>
window.__L__=[];
function L(x){ window.__L__.push(x); }
window.addEventListener('error',function(e){ L('ERR: '+e.message); });
window.addEventListener('load',function(){
  setTimeout(function(){
    var xhr=new XMLHttpRequest();
    xhr.open('GET','${XLSX_REL}',true);
    xhr.responseType='arraybuffer';
    xhr.onload=function(){
      L('模板已加载 '+(xhr.response?xhr.response.byteLength:0)+' 字节');
      try{
        var f=new File([xhr.response],'m.xlsx',{type:'application/octet-stream'});
        var inp=document.getElementById('excelFile');
        var dt=new DataTransfer(); dt.items.add(f); inp.files=dt.files;
        inp.dispatchEvent(new Event('change',{bubbles:true}));
        document.getElementById('btnCalc').click();
        setTimeout(function(){
          var rp=document.getElementById('resultPanel');
          L('结果区='+(getComputedStyle(rp).display==='none'?'HIDDEN':'SHOWN'));
          L('统计条='+document.getElementById('totbar').textContent);
          L('结果行='+document.querySelectorAll('#resultTable tbody tr').length+
            ' 明细行='+document.querySelectorAll('#consDetailTable tbody tr').length);
          // 逐行打印组装结果
          var rows=document.querySelectorAll('#resultTable tbody tr');
          for(var i=0;i<rows.length;i++){
            var t=rows[i].querySelectorAll('td');
            L('  结果行: '+t[0].textContent+' | '+t[1].textContent+' | 需求='+(t[2]?t[2].textContent:'?')+' | 组装='+(t[3]?t[3].textContent:'?'));
          }
          var o=document.createElement('pre'); o.id='TESTOUT';
          o.textContent=window.__L__.join('\\n'); document.body.appendChild(o);
        },6000);
      }catch(e){ L('EXC: '+e.message); var o=document.createElement('pre');o.id='TESTOUT';o.textContent=window.__L__.join('\\n');document.body.appendChild(o); }
    };
    xhr.onerror=function(){ var o=document.createElement('pre');o.id='TESTOUT';o.textContent='XHR_ERR';document.body.appendChild(o); };
    xhr.send();
  },2000);
});
</script>`;
const i = html.lastIndexOf('</body>');
html = html.slice(0, i) + script + '\n' + html.slice(i);
fs.writeFileSync(path.join(PUB, OUT_NAME), html, 'utf8');
console.log('已生成 ' + OUT_NAME);
