#!/bin/bash
# 局域网分享服务：启动后同网段同事可访问
# 端口可用环境变量覆盖：PORT=9000 bash publish/serve_lan.sh
PORT="${PORT:-8899}"
cd "$(dirname "$0")/../site" || exit 1
IP=$(node -e "const os=require('os');const n=os.networkInterfaces();Object.keys(n).forEach(k=>n[k].forEach(x=>{if(x.family==='IPv4'&&!x.internal)console.log(x.address);}))" | head -1)
echo "============================================"
echo " 局域网分享地址：http://$IP:$PORT/"
echo " （本机需保持开机，同事需在同一网络）"
echo " 按 Ctrl+C 停止服务"
echo "============================================"
if command -v python >/dev/null 2>&1; then
  python -m http.server "$PORT" --bind 0.0.0.0
elif command -v python3 >/dev/null 2>&1; then
  python3 -m http.server "$PORT" --bind 0.0.0.0
else
  echo "未找到 python。改用 Node 自带静态服务器："
  node "$(dirname "$0")/serve_static.js" "$PORT"
fi
