import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import electronUpdater from "electron-updater";
import { getSafeCallbackPath, parseDesktopAuthLink } from "./deep-link.mjs";

const { autoUpdater } = electronUpdater;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const productionUrl = "https://aerodrift-test.netlify.app";
const appUrl = new URL(
  app.isPackaged
    ? productionUrl
    : process.env.AERODRIFT_WEB_URL || productionUrl,
);
const updateCheckIntervalMs = 6 * 60 * 60 * 1000;

if (app.isPackaged && appUrl.protocol !== "https:") {
  throw new Error("The packaged AeroDrift app must use an HTTPS origin.");
}

let mainWindow = null;
let updateTimer = null;
let updateErrorShown = false;
let pendingDesktopLoginUrl = null;
const pendingDesktopAuthStates = new Map();

autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = true;
autoUpdater.allowPrerelease = false;
autoUpdater.crossOriginHeaders = () => [];
autoUpdater.logger = console;

function reportUpdateError(error) {
  console.error("AeroDrift could not check for updates.", error);
  if (updateErrorShown) return;
  updateErrorShown = true;

  const options = {
    type: "warning",
    title: "AeroDrift update check failed",
    message: "AeroDrift could not check for updates.",
    detail: "Check your internet connection and try again later.",
    buttons: ["OK"],
  };
  const result = mainWindow
    ? dialog.showMessageBox(mainWindow, options)
    : dialog.showMessageBox(options);
  void result.catch((dialogError) => {
    console.error("The update error dialog could not be shown.", dialogError);
  });
}

async function checkForUpdates() {
  if (!app.isPackaged) return;

  try {
    await autoUpdater.checkForUpdates();
  } catch (error) {
    reportUpdateError(error);
  }
}

async function promptToInstallUpdate() {
  if (!mainWindow) return;

  try {
    const result = await dialog.showMessageBox(mainWindow, {
      type: "info",
      title: "AeroDrift update ready",
      message: "A new version has been downloaded.",
      detail: "Restart AeroDrift now to install the update, or continue and install it when you quit.",
      buttons: ["Restart now", "Later"],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });

    if (result.response === 0) {
      autoUpdater.quitAndInstall();
    }
  } catch (error) {
    console.error("The update installation prompt could not be shown.", error);
  }
}

autoUpdater.on("error", reportUpdateError);
autoUpdater.on("update-not-available", () => {
  updateErrorShown = false;
});
autoUpdater.on("update-downloaded", () => {
  updateErrorShown = false;
  void promptToInstallUpdate();
});

function desktopLoginUrl(code, provider, callbackUrl) {
  const loginUrl = new URL("/Login", appUrl);
  loginUrl.searchParams.set("desktopCode", code);
  loginUrl.searchParams.set("desktopProvider", provider);
  loginUrl.searchParams.set("callbackUrl", callbackUrl);
  return loginUrl.href;
}

async function handleDesktopAuthLink(rawUrl) {
  const auth = parseDesktopAuthLink(rawUrl);
  if (!auth) return;

  const pending = pendingDesktopAuthStates.get(auth.state);
  pendingDesktopAuthStates.delete(auth.state);
  if (!pending || pending.expiresAt <= Date.now()) {
    console.warn("Ignored an expired or unrequested AeroDrift sign-in callback.");
    return;
  }

  const loginUrl = desktopLoginUrl(auth.code, auth.provider, pending.callbackUrl);
  if (mainWindow) {
    await mainWindow.loadURL(loginUrl);
  } else {
    pendingDesktopLoginUrl = loginUrl;
  }
}

