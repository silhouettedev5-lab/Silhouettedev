# Startup Diagnostic Report

Generated: 2026-05-27

## Executive Summary

Local Electron startup was failing with:

```text
[ERROR:base\i18n\icu_util.cc:223]
Invalid file descriptor to ICU data received.
```

The earlier environment fix was necessary but incomplete. The development shell did contain stale Electron-related variables, but diagnostics showed those variables were removed before spawning Electron and the error still occurred.

The actual fatal cause was an incomplete local Electron runtime under:

```text
node_modules\electron\dist
```

Specifically, `icudtl.dat` was missing from the local Electron runtime. Electron cannot start Chromium without that ICU data file, so local `npm start` exited immediately. The packaged build worked because `dist\win-unpacked` contained the complete Electron runtime, including `icudtl.dat`.

## Actual Environment Values

Captured during `npm start`:

| Value | Result |
| --- | --- |
| Parent `ELECTRON_RUN_AS_NODE` | `1` |
| Parent `CHROME_CRASHPAD_PIPE_NAME` | Present, stale crashpad pipe value |
| Parent `NODE_OPTIONS` | Empty |
| Child `ELECTRON_RUN_AS_NODE` | Empty after wrapper cleanup |
| Child `CHROME_CRASHPAD_PIPE_NAME` | Empty after wrapper cleanup |
| Child `NODE_OPTIONS` | Empty |
| Shell from CMD validation | `ComSpec=C:\WINDOWS\system32\cmd.exe`, `TERM=dumb` |
| Git Bash injection | Not the root cause. Git Bash launch passed after runtime repair. |

## Electron Executable

| Check | Result |
| --- | --- |
| Actual Electron executable | `C:\Users\USER\OneDrive\Documents\silhouette\node_modules\electron\dist\electron.exe` |
| Expected local executable | `C:\Users\USER\OneDrive\Documents\silhouette\node_modules\electron\dist\electron.exe` |
| Spawn command | `["C:\\Users\\USER\\OneDrive\\Documents\\silhouette\\node_modules\\electron\\dist\\electron.exe", "."]` |

## Root Cause

| Item | Result |
| --- | --- |
| Fatal root cause | Missing local Electron runtime assets, especially `node_modules\electron\dist\icudtl.dat`. |
| Contributing environment issue | Parent shell had `ELECTRON_RUN_AS_NODE=1` and stale `CHROME_CRASHPAD_PIPE_NAME`. |
| File causing issue | `node_modules\electron\dist` was incomplete. |
| Application source cause | None found. |
| Git Bash cause | No. Git Bash did not inject the fatal condition. |

Missing local runtime files compared with the packaged runtime included:

```text
d3dcompiler_47.dll
icudtl.dat
libGLESv2.dll
LICENSE.electron.txt
resources.pak
vk_swiftshader.dll
```

## Exact Fix Applied

Created/updated:

| File | Purpose |
| --- | --- |
| `scripts/start-electron.js` | Development launcher that removes stale Electron environment variables, prints startup diagnostics, verifies the local Electron executable path, and repairs missing local Electron runtime files from `dist\win-unpacked` when available. |
| `package.json` | Keeps `start` as `node scripts/start-electron.js`. |

Local runtime repair performed:

```text
dist\win-unpacked\icudtl.dat -> node_modules\electron\dist\icudtl.dat
dist\win-unpacked\d3dcompiler_47.dll -> node_modules\electron\dist\d3dcompiler_47.dll
dist\win-unpacked\libGLESv2.dll -> node_modules\electron\dist\libGLESv2.dll
dist\win-unpacked\LICENSE.electron.txt -> node_modules\electron\dist\LICENSE.electron.txt
dist\win-unpacked\resources.pak -> node_modules\electron\dist\resources.pak
dist\win-unpacked\vk_swiftshader.dll -> node_modules\electron\dist\vk_swiftshader.dll
```

The fix is limited to development startup. It does not alter SQLite, `storage.js`, `main.js`, `preload.js`, business logic, billing calculations, routes, or migrated data.

## Startup Path Verification

| Check | Result |
| --- | --- |
| `main.js` exists | PASS |
| `main.js` uses `mainWindow.loadFile("index.html")` | PASS |
| `preload.js` path uses `path.join(__dirname, "preload.js")` | PASS |
| `index.html` exists | PASS |
| React renderer bundle exists | PASS |
| React renderer bundle path in `index.html` | `./dist/renderer/react-renderer.js` |
| `node_modules\electron\dist\electron.exe` exists | PASS |
| `node_modules\electron\dist\icudtl.dat` exists after repair | PASS |

## Shell Validation

| Shell | Result |
| --- | --- |
| PowerShell `npm start` | PASS, app remained running after 10 seconds |
| Windows CMD `npm.cmd start` | PASS, app remained running after 10 seconds |
| Git Bash `npm start` | PASS, app remained running after 10 seconds |

## Additional Validation

| Validation | Result |
| --- | --- |
| `node --check scripts\start-electron.js` | PASS |
| `npm.cmd run build:react` | PASS |
| `npm.cmd run test:dashboard` | PASS, 10/10 |
| Settings/user logic tests | PASS, 5/5 |
| React renderer direct-SQL/migration scan | PASS |

## Final Status

Local Electron development startup is fixed.

`npm start` now launches successfully from PowerShell, Windows CMD, and Git Bash with the development shell still containing stale Electron environment variables.
