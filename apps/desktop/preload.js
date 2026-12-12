const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("kcDesktopShell", {
  platform: process.platform,
  shellVersion: "1.0.0",
});
