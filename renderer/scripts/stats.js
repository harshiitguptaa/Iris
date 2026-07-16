const statsToggleBtn = document.getElementById('statsToggle');
const statsView = document.getElementById('statsView');
const statsGrid = document.getElementById('statsGrid');
const panelInput = document.querySelector('.panel-input');
const panelFooter = document.querySelector('.panel-footer');

let statsOpen = false;

const HISTORY_LEN = 30;
const history = {
  cpu: [],
  ram: [],
  rx: [],
  tx: [],
  fan: [],
  temp: [],
  diskRead: [],
  diskWrite: []
};

function pushHistory(key, value) {
  history[key].push(value);
  if (history[key].length > HISTORY_LEN) history[key].shift();
}

function sparkline(values, color, width = 100, height = 32) {
  if (values.length < 2) {
    return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"></svg>`;
  }
  const padding = height * 0.15; // headroom so peaks never touch the top edge
  const drawHeight = height - padding * 2;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const step = width / (HISTORY_LEN - 1);
  const points = values.map((v, i) => {
    const x = i * step;
    const y = padding + (drawHeight - ((v - min) / range) * drawHeight);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return `
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" class="sparkline">
      <polyline points="${points}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
}

function ring(percent, colorClass, size = 76) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(percent, 100) / 100) * c;
  return `
    <svg class="ring-svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle class="ring-track" cx="${size/2}" cy="${size/2}" r="${r}" stroke-width="${stroke}" fill="none"/>
      <circle class="ring-fill ${colorClass}" cx="${size/2}" cy="${size/2}" r="${r}" stroke-width="${stroke}" fill="none"
        stroke-dasharray="${c}" stroke-dashoffset="${offset}" transform="rotate(-90 ${size/2} ${size/2})"/>
    </svg>`;
}

const METRIC_COLORS = {
  cpu: '#8a7dff',
  ram: '#4d9bff',
  battery: '#3ecf6a',
  temp: '#ff9d4d',
  fan: '#00d4c8',
  disk: ['#8a7dff', '#4d9bff', '#ffb84d', '#ff4da6', '#3ecf6a']
};

function batteryIcon(percent, charging) {
  const fillColor = percent >= 60 ? '#3ecf6a' : percent >= 25 ? '#ffcc4d' : '#ff6b6b';
  const fillWidth = Math.max(2, (percent / 100) * 34);
  return `
    <svg width="46" height="24" viewBox="0 0 46 24">
      <rect x="1" y="1" width="38" height="22" rx="4" fill="none" stroke="var(--border)" stroke-width="2"/>
      <rect x="40" y="8" width="4" height="8" rx="1.5" fill="var(--border)"/>
      <rect x="4" y="4" width="${fillWidth}" height="16" rx="2.5" fill="${fillColor}"/>
      ${charging ? `<path d="M22 5 L15 13 L20 13 L18 19 L26 10 L21 10 Z" fill="#fff" stroke="#000" stroke-width="0.5"/>` : ''}
    </svg>`;
}

function tierClass(percent) {
  if (percent >= 85) return 'danger';
  if (percent >= 60) return 'warn';
  return 'good';
}

function tierColorHex(percent) {
  if (percent >= 85) return '#ff6b6b';
  if (percent >= 60) return '#ffcc4d';
  return '#ffffff';
}

function ringColored(percent, hexColor, size = 64) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(percent, 100) / 100) * c;
  return `
    <svg class="ring-svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle class="ring-track" cx="${size/2}" cy="${size/2}" r="${r}" stroke-width="${stroke}" fill="none"/>
      <circle cx="${size/2}" cy="${size/2}" r="${r}" stroke-width="${stroke}" fill="none" stroke-linecap="round"
        stroke="${hexColor}" stroke-dasharray="${c}" stroke-dashoffset="${offset}" transform="rotate(-90 ${size/2} ${size/2})"
        style="transition: stroke-dashoffset 0.6s ease;"/>
    </svg>`;
}

function heroCardFan(rpm, sparkValues) {
  const color = METRIC_COLORS.fan;
  const maxRpmForRing = 6000; // typical laptop fan ceiling, just for the ring's visual fill
  const pct = rpm !== null ? Math.min((rpm / maxRpmForRing) * 100, 100) : 0;
  const valueLabel = rpm !== null ? rpm.toLocaleString() : '—';
  return `
    <div class="hero-card-v2">
      <div class="hero-card-top">
        ${ringColored(pct, color)}
        <div class="hero-card-info">
          <div class="hero-card-value">${valueLabel}</div>
          <div class="hero-card-label">🌀 Fan RPM</div>
        </div>
      </div>
      <div class="hero-card-spark">${sparkline(sparkValues, color)}</div>
      <div class="hero-sub">${rpm !== null ? 'Cooling active' : 'Sensor unavailable'}</div>
    </div>`;
}

function heroCardWithSpark(icon, label, value, sub, percent, sparkValues, metricKey) {
  const color = METRIC_COLORS[metricKey] || '#ffffff';
  return `
    <div class="hero-card-v2">
      <div class="hero-card-top">
        ${ringColored(percent, color)}
        <div class="hero-card-info">
          <div class="hero-card-value">${value}</div>
          <div class="hero-card-label">${icon} ${label}</div>
        </div>
      </div>
      <div class="hero-card-spark">${sparkline(sparkValues, color)}</div>
      <div class="hero-sub">${sub}</div>
    </div>`;
}

function signalBars(signal) {
  const bars = [1,2,3,4].map(i => {
    const threshold = i * 25;
    const active = signal >= threshold;
    return `<span class="wifi-bar ${active ? 'active' : ''}" style="height:${i * 4 + 4}px"></span>`;
  }).join('');
  return `<div class="wifi-bars">${bars}</div>`;
}

function formatUptime(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  return { days, hours, mins };
}

function formatBootTime(ms) {
  const d = new Date(ms);
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function renderStats(data) {
  const cpuPct = data.cpu.usage;
  const ramPct = data.ram.usagePercent;
  const battPct = data.battery.hasBattery ? data.battery.percent : null;
  const tempVal = data.temp.main;
  const diskPct = data.disk ? data.disk.usagePercent : null;

  pushHistory('cpu', cpuPct);
  pushHistory('ram', ramPct);
  const totalRx = data.network.reduce((s, n) => s + parseFloat(n.rxSec || 0), 0);
  const totalTx = data.network.reduce((s, n) => s + parseFloat(n.txSec || 0), 0);
  pushHistory('rx', totalRx);
  pushHistory('tx', totalTx);

  const fanRpm = data.thermals && data.thermals.fanRpm !== null ? data.thermals.fanRpm : 0;
  pushHistory('fan', fanRpm);
  pushHistory('temp', data.thermals && data.thermals.cpu !== null ? data.thermals.cpu : 0);
  if (data.diskIO) {
    pushHistory('diskRead', parseFloat(data.diskIO.readKBs));
    pushHistory('diskWrite', parseFloat(data.diskIO.writeKBs));
  }

  const batteryCardHtml = data.battery.hasBattery ? `
    <div class="hero-card-v2 battery-card">
      <div class="battery-icon-row">${batteryIcon(battPct, data.battery.isCharging)}<span class="battery-pct">${battPct}%</span></div>
      <div class="hero-card-label">🔋 Battery</div>
      <div class="hero-sub">${data.battery.isCharging ? 'Charging' : 'On battery'}</div>
    </div>` : `
    <div class="hero-card-v2 battery-card">
      <div class="battery-icon-row">${batteryIcon(0, false)}<span class="battery-pct">—</span></div>
      <div class="hero-card-label">🔋 Battery</div>
      <div class="hero-sub">No battery</div>
    </div>`;

  const heroRow = `
    <div class="hero-row-v2">
      ${heroCardWithSpark('⚙️', 'CPU', cpuPct + '%', data.cpu.cores + ' cores · ' + (data.cpu.speed || '') + ' GHz', cpuPct, history.cpu, 'cpu')}
      ${heroCardWithSpark('🧠', 'RAM', ramPct + '%', data.ram.usedGB + ' / ' + data.ram.totalGB + ' GB', ramPct, history.ram, 'ram')}
      ${batteryCardHtml}
      ${data.thermals && data.thermals.fanRpm !== null
        ? heroCardFan(data.thermals.fanRpm, history.fan)
        : heroCardFan(null, [0,0])}
    </div>`;

  const wifiHtml = data.wifi.connected ? `
    <div class="stat-card">
      <div class="stat-label">📶 Wi-Fi</div>
      <div class="wifi-row">
        <div>
          <div class="stat-value" style="font-size:18px;">${data.wifi.ssid}</div>
          <div class="stat-sub">Signal ${data.wifi.signal}% · ${data.system.localIp || '—'}</div>
        </div>
        ${signalBars(data.wifi.signal)}
      </div>
    </div>` : `
    <div class="stat-card">
      <div class="stat-label">📶 Wi-Fi</div>
      <div class="stat-sub">Not connected${data.wifi.error ? ' · ' + data.wifi.error : ''}</div>
    </div>`;

  const netMax = Math.max(...history.rx, ...history.tx, 1);
  const networkHtml = `
    <div class="stat-card wide">
      <div class="stat-label">🌐 Network Throughput</div>
      <div class="network-graph-row">
        <div class="network-numbers">
          <div class="net-num"><span class="net-arrow down">↓</span> ${totalRx.toFixed(1)} <span class="net-unit">KB/s</span></div>
          <div class="net-num"><span class="net-arrow up">↑</span> ${totalTx.toFixed(1)} <span class="net-unit">KB/s</span></div>
        </div>
        <div class="network-spark-wrap">${sparkline(history.rx, '#4d9bff', 220, 46)}</div>
      </div>
      <div class="net-iface-row">
        <span>${data.network[0] ? data.network[0].iface : 'no interface'}</span>
        <span>${data.system.localIp || ''}</span>
      </div>
    </div>`;

  const storageSegments = (data.storageBreakdown || []).filter(seg => parseFloat(seg.sizeGB) > 0.05);
  const mainColor = tierColorHex(diskPct);

  const partitionRows = storageSegments.map((seg, i) => {
    const color = METRIC_COLORS.disk[i % METRIC_COLORS.disk.length];
    return `
      <div class="partition-row">
        <div class="partition-row-top">
          <span class="storage-legend-dot" style="background:${color};"></span>
          <span class="storage-legend-name">${seg.mount}</span>
          <span class="storage-legend-size">${seg.usedGB} / ${seg.sizeGB} GB · ${seg.usePercent}%</span>
        </div>
        <div class="stat-bar-track"><div class="stat-bar-fill" style="width:${seg.usePercent}%; background:${color};"></div></div>
      </div>`;
  }).join('');

  const diskHtml = data.disk ? `
    <div class="stat-card wide">
      <div class="stat-label">💾 Storage</div>
      <div class="storage-header-row">
        <span>Used ${data.disk.usedGB} GB</span>
        <span>${data.disk.totalGB} GB total</span>
      </div>
      <div class="storage-bar-track"><div class="storage-seg" style="width:${diskPct}%; background:${mainColor};"></div></div>
      <div class="storage-main-pct" style="color:${mainColor}">${diskPct}% used</div>
      ${partitionRows ? `<div class="partition-list">${partitionRows}</div>` : ''}
    </div>` : '';

  const up = formatUptime(data.system.uptimeSeconds);
  const uptimeHtml = `
    <div class="stat-card wide">
      <div class="stat-label">⏱️ Uptime</div>
      <div class="uptime-boxes">
        <div class="uptime-box"><div class="uptime-num">${String(up.days).padStart(2,'0')}</div><div class="uptime-unit">Days</div></div>
        <div class="uptime-box"><div class="uptime-num">${String(up.hours).padStart(2,'0')}</div><div class="uptime-unit">Hours</div></div>
        <div class="uptime-box"><div class="uptime-num">${String(up.mins).padStart(2,'0')}</div><div class="uptime-unit">Mins</div></div>
      </div>
      <div class="uptime-meta">
        <div><span class="uptime-meta-label">Last boot</span><span>${formatBootTime(data.system.bootTimeMs)}</span></div>
        <div><span class="uptime-meta-label">OS</span><span>${data.system.distro}</span></div>
        <div><span class="uptime-meta-label">Kernel</span><span>${data.system.kernel}</span></div>
      </div>
    </div>`;

  function thermalRow(label, value) {
    if (value === null || value === undefined) return '';
    const color = value >= 80 ? '#ff6b6b' : value >= 60 ? '#ffcc4d' : '#3ecf6a';
    const pct = Math.min((value / 100) * 100, 100);
    return `
      <div class="thermal-row">
        <div class="thermal-row-top"><span>${label}</span><span style="color:${color}">${value}°C</span></div>
        <div class="stat-bar-track"><div class="stat-bar-fill" style="width:${pct}%; background:${color};"></div></div>
      </div>`;
  }

  const cpuTempColor = data.thermals && data.thermals.cpu !== null
    ? (data.thermals.cpu >= 80 ? '#ff6b6b' : data.thermals.cpu >= 60 ? '#ffcc4d' : '#3ecf6a')
    : '#3ecf6a';

  const thermalsHtml = data.thermals ? `
    <div class="stat-card wide">
      <div class="stat-label">🌡️ Thermals</div>
      ${thermalRow('CPU', data.thermals.cpu)}
      <div class="thermal-spark-wrap">
        <div class="thermal-spark-title">Trend</div>
        <div class="thermal-spark">${sparkline(history.temp, cpuTempColor, 300, 56)}</div>
      </div>
      ${thermalRow('Cores Max', data.thermals.cores)}
      ${thermalRow('Socket', data.thermals.socket)}
      <div class="fan-speed-row">
        <span>Fan Speed</span>
        <span class="fan-speed-value">${data.thermals.fanRpm !== null ? data.thermals.fanRpm + ' RPM' : 'N/A'}</span>
      </div>
    </div>` : '';

  const gpuHtml = data.gpu ? `
    <div class="stat-card">
      <div class="stat-label">🎮 GPU</div>
      <div class="stat-value" style="font-size:15px;">${data.gpu.model}</div>
      ${data.gpu.vram ? `<div class="stat-sub">${data.gpu.vram} MB VRAM</div>` : ''}
    </div>` : '';

  const maxCpu = Math.max(...data.processes.topByCpu.map(p => parseFloat(p.cpu)), 1);
  const processRows = data.processes.topByCpu.map((p, idx) => `
    <div class="proc-row">
      <div class="proc-rank">${idx + 1}</div>
      <div class="proc-info">
        <div class="proc-name">${p.name}</div>
        <div class="proc-bar-track"><div class="proc-bar-fill" style="width:${(parseFloat(p.cpu) / maxCpu) * 100}%"></div></div>
      </div>
      <div class="proc-cpu">${p.cpu}%</div>
    </div>
  `).join('');

  statsGrid.innerHTML = `
    ${heroRow}
    <div class="stats-secondary-grid">
      ${wifiHtml}
      ${diskHtml}
      ${thermalsHtml}
      ${gpuHtml}
      ${networkHtml}
      ${data.loadAvg ? `
      <div class="stat-card">
        <div class="stat-label">📈 Load Average</div>
        <div class="load-avg-row">
          <div class="load-avg-item"><div class="load-avg-num">${data.loadAvg.one}</div><div class="load-avg-label">1 min</div></div>
          <div class="load-avg-item"><div class="load-avg-num">${data.loadAvg.five}</div><div class="load-avg-label">5 min</div></div>
          <div class="load-avg-item"><div class="load-avg-num">${data.loadAvg.fifteen}</div><div class="load-avg-label">15 min</div></div>
        </div>
      </div>` : ''}
      ${data.diskIO ? `
      <div class="stat-card">
        <div class="stat-label">💽 Disk I/O</div>
        <div class="net-num"><span class="net-arrow down">↓</span> ${data.diskIO.readKBs} <span class="net-unit">KB/s read</span></div>
        <div class="net-num"><span class="net-arrow up">↑</span> ${data.diskIO.writeKBs} <span class="net-unit">KB/s write</span></div>
        <div class="hero-card-spark" style="margin-top:8px;">${sparkline(history.diskRead, '#4dd9ff')}</div>
      </div>` : ''}
      ${data.ram.swapTotalGB > 0 ? `
      <div class="stat-card">
        <div class="stat-label">🔄 Swap</div>
        <div class="stat-value">${data.ram.swapPercent}%</div>
        <div class="stat-sub">${data.ram.swapUsedGB} / ${data.ram.swapTotalGB} GB</div>
        <div class="stat-bar-track"><div class="stat-bar-fill ${tierClass(data.ram.swapPercent)}" style="width:${data.ram.swapPercent}%"></div></div>
      </div>` : ''}
      ${uptimeHtml}
      <div class="stat-card wide">
        <div class="stat-label">📊 Top Processes · ${data.processes.running} running / ${data.processes.all} total</div>
        <div class="proc-list">${processRows}</div>
      </div>
    </div>
  `;
}

function openStats() {
  statsOpen = true;
  window.__statsOpenFlag = true;
  statsView.classList.remove('hidden');
  document.getElementById('messages').style.display = 'none';
  panelInput.style.display = 'none';
  panelFooter.style.display = 'none';
  document.getElementById('notesView').classList.add('hidden');
  document.getElementById('clipboardView').classList.add('hidden');
  document.getElementById('launcherView').classList.add('hidden');
  if (window.closeClipboardIfActive) window.closeClipboardIfActive();
  document.querySelectorAll('.nav-btn:not(#memoryToggle)').forEach(b => b.classList.remove('active'));
  statsToggleBtn.classList.add('active');
  window.electronAPI.startStatsPoll();
}

function closeStatsIfActive() {
  if (statsOpen) {
    statsOpen = false;
    window.__statsOpenFlag = false;
    window.electronAPI.stopStatsPoll();
  }
}
window.closeStatsIfActive = closeStatsIfActive;

statsToggleBtn.addEventListener('click', () => {
  openStats();
});

window.electronAPI.onStatsUpdate((data) => {
  if (statsOpen) renderStats(data);
});

window.electronAPI.onStatsError((msg) => {
  if (statsOpen) {
    statsGrid.innerHTML = `<div class="stat-card wide"><div class="stat-label">⚠️ Error</div><div class="stat-sub">${msg}</div></div>`;
  }
});

window.electronAPI.onSlideOut(() => {
  if (statsOpen) window.electronAPI.stopStatsPoll();
});

window.electronAPI.onSlideIn(() => {
  if (statsOpen) window.electronAPI.startStatsPoll();
});
