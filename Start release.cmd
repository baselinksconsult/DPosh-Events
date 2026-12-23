@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul || (echo Install Node.js 26 first. & pause & exit /b 1)
if not exist node_modules\stripe\package.json (echo Run npm ci from the project folder first. & pause & exit /b 1)
if not exist data\studio.sqlite if not defined LOCAL_ADMIN_PASSWORD (echo Follow the local password steps in README.md first. & pause & exit /b 1)
set "PORT=4175"
node -e "fetch('http://127.0.0.1:4175/api/session').then(r=>r.json()).then(j=>process.exit(j.hosted===false?0:1)).catch(()=>process.exit(1))"
if errorlevel 1 start "DPosh release" /min node preview.mjs
node -e "(async()=>{for(let i=0;i<30;i++){try{const j=await (await fetch('http://127.0.0.1:4175/api/session')).json();if(j.hosted===false&&j.configured)return}catch{}await new Promise(r=>setTimeout(r,300))}process.exit(1)})()"
if errorlevel 1 (echo Check port 4175 and your local password settings in README.md. & pause & exit /b 1)
start "" "http://127.0.0.1:4175/admin/#plans"

