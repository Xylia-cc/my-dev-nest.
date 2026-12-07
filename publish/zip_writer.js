/**
 * 极简 ZIP 写入器（纯 Node，无第三方依赖）
 *
 * 为什么不用 `tar -a`？
 *   `git archive --format=tar | tar -xf - | tar -a -c -f x.zip` 这条链路会把
 *   UTF-8 文件名在中途降级成系统本地编码，Windows 上解压后中文名乱码
 *   （实测 `一键发布.bat` → `涓€閿甯_bat`）。
 *   本实现直接把 UTF-8 字节写进 zip 并置「通用位标记 bit 11」，
 *   解压（Windows 资源管理器 / 7-Zip / WinRAR / bsdtar）均正确还原中文名。
 *
 * 规格：ZIP 2.0，deflate 压缩，UTF-8 文件名（bit 11 = 0x0800）
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ---------- CRC32 ----------
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0 ^ (-1);
  for (let i = 0; i < buf.length; i++) c = (c >>> 8) ^ CRC_TABLE[(c ^ buf[i]) & 0xFF];
  return (c ^ (-1)) >>> 0;
}

// ---------- DOS 时间 ----------
function dosDateTime(d) {
  const year = d.getFullYear();
  if (year < 1980) return { time: 0, date: 0x21 };
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (Math.floor(d.getSeconds() / 2) & 0x1F),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  };
}

/**
 * 把文件/目录树打包成 zip
 * @param {string} rootDir   打包内容所在目录
 * @param {string} outZip    输出 zip 路径
 * @param {string} prefix    包内根目录名（解压后的一层）
 * @param {object} opts     { exclude: (relPath)=>bool, filter: (relPath)=>bool }
 */
function zipDir(rootDir, outZip, prefix, opts) {
  opts = opts || {};
  const exclude = opts.exclude || (() => false);
  const filter = opts.filter || (() => true);

  // 1) 收集文件
  const files = [];
  (function walk(dir, rel) {
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    ents.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (const e of ents) {
      const abs = path.join(dir, e.name);
      const r = rel ? rel + '/' + e.name : e.name;
      if (exclude(r)) continue;
      if (e.isDirectory()) { walk(abs, r); continue; }
      if (!e.isFile()) continue;
      if (!filter(r)) continue;
      files.push({ abs: abs, rel: r });
    }
  })(rootDir, '');

  // 2) 逐个写入 local file header + data
  const chunks = [];
  const central = [];
  let offset = 0;

  for (const f of files) {
    const data = fs.readFileSync(f.abs);
    const nameBuf = Buffer.from(prefix + '/' + f.rel, 'utf8');
    const comp = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = comp.length < data.length;
    const payload = useDeflate ? comp : data;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(data);
    const { time, date } = dosDateTime(fs.statSync(f.abs).mtime);

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);          // version needed
    lfh.writeUInt16LE(0x0800, 6);      // 通用位标记: bit11 = UTF-8 文件名
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(time, 10);
    lfh.writeUInt16LE(date, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(payload.length, 18);
    lfh.writeUInt32LE(data.length, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);          // extra len

    chunks.push(lfh, nameBuf, payload);

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(0x031E, 4);      // version made by (UNIX, 3.0)
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0x0800, 8);      // UTF-8 标志
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(time, 12);
    cdh.writeUInt16LE(date, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(payload.length, 20);
    cdh.writeUInt32LE(data.length, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30);          // extra
    cdh.writeUInt16LE(0, 32);          // comment
    cdh.writeUInt16LE(0, 34);          // disk number
    cdh.writeUInt16LE(0, 36);          // internal attrs
    cdh.writeUInt32LE(((0o100644 << 16) >>> 0), 38); // external attrs (unix perm)
    cdh.writeUInt32LE(offset, 42);     // 本地头偏移

    central.push(Buffer.concat([cdh, nameBuf]));
    offset += lfh.length + nameBuf.length + payload.length;
  }

  // 3) central directory
  const cdBuf = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.writeFileSync(outZip, Buffer.concat([...chunks, cdBuf, eocd]));
  return files.length;
}

module.exports = { zipDir, crc32 };
