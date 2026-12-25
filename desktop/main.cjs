const { app, BrowserWindow, dialog, shell } = require("electron");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const APP_ORIGIN = "http://127.0.0.1:4173";
const DIST_DIRECTORY = path.resolve(__dirname, "../dist");
const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

let staticServer;
let mainWindow;

function serveFile(request, response) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, APP_ORIGIN).pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }

  const relativePath = pathname === "/" ? "index.html" : pathname.slice(1);
  const filePath = path.resolve(DIST_DIRECTORY, relativePath);
  if (filePath !== DIST_DIRECTORY && !filePath.startsWith(`${DIST_DIRECTORY}${path.sep}`)) {
    response.writeHead(403).end();
    return;
  }

  let resolvedPath = filePath;
  try {
    if (!fs.statSync(resolvedPath).isFile()) {
      resolvedPath = path.join(resolvedPath, "index.html");
    }
  } catch {
    resolvedPath = path.join(DIST_DIRECTORY, "index.html");
  }

  if (!fs.existsSync(resolvedPath)) {
    response.writeHead(404).end();
    return;
  }

  response.writeHead(200, {
    "Content-Type": MIME_TYPES[path.extname(resolvedPath)] || "application/octet-stream",
    "X-Content-Type-Options": "nosniff",
  });
  if (request.method === "HEAD") {
    response.end();
    return;
  }

  const stream = fs.createReadStream(resolvedPath);
  stream.on("error", () => {
    if (!response.headersSent) response.writeHead(500);
    response.end();
  });
  stream.pipe(response);
}

function startStaticServer() {
  return new Promise((resolve, reject) => {
    staticServer = http.createServer(serveFile);
    staticServer.once("error", reject);
    staticServer.listen(4173, "127.0.0.1", resolve);
  });
}

function openExternalUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.protocol === "https:" || url.protocol === "http:") {
      void shell.openExternal(url.href);
    }
  } catch {
    return;
  }
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 720,
    minHeight: 600,
    title: "AG-UI Chat",
    backgroundColor: "#11120f",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const startUrl = process.env.ELECTRON_START_URL || APP_ORIGIN;
  const startOrigin = new URL(startUrl).origin;

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalUrl(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (new URL(url).origin !== startOrigin) {
      event.preventDefault();
      openExternalUrl(url);
    }
  });

  await mainWindow.loadURL(startUrl);
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.whenReady().then(async () => {
    try {
      if (!process.env.ELECTRON_START_URL) {
        await startStaticServer();
      }
      await createWindow();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      dialog.showErrorBox(
        "AG-UI Chat could not start",
        `Unable to start the desktop application. ${message}`,
      );
      app.quit();
    }
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });

  app.on("before-quit", () => {
    staticServer?.close();
  });

  app.on("window-all-closed", () => {
    app.quit();
  });
}
