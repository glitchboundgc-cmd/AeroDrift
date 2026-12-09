/* eslint-disable @typescript-eslint/no-require-imports */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("aerodriftDesktop", {
  startGoogleSignIn: (callbackUrl) => ipcRenderer.invoke("aerodrift:start-google-sign-in", callbackUrl),
});