ipcMain.handle("aerodrift:start-google-sign-in", async (event, callbackUrl) => {
  const senderUrl = event.senderFrame?.url;
  if (!senderUrl || new URL(senderUrl).origin !== appUrl.origin) {
    throw new Error("Google sign-in can only be started from AeroDrift.");
  }

  const state = randomUUID();
  const safeCallbackUrl = getSafeCallbackPath(callbackUrl);
  const startUrl = new URL("/api/desktop-auth/start", appUrl);
  startUrl.searchParams.set("state", state);
  startUrl.searchParams.set("callbackUrl", safeCallbackUrl);

  for (const [pendingState, pending] of pendingDesktopAuthStates) {
    if (pending.expiresAt <= Date.now()) pendingDesktopAuthStates.delete(pendingState);
  }
  pendingDesktopAuthStates.set(state, {
    callbackUrl: safeCallbackUrl,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });

  try {
    await shell.openExternal(startUrl.href);
  } catch (error) {
    pendingDesktopAuthStates.delete(state);
    throw error;
  }
});

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, "..", "public", "icons", "aerodrift-512.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      devTools: !app.isPackaged,
      preload: path.join(__dirname, "preload.cjs"),
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    let targetUrl;
    try {
      targetUrl = new URL(url);
    } catch {
      return { action: "deny" };
    }

    if (targetUrl.protocol === "https:" && targetUrl.origin === appUrl.origin) {
      return { action: "allow" };
    }

    if (targetUrl.protocol === "https:") {
      void shell.openExternal(targetUrl.href).catch((error) => {
        console.error("The external page could not be opened.", error);
      });
      return { action: "deny" };
    }

    if (targetUrl.protocol === "mailto:" || targetUrl.protocol === "tel:") {
      void shell.openExternal(url).catch((error) => {
        console.error("The external link could not be opened.", error);
      });
    }

    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    let targetUrl;
    try {
      targetUrl = new URL(url);
    } catch {
      event.preventDefault();
      return;
    }

    const isLocalDevelopmentUrl = !app.isPackaged
      && targetUrl.origin === appUrl.origin
      && targetUrl.protocol === "http:";
    if (targetUrl.protocol !== "https:" && !isLocalDevelopmentUrl) {
      event.preventDefault();
    }
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow?.show();
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  try {
    const initialUrl = pendingDesktopLoginUrl || appUrl.href;
    pendingDesktopLoginUrl = null;
    await mainWindow.loadURL(initialUrl);
  } catch (error) {
    console.error("AeroDrift could not open its hosted app.", error);
    if (mainWindow) {
      await dialog.showMessageBox(mainWindow, {
        type: "error",
        title: "AeroDrift could not connect",
        message: "The AeroDrift app could not reach its hosted service.",
        detail: "Check your internet connection and try again.",
        buttons: ["Close"],
      });
    }
    app.quit();
  }
}

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
} else {
  if (process.defaultApp && process.argv[1]) {
    app.setAsDefaultProtocolClient("aerodrift", process.execPath, [path.resolve(process.argv[1])]);
  } else {
    app.setAsDefaultProtocolClient("aerodrift");
  }

  app.on("open-url", (event, url) => {
    event.preventDefault();
    void handleDesktopAuthLink(url).catch((error) => {
      console.error("AeroDrift could not finish Google sign-in.", error);
    });
  });

  app.on("second-instance", (_event, commandLine) => {
    const protocolUrl = commandLine.find((argument) => argument.startsWith("aerodrift://"));
    if (protocolUrl) {
      void handleDesktopAuthLink(protocolUrl).catch((error) => {
        console.error("AeroDrift could not finish Google sign-in.", error);
      });
    }
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    const protocolUrl = process.argv.find((argument) => argument.startsWith("aerodrift://"));
    if (protocolUrl) await handleDesktopAuthLink(protocolUrl);
    await createWindow();
    if (!app.isPackaged) return;

    void checkForUpdates();
    updateTimer = setInterval(() => {
      void checkForUpdates();
    }, updateCheckIntervalMs);
    updateTimer.unref();
  }).catch((error) => {
    console.error("AeroDrift failed to start.", error);
    app.quit();
  });
}

app.on("before-quit", () => {
  if (updateTimer) clearInterval(updateTimer);
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
