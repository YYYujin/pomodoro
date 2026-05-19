@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo  番茄钟 — 本地服务器
echo  ─────────────────────────────
echo  电脑浏览器: http://localhost:8080
echo  手机请连同一 WiFi，访问下面地址（把 IP 换成你电脑的）:
echo  http://你的电脑IP:8080
echo.
echo  iPhone: Safari 打开 ^> 分享 ^> 添加到主屏幕
echo  按 Ctrl+C 停止服务
echo.
python -m http.server 8080
pause
