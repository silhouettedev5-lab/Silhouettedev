"use strict";

const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

function resolveElectronPath() {
  const expectedPath = path.join(process.cwd(), "node_modules", "electron", "dist", process.platform === "win32" ? "electron.exe" : "electron");
  try {
    return require("electron");
  } catch (error) {
    if (error && error.code === "MODULE_NOT_FOUND" && fs.existsSync(expectedPath)) {
      return expectedPath;
    }
    throw error;
  }
}

const electronPath = resolveElectronPath();

const runtimeFiles = [
  "d3dcompiler_47.dll",
  "icudtl.dat",
  "libGLESv2.dll",
  "LICENSE.electron.txt",
  "resources.pak",
  "vk_swiftshader.dll"
];

function repairLocalElectronRuntime() {
  const localDir = path.join(process.cwd(), "node_modules", "electron", "dist");
  const packagedDir = path.join(process.cwd(), "dist", "win-unpacked");
  if (!fs.existsSync(localDir) || !fs.existsSync(packagedDir)) return [];

  const repaired = [];
  for (const fileName of runtimeFiles) {
    const localFile = path.join(localDir, fileName);
    const packagedFile = path.join(packagedDir, fileName);
    if (!fs.existsSync(localFile) && fs.existsSync(packagedFile)) {
      fs.copyFileSync(packagedFile, localFile);
      repaired.push(fileName);
    }
  }
  return repaired;
}

const repairedRuntimeFiles = process.platform === "win32" ? repairLocalElectronRuntime() : [];

const env = { ...process.env };
const removedKeys = [];
for (const key of Object.keys(env)) {
  const normalized = key.toUpperCase();
  if (normalized === "ELECTRON_RUN_AS_NODE" || normalized.startsWith("CHROME_CRASHPAD_")) {
    removedKeys.push(`${key}=${env[key]}`);
    delete env[key];
  }
}

const expectedElectronPath = path.join(process.cwd(), "node_modules", "electron", "dist", process.platform === "win32" ? "electron.exe" : "electron");
const launchArgs = ["."];

console.log("[START] parent ELECTRON_RUN_AS_NODE:", process.env.ELECTRON_RUN_AS_NODE || "");
console.log("[START] parent CHROME_CRASHPAD_PIPE_NAME:", process.env.CHROME_CRASHPAD_PIPE_NAME || "");
console.log("[START] parent NODE_OPTIONS:", process.env.NODE_OPTIONS || "");
console.log("[START] removed Electron env keys:", removedKeys.length ? removedKeys.join(", ") : "none");
console.log("[START] child ELECTRON_RUN_AS_NODE:", env.ELECTRON_RUN_AS_NODE || "");
console.log("[START] child CHROME_CRASHPAD_PIPE_NAME:", env.CHROME_CRASHPAD_PIPE_NAME || "");
console.log("[START] child NODE_OPTIONS:", env.NODE_OPTIONS || "");
console.log("[START] shell indicators:", JSON.stringify({
  SHELL: process.env.SHELL || "",
  ComSpec: process.env.ComSpec || "",
  MSYSTEM: process.env.MSYSTEM || "",
  TERM: process.env.TERM || "",
  npm_config_script_shell: process.env.npm_config_script_shell || ""
}));
console.log("[START] electron executable:", electronPath);
console.log("[START] expected local executable:", expectedElectronPath);
console.log("[START] spawn command:", JSON.stringify([electronPath, ...launchArgs]));
console.log("[START] repaired runtime files:", repairedRuntimeFiles.length ? repairedRuntimeFiles.join(", ") : "none");

const child = spawn(electronPath, launchArgs, {
  cwd: process.cwd(),
  env,
  stdio: "inherit",
  windowsHide: false
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code || 0);
});

child.on("error", (error) => {
  console.error("[START] Failed to launch Electron:", error.message);
  process.exit(1);
});
