/* =============================================
   PULSE.DASH — app.js
   APIs used:
   1. Open-Meteo Geocoding  → https://geocoding-api.open-meteo.com
   2. Open-Meteo Weather    → https://api.open-meteo.com
   3. CoinGecko Public API  → https://api.coingecko.com
   All are free, no API key required.
   ============================================= */

// ── WMO Weather Code mappings ──────────────────
const WMO_DESC = {
  0: 'Clear sky', 1: 'Mainly clear', 2: 'Partly cloudy', 3: 'Overcast',
  45: 'Foggy', 48: 'Icy fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow',
  80: 'Rain showers', 81: 'Showers', 82: 'Heavy showers',
  95: 'Thunderstorm', 99: 'Thunderstorm + hail',
};

const WMO_ICON = {
  0: '☀️', 1: '🌤', 2: '⛅', 3: '☁️',
  45: '🌫', 48: '🌫',
  51: '🌦', 53: '🌦', 55: '🌧',
  61: '🌧', 63: '🌧', 65: '🌧',
  71: '🌨', 73: '❄️', 75: '❄️',
  80: '🌦', 81: '🌧', 82: '⛈',
  95: '⛈', 99: '⛈',
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ── Coin definitions ───────────────────────────
const COINS = [
  { id: 'bitcoin',  name: 'Bitcoin',  sym: 'BTC', bg: '#2a1f00', color: '#F7931A' },
  { id: 'ethereum', name: 'Ethereum', sym: 'ETH', bg: '#141a3a', color: '#627EEA' },
  { id: 'solana',   name: 'Solana',   sym: 'SOL', bg: '#1e0d38', color: '#9945FF' },
  { id: 'cardano',  name: 'Cardano',  sym: 'ADA', bg: '#000e30', color: '#0033AD' },
  { id: 'ripple',   name: 'XRP',      sym: 'XRP', bg: '#00141c', color: '#00B4D8' },
  { id: 'dogecoin', name: 'Dogecoin', sym: 'DOGE',bg: '#1e1800', color: '#C2960A' },
];

// ── Utility: format price ──────────────────────
function fmtPrice(p) {
  if (p >= 1000) return '$' + p.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (p >= 1)    return '$' + p.toFixed(2);
  return '$' + p.toFixed(5);
}

// ── Utility: build SVG sparkline path ─────────
function sparklinePath(prices, w, h) {
  if (!prices || prices.length < 2) return '';
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const range = max - min || 1;
  const pts = prices.map((p, i) => {
    const x = (i / (prices.length - 1)) * w;
    const y = h - ((p - min) / range) * (h - 4) - 2;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return 'M' + pts.join(' L');
}

// ── Update timestamp ───────────────────────────
function updateTime() {
  const now = new Date();
  const t = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  document.getElementById('lastUpdated').textContent = 'Updated ' + t;
}

// ══════════════════════════════════════════════
//  WEATHER  (Open-Meteo — CORS-safe, no key)
// ══════════════════════════════════════════════

async function geocode(city) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Geocoding service unavailable');
  const data = await res.json();
  if (!data.results || data.results.length === 0) throw new Error(`City "${city}" not found`);
  return data.results[0]; // { latitude, longitude, name, country_code }
}

async function fetchWeather() {
  const city = document.getElementById('cityInput').value.trim();
  if (!city) return;

  // Reset UI
  document.getElementById('weatherError').textContent = '';
  document.getElementById('weatherCenter').innerHTML = '<div class="loading-text">Searching…</div>';
  document.getElementById('weatherStats').innerHTML = '';
  document.getElementById('forecastSection').style.display = 'none';

  try {
    // Step 1: Geocode city name → lat/lon
    const geo = await geocode(city);

    // Step 2: Fetch weather for those coordinates
    const params = new URLSearchParams({
      latitude: geo.latitude,
      longitude: geo.longitude,
      current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,apparent_temperature',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min',
      timezone: 'auto',
      forecast_days: '7',
    });
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`);
    if (!res.ok) throw new Error('Weather service unavailable');
    const data = await res.json();

    const c = data.current;
    const code = c.weather_code;

    // Render current weather
    document.getElementById('weatherCenter').innerHTML = `
      <div class="temp-big">${Math.round(c.temperature_2m)}°C</div>
      <div class="weather-desc">${WMO_ICON[code] || '🌡'} ${WMO_DESC[code] || 'Unknown'}</div>
      <div class="weather-desc" style="margin-top:3px">${geo.name}, ${geo.country_code || ''}</div>
      <div class="feels-like">Feels like ${Math.round(c.apparent_temperature)}°C</div>
    `;

    // Render stat cards
    document.getElementById('weatherStats').innerHTML = `
      <div class="w-stat">
        <div class="w-stat-label">Humidity</div>
        <div class="w-stat-val">${c.relative_humidity_2m}%</div>
      </div>
      <div class="w-stat">
        <div class="w-stat-label">Wind</div>
        <div class="w-stat-val">${Math.round(c.wind_speed_10m)}<span style="font-size:11px;color:var(--hint)"> km/h</span></div>
      </div>
    `;

    // Render 7-day forecast
    const daily = data.daily;
    let forecastHTML = '';
    for (let i = 0; i < 7; i++) {
      const dt = new Date(daily.time[i]);
      const ic = WMO_ICON[daily.weather_code[i]] || '🌡';
      forecastHTML += `
        <div class="fc-cell">
          <div class="fc-day">${DAYS[dt.getDay()]}</div>
          <div class="fc-icon">${ic}</div>
          <div class="fc-temp">${Math.round(daily.temperature_2m_max[i])}°</div>
          <div class="fc-low">${Math.round(daily.temperature_2m_min[i])}°</div>
        </div>`;
    }
    document.getElementById('forecastRow').innerHTML = forecastHTML;
    document.getElementById('forecastSection').style.display = 'block';

  } catch (err) {
    document.getElementById('weatherCenter').innerHTML = '';
    document.getElementById('weatherError').textContent = err.message || 'Failed to fetch weather';
    console.error('Weather error:', err);
  }
}

// ══════════════════════════════════════════════
//  CRYPTO  (CoinGecko public API)
// ══════════════════════════════════════════════

async function fetchCrypto() {
  const ids = COINS.map(c => c.id).join(',');

  try {
    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`;
    const res = await fetch(url);

    // CoinGecko returns 429 when rate-limited
    if (res.status === 429) {
      showCryptoError('Rate limited by CoinGecko — retrying in 90s…');
      setTimeout(fetchCrypto, 90_000);
      return;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    renderCryptoCards(data);
    // After cards render, load sparklines with slight delay to avoid rate limit
    setTimeout(fetchSparklines, 1000);

  } catch (err) {
    showCryptoError('Could not load crypto data. Check your connection.');
    console.error('Crypto error:', err);
  }
}

function showCryptoError(msg) {
  document.getElementById('cryptoGrid').innerHTML =
    `<div class="loading-text" style="color:var(--red)">${msg}</div>`;
}

function renderCryptoCards(data) {
  let html = '';
  for (const coin of COINS) {
    const info = data[coin.id];
    if (!info) continue;

    const price = info.usd;
    const chg = info.usd_24h_change;
    const chgCls = chg >= 0 ? 'pos' : 'neg';
    const chgSign = chg >= 0 ? '+' : '';

    html += `
      <div class="crypto-card" id="card-${coin.id}">
        <div class="crypto-top">
          <div class="crypto-icon" style="background:${coin.bg};color:${coin.color}">
            ${coin.sym[0]}
          </div>
          <div class="crypto-symbol">${coin.sym}</div>
        </div>
        <div class="crypto-name">${coin.name}</div>
        <div class="crypto-price">${fmtPrice(price)}</div>
        <div class="crypto-change ${chgCls}">${chgSign}${chg.toFixed(2)}% 24h</div>
        <div class="mini-chart">
          <svg class="sparkline" id="spark-${coin.id}" viewBox="0 0 120 40" preserveAspectRatio="none">
            <line x1="0" y1="20" x2="120" y2="20" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
          </svg>
        </div>
      </div>`;
  }

  document.getElementById('cryptoGrid').innerHTML = html ||
    '<div class="loading-text">No data returned</div>';
}

// Load 24h sparklines for each coin sequentially to avoid rate limiting
async function fetchSparklines() {
  for (const coin of COINS) {
    try {
      const url = `https://api.coingecko.com/api/v3/coins/${coin.id}/market_chart?vs_currency=usd&days=1&interval=hourly`;
      const res = await fetch(url);
      if (!res.ok) continue;

      const data = await res.json();
      if (!data.prices || data.prices.length < 2) continue;

      const prices = data.prices.map(p => p[1]);
      const path = sparklinePath(prices, 120, 40);
      const isUp = prices[prices.length - 1] >= prices[0];
      const color = isUp ? '#22c55e' : '#ef4444';

      const svg = document.getElementById(`spark-${coin.id}`);
      if (svg && path) {
        svg.innerHTML = `<path d="${path}" stroke="${color}" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
    } catch (e) {
      // silently skip failed sparklines
    }
    // 350ms gap between each coin request to avoid rate limiting
    await new Promise(r => setTimeout(r, 350));
  }
}

// ══════════════════════════════════════════════
//  INIT
// ══════════════════════════════════════════════

// Allow pressing Enter in city input
document.getElementById('cityInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') fetchWeather();
});

// Initial data load
fetchWeather();
fetchCrypto();
updateTime();

// Auto-refresh crypto every 2 minutes
setInterval(fetchCrypto, 120_000);
setInterval(updateTime, 60_000);
