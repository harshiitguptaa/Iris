const { BrowserWindow, screen } = require('electron');
const path = require('path');
const { ICON_SIZE, ICON_MARGIN, PANEL_WIDTH_RATIO } = require('../shared/constants');

let iconWindow = null;
let panelWindow = null;

function createIconWindow() {
  const displays = screen.getAllDisplays();
  console.log('--- ALL DISPLAYS ---');
  displays.forEach((d, i) => console.log(`Display ${i}:`, d.bounds, 'workArea:', d.workArea));

  const primary = screen.getPrimaryDisplay();
  const { x: areaX, y: areaY, width: sw } = primary.workArea;
  const posX = areaX + sw - ICON_SIZE - ICON_MARGIN;
  const posY = areaY + ICON_MARGIN;

  console.log('Computed icon position:', posX, posY);

  iconWindow = new BrowserWindow({
    width: ICON_SIZE,
    height: ICON_SIZE,
    x: posX,
    y: posY,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    focusable: false,
    hasShadow: false,
    show: false,
    type: process.platform === 'linux' ? 'notification' : undefined,
    backgroundThrottling: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  iconWindow.setAlwaysOnTop(true, 'screen-saver');
  iconWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  iconWindow.loadFile(path.join(__dirname, '../renderer/icon/icon.html'));

  iconWindow.once('ready-to-show', () => {
    iconWindow.setBounds({ x: posX, y: posY, width: ICON_SIZE, height: ICON_SIZE });
    iconWindow.show();
    setTimeout(() => {
      iconWindow.setBounds({ x: posX, y: posY, width: ICON_SIZE, height: ICON_SIZE });
      console.log('Actual bounds after show:', iconWindow.getBounds());
    }, 200);
  });

  iconWindow.on('show', () => {
    iconWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  });

  return iconWindow;
}

function createPanelWindow() {
  const { x: areaX, y: areaY, width: sw, height: sh } = screen.getPrimaryDisplay().workArea;
  const panelWidth = Math.round(sw * PANEL_WIDTH_RATIO);

  panelWindow = new BrowserWindow({
    width: panelWidth,
    height: sh,
    x: areaX + sw - panelWidth,
    y: areaY,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    focusable: true,
    show: false,
    backgroundThrottling: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  panelWindow.setAlwaysOnTop(true, 'screen-saver');
  panelWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  panelWindow.loadFile(path.join(__dirname, '../renderer/index.html'));

  return panelWindow;
}

function togglePanel() {
  if (!panelWindow) return;

  if (panelWindow.isVisible()) {
    panelWindow.webContents.send('slide-out');
    setTimeout(() => panelWindow.hide(), 320);
  } else {
    panelWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    panelWindow.show();
    panelWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    panelWindow.webContents.send('slide-in');
  }
}

module.exports = { createIconWindow, createPanelWindow, togglePanel };
