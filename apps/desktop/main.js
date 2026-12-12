const { app, BrowserWindow, Menu, shell } = require("electron");
const fs = require("fs");
const path = require("path");

function getTargetConfig() {
  const targetFile = path.join(__dirname, "target.json");
  let target = process.env.KC_APP_TARGET || "admin";
  if (fs.existsSync(targetFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(targetFile, "utf8"));
      if (parsed.target) target = parsed.target;
    } catch {}
  }

  const baseUrl = process.env.KC_CLOUD_URL || "https://kc-order-desk.vercel.app";
  if (target === "customer") {
    return {
      target: "customer",
      title: "K. Chinnadurai & Co.",
      url: `${baseUrl}/shop`,
      icon: path.join(__dirname, "assets", "shop.png"),
    };
  }

  return {
    target: "admin",
    title: "KC Order Desk — Admin",
    url: baseUrl,
    icon: path.join(__dirname, "assets", "admin.png"),
  };
}

function createWindow() {
  const cfg = getTargetConfig();

  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 900,
    minHeight: 620,
    title: cfg.title,
    icon: cfg.icon,
    autoHideMenuBar: true,
    backgroundColor: "#0d0e11",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const menu = Menu.buildFromTemplate([
    {
      label: "KC Desk",
      submenu: [
        {
          label: "Reload Live Backend",
          accelerator: "CmdOrCtrl+R",
          click: () => win.loadURL(cfg.url),
        },
        {
          label: "Hard Refresh Cache",
          accelerator: "CmdOrCtrl+Shift+R",
          click: async () => {
            await win.webContents.session.clearCache();
            win.loadURL(cfg.url);
          },
        },
        { type: "separator" },
        { role: "quit", label: "Exit Software" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [{ role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { role: "togglefullscreen" }],
    },
  ]);
  Menu.setApplicationMenu(menu);

  // Open external links (WhatsApp, carrier tracking, Shopify invoice) in native browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(new URL(cfg.url).origin)) {
      shell.openExternal(url);
      return { action: "deny" };
    }
    return { action: "allow" };
  });

  win.webContents.on("did-fail-load", () => {
    win.loadFile(path.join(__dirname, "offline.html"), {
      query: { url: cfg.url, title: cfg.title },
    });
  });

  win.loadURL(cfg.url);
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
