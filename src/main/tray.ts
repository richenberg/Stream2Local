import { app, BrowserWindow, Menu, Notification, Tray, nativeImage } from 'electron'
import icon from '../../resources/icon.png?asset'
import { getSettings, setSettings } from './settings'
import { isRunning, setRunning } from './queue'

let tray: Tray | null = null
let quitting = false

export const isQuitting = (): boolean => quitting

function show(win: BrowserWindow): void {
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function buildMenu(win: BrowserWindow): Menu {
  return Menu.buildFromTemplate([
    { label: 'Open Stream2Local', click: () => show(win) },
    { type: 'separator' },
    {
      label: isRunning() ? 'Pause queue' : 'Start queue',
      click: () => {
        setRunning(!isRunning())
        tray?.setContextMenu(buildMenu(win))
      }
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        quitting = true
        app.quit()
      }
    }
  ])
}

/** Keeps the app alive in the system tray so scheduled downloads and channel checks keep running. */
export function setupTray(win: BrowserWindow): void {
  tray = new Tray(nativeImage.createFromPath(icon).resize({ width: 16, height: 16 }))
  tray.setToolTip('Stream2Local')
  tray.setContextMenu(buildMenu(win))
  tray.on('click', () => show(win))
  // Refresh the Start/Pause label each time the menu is about to open.
  tray.on('right-click', () => tray?.setContextMenu(buildMenu(win)))

  win.on('close', (e) => {
    if (quitting || !getSettings().closeToTray) return
    e.preventDefault()
    win.hide()
    // Tell the user once where the app went; after that it would just be noise.
    if (!getSettings().trayHintShown && Notification.isSupported()) {
      new Notification({
        title: 'Stream2Local is still running',
        body: 'It keeps downloading in the tray. Right-click the tray icon and choose Quit to exit.',
        icon
      }).show()
      setSettings({ trayHintShown: true })
    }
  })
  app.on('before-quit', () => (quitting = true))
}

export function applyLaunchAtLogin(on: boolean): void {
  if (!app.isPackaged) return // Registering the dev Electron binary would launch an empty shell.
  app.setLoginItemSettings({ openAtLogin: on, args: ['--hidden'] })
}

export const startedHidden = (): boolean => process.argv.includes('--hidden')
