@echo off
setlocal
pushd "%~dp0" || exit /b 1

node -e "const [major, minor] = process.versions.node.split('.').map(Number); process.exit(major === 24 && minor >= 13 ? 0 : 1)" 2>nul
if errorlevel 1 (
    echo Hearth needs Node.js 24.13 or later in the 24 series, including npm.
    goto failed
)

if not exist "node_modules\.bin\esbuild.cmd" (
    echo Installing Hearth dependencies...
    call npm.cmd ci || goto failed
)
call npm.cmd run build || goto failed
echo Keep this window open while using Hearth. Press Ctrl+C to stop.
call npm.cmd start -- --demo --open || goto failed
popd
exit /b 0

:failed
popd
pause
exit /b 1
