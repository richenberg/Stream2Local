import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron'
import { existsSync } from 'fs'
import { join } from 'path'
import { optimizer, is } from '@electron-toolkit/utils'
import { execFile } from 'child_process'
import icon from '../../resources/icon.png?asset'
import { setupDetector, clearStreams, streams } from './detector'
import { openDb } from './db'
import { getSettings, setSettings } from './settings'
import * as queue from './queue'
import { initTools, getToolsStatus } from './tools'
import { runDownload, resolveUrl } from './downloader'
import * as monitor from './monitor'
import { stats } from './stats'
import { captureStream } from './capture'
import { captureBatch, batchState, cancelBatch } from './batch'
import { setupTray, startedHidden } from './tray'
import {
  importFromEdge,
  startCookieServer,
  cookieToken,
  extensionDir,
  COOKIE_PORT
} from './cookies'

const APP_ID = 'com.stream2local.app'

function registerAppIdentity(): void {
  if (process.platform !== 'win32') return
  const key = `HKCU\\Software\\Classes\\AppUserModelId\\${APP_ID}`
  const add = (name: string, value: string): void => {
    execFile(
      'reg',
      ['add', key, '/v', name, '/t', 'REG_SZ', '/d', value, '/f'],
      { windowsHide: true },
      () => undefined
    )
  }
  add('DisplayName', 'Stream2Local')
  add('IconUri', icon)
}

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    backgroundColor: '#0b0b10',
    title: 'Stream2Local',
    show: false,
    autoHideMenuBar: true,
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      webviewTag: true
    }
  })

  setupDetector(mainWindow)
  queue.setRunner(runDownload)
  queue.setRefresher(async (item) => {
    const s = await captureStream(item.pageUrl!)
    return { url: s.url, headers: s.headers, variants: s.variants, kind: s.kind }
  })
  queue.initQueue(mainWindow)
  initTools(mainWindow).catch(() => undefined)
  monitor.initMonitor(mainWindow)
  startCookieServer((n) => {
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send('cookies:imported', n)
  })

  mainWindow.on('ready-to-show', () => {
    if (!startedHidden()) mainWindow.show()
  })
  setupTray(mainWindow)

  // Ctrl+D anywhere (also inside the embedded site, which swallows normal key events) adds the best stream.
  app.on('web-contents-created', (_, wc) => {
    wc.on('before-input-event', (e, input) => {
      if (
        input.type === 'keyDown' &&
        input.control &&
        !input.shift &&
        input.key.toLowerCase() === 'd'
      ) {
        e.preventDefault()
        if (!mainWindow.isDestroyed()) mainWindow.webContents.send('shortcut:addBest')
      }
    })
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  openDb()
  // Set app user model id for windows
  // Register a display name and icon for our AppUserModelID so Windows notifications say
  // "Stream2Local" (in dev too; the toolkit helper would fall back to electron.exe there).
  registerAppIdentity()
  app.setAppUserModelId(APP_ID)

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC test
  ipcMain.handle('streams:list', () => [...streams.values()])
  ipcMain.handle('streams:clear', () => clearStreams())
  ipcMain.handle('queue:list', () => queue.listItems())
  ipcMain.handle('queue:add', (_, input) => queue.addItem(input))
  ipcMain.handle('queue:addUrl', async (_, url: string) => {
    const inputs = await resolveUrl(url)
    return inputs.map((i) => queue.addItem(i)).length
  })
  ipcMain.handle('tools:status', () => getToolsStatus())
  ipcMain.handle('file:show', (_, path: string) => {
    if (existsSync(path)) shell.showItemInFolder(path)
    else return false
    return true
  })
  ipcMain.handle('subs:list', () => monitor.listSubs())
  ipcMain.handle('subs:add', (_, url: string, backfill: number) => monitor.addSub(url, backfill))
  ipcMain.handle('subs:update', (_, id: string, patch) => monitor.updateSub(id, patch))
  ipcMain.handle('subs:remove', (_, id: string) => monitor.removeSub(id))
  ipcMain.handle('subs:check', () => monitor.checkAll())
  ipcMain.handle('queue:inWindow', () => queue.inScheduleWindow())
  ipcMain.handle('queue:blocked', () => queue.blockedReason())
  ipcMain.handle('queue:reorder', (_, ids: string[]) => queue.reorder(ids))
  ipcMain.handle('stats:get', () => stats())
  ipcMain.handle('queue:refresh', (_, id: string) => queue.refreshItem(id))
  ipcMain.handle('capture:batch', (e, pages: { url: string; title?: string }[], preset) => {
    const w = BrowserWindow.fromWebContents(e.sender)
    if (w) void captureBatch(w, pages, preset).catch(() => undefined)
  })
  ipcMain.handle('capture:state', () => batchState())
  ipcMain.handle('capture:cancel', () => cancelBatch())
  ipcMain.handle('cookies:importEdge', () => importFromEdge())
  ipcMain.handle('cookies:info', () => ({
    token: cookieToken(),
    port: COOKIE_PORT,
    extensionDir: extensionDir()
  }))
  ipcMain.handle('cookies:openExtensionDir', () => shell.openPath(extensionDir()))
  ipcMain.handle('dialog:folder', async () => {
    const r = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] })
    return r.canceled ? null : r.filePaths[0]
  })
  ipcMain.handle('queue:update', (_, id, patch) => queue.updateItem(id, patch))
  ipcMain.handle('queue:remove', (_, id) => queue.removeItem(id))
  ipcMain.handle('queue:pause', (_, id) => queue.pauseItem(id))
  ipcMain.handle('queue:resume', (_, id) => queue.resumeItem(id))
  ipcMain.handle('queue:stop', (_, id) => queue.stopItem(id))
  ipcMain.handle('queue:clear', () => queue.clearQueue())
  ipcMain.handle('queue:isRunning', () => queue.isRunning())
  ipcMain.handle('queue:setRunning', (_, on: boolean) => queue.setRunning(on))
  ipcMain.handle('queue:log', (_, id) => queue.getLog(id))
  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:set', (_, patch) => setSettings(patch))

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
// A second launch just brings the running instance forward.
if (!app.requestSingleInstanceLock()) app.quit()
app.on('second-instance', () => {
  const w = BrowserWindow.getAllWindows()[0]
  if (w) {
    if (w.isMinimized()) w.restore()
    w.show()
    w.focus()
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
