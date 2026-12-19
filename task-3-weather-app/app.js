'use strict';
/* SkyPulse: live weather dashboard built with fetch(), async/await and try/catch. */
const KEY = (window.OWM_API_KEY || '').trim();          // empty = use Open-Meteo (no key needed)
const $ = s => document.querySelector(s);
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const isPlace = p => p && typeof p === 'object' && typeof p.name === 'string' && isFinite(p.lat) && isFinite(p.lon);
let unit = store.get('sp.unit', 'c'), data = null, busy = false;
let favs = store.get('sp.favs', []).filter(isPlace);
let recents = store.get('sp.recent', []).filter(isPlace);

/* ---------- condition helpers (kinds: clear, partly, clouds, rain, storm, snow, fog) ---------- */
const WMO = {0:'clear sky',1:'mainly clear',2:'partly cloudy',3:'overcast',45:'fog',48:'rime fog',51:'light drizzle',53:'drizzle',55:'heavy drizzle',
  56:'freezing drizzle',57:'freezing drizzle',61:'light rain',63:'rain',65:'heavy rain',66:'freezing rain',67:'freezing rain',71:'light snow',73:'snow',75:'heavy snow',
  77:'snow grains',80:'rain showers',81:'rain showers',82:'violent showers',85:'snow showers',86:'snow showers',95:'thunderstorm',96:'thunderstorm with hail',99:'thunderstorm with hail'};
function kindWmo(c) {
  if (c === 0 || c === 1) return 'clear';
  if (c === 2) return 'partly';
  if (c === 3) return 'clouds';
  if (c === 45 || c === 48) return 'fog';
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  return c >= 95 ? 'storm' : 'clouds';
}
function kindOwm(id) {
  if (id >= 200 && id < 300) return 'storm';
  if (id >= 300 && id < 600) return 'rain';
  if (id >= 600 && id < 700) return 'snow';
  if (id >= 700 && id < 800) return 'fog';
  if (id === 800) return 'clear';
  return id <= 802 ? 'partly' : 'clouds';
}
const uvLabel = u => u < 3 ? 'Low' : u < 6 ? 'Moderate' : u < 8 ? 'High' : u < 11 ? 'Very high' : 'Extreme';
const usAqiLabel = a => a <= 50 ? 'Good' : a <= 100 ? 'Moderate' : a <= 150 ? 'Unhealthy for sensitive groups' : a <= 200 ? 'Unhealthy' : a <= 300 ? 'Very unhealthy' : 'Hazardous';
const OWM_AQI = ['', 'Good', 'Fair', 'Moderate', 'Poor', 'Very poor'];
const compass = d => d == null ? '' : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8];

/* ---------- animated SVG icons ---------- */
const CLOUD = c => `<path d='M18 48a10 10 0 0 1-1-20 14 14 0 0 1 27-3 11 11 0 0 1 2 23z' fill='${c || '#f4f7ff'}'/>`;
const SUN = `<g class='sun'><circle cx='32' cy='32' r='11' fill='#ffc933'/>` +
  [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<line x1='32' y1='11' x2='32' y2='17' transform='rotate(${a} 32 32)' stroke='#ffc933' stroke-width='3' stroke-linecap='round'/>`).join('') + `</g>`;
const MOON = `<path d='M40 12a19 19 0 1 0 13 31A16 16 0 0 1 40 12z' fill='#e8ecff'/>`;
function icon(k, day) {
  const lum = day ? SUN : MOON;
  let g;
  if (k === 'clear') g = lum;
  else if (k === 'partly') g = `<g transform='translate(-9 -11) scale(.8)'>${lum}</g>` + CLOUD();
  else if (k === 'clouds') g = CLOUD('#dfe6f3');
  else if (k === 'rain') g = CLOUD('#cfd8ea') + [22, 32, 42].map((x, i) => `<line class='drop' style='animation-delay:${i * .3}s' x1='${x}' y1='50' x2='${x - 3}' y2='58' stroke='#7fd1ff' stroke-width='3' stroke-linecap='round'/>`).join('');
  else if (k === 'storm') g = CLOUD('#aab4cc') + `<path class='bolt' d='M34 42l-7 11h6l-3 9 10-13h-6l4-7z' fill='#ffd84d'/>`;
  else if (k === 'snow') g = CLOUD('#e6edf8') + [22, 32, 42].map((x, i) => `<circle class='drop' style='animation-delay:${i * .35}s' cx='${x}' cy='54' r='2.6' fill='#fff'/>`).join('');
  else g = CLOUD('#cfd5de') + [50, 56].map((y, i) => `<line x1='${14 + i * 6}' y1='${y}' x2='${50 - i * 6}' y2='${y}' stroke='#e6eaf0' stroke-width='3' stroke-linecap='round'/>`).join('');
  return `<svg viewBox='0 0 64 64' class='ic' aria-hidden='true'>${g}</svg>`;
}

/* ---------- time helpers (all in the searched city's local time) ---------- */
const pad = n => String(n).padStart(2, '0');
const mins = hm => +hm.slice(0, 2) * 60 + +hm.slice(3, 5);
const fmtDur = m => Math.floor(m / 60) + 'h ' + pad(Math.round(m % 60)) + 'm';
const hmFromUnix = (s, tz) => { const d = new Date((s + tz) * 1000); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); };

/* ---------- network layer ---------- */
async function get(url) {
  const r = await fetch(url);
  let j = {};
  try { j = await r.json(); } catch (e) {}
  if (!r.ok) { const e = new Error(j.message || j.reason || r.statusText); e.status = r.status; throw e; }
  return j;
}
// City autocomplete (works with either provider)
async function suggest(text) {
  const q = encodeURIComponent(text);
  if (KEY) {
    const r = await get(`https://api.openweathermap.org/geo/1.0/direct?q=${q}&limit=5&appid=${KEY}`);
    return r.map(x => ({ name: x.name, country: x.country || '', region: x.state || '', lat: x.lat, lon: x.lon }));
  }
  const g = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${q}&count=5&language=en`);
  return (g.results || []).map(r => ({ name: r.name, country: r.country_code || '', region: r.admin1 || '', lat: r.latitude, lon: r.longitude }));
}
// OpenWeatherMap (needs API key): current weather + 5-day / 3-hour forecast + air pollution
async function owm(q) {
  const p = typeof q === 'string' ? 'q=' + encodeURIComponent(q) : `lat=${q.lat}&lon=${q.lon}`;
  const base = 'https://api.openweathermap.org/data/2.5/';
  const [w, f] = await Promise.all([get(`${base}weather?${p}&units=metric&appid=${KEY}`), get(`${base}forecast?${p}&units=metric&appid=${KEY}`)]);
  const tz = w.timezone, days = {};
  const air = await get(`${base}air_pollution?lat=${w.coord.lat}&lon=${w.coord.lon}&appid=${KEY}`).catch(() => null);
  f.list.forEach(it => {
    const l = new Date((it.dt + tz) * 1000), k = l.toISOString().slice(0, 10);
    const d = days[k] || (days[k] = { date: k, min: 99, max: -99, gap: 99, kind: 'clouds', pop: 0 });
    d.min = Math.min(d.min, it.main.temp_min); d.max = Math.max(d.max, it.main.temp_max);
    d.pop = Math.max(d.pop, Math.round((it.pop || 0) * 100));
    const gap = Math.abs(l.getUTCHours() - 12);
    if (gap < d.gap) { d.gap = gap; d.kind = kindOwm(it.weather[0].id); }
  });
  const forecast = Object.values(days).slice(0, 5);
  const now = new Date(Date.now() + tz * 1000);
  const aqiN = air && air.list && air.list[0] ? air.list[0].main.aqi : 0;
  return { place: { name: w.name, country: w.sys.country, lat: w.coord.lat, lon: w.coord.lon }, geo: false,
    temp: w.main.temp, feels: w.main.feels_like, desc: w.weather[0].description, kind: kindOwm(w.weather[0].id), isDay: w.weather[0].icon.endsWith('d'),
    hum: w.main.humidity, wind: w.wind.speed * 3.6, windDir: w.wind.deg, press: w.main.pressure, tz, uv: null,
    aqi: aqiN ? { value: aqiN + ' / 5', label: OWM_AQI[aqiN] } : null,
    sunrise: hmFromUnix(w.sys.sunrise, tz), sunset: hmFromUnix(w.sys.sunset, tz), nowMin: now.getUTCHours() * 60 + now.getUTCMinutes(),
    rain: forecast.length ? forecast[0].pop : null,
    hourly: f.list.slice(0, 8).map(it => { const l = new Date((it.dt + tz) * 1000); return { label: pad(l.getUTCHours()) + ':00', temp: it.main.temp, kind: kindOwm(it.weather[0].id), isDay: it.sys.pod === 'd', pop: Math.round((it.pop || 0) * 100) }; }),
    forecast };
}
// Open-Meteo (no key): geocoding + forecast + air quality
async function meteo(q) {
  let place;
  if (typeof q === 'string') {
    const g = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=en`);
    if (!g.results || !g.results.length) { const e = new Error('City not found'); e.status = 404; throw e; }
    const r = g.results[0]; place = { name: r.name, country: r.country_code || '', lat: r.latitude, lon: r.longitude };
  } else place = q;
  const { lat, lon } = place;
  const [w, aq] = await Promise.all([
    get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m` +
      `&hourly=temperature_2m,weather_code,is_day,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max&timezone=auto&forecast_days=7`),
    get(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi`).catch(() => null)
  ]);
  const c = w.current, h = w.hourly, dly = w.daily;
  const hs = c.time.slice(0, 13) + ':00';
  let i0 = h.time.findIndex(x => x >= hs); if (i0 < 0) i0 = 0;
  const hourly = h.time.slice(i0, i0 + 24).map((tm, j) => { const i = i0 + j; return { label: tm.slice(11, 16), temp: h.temperature_2m[i], kind: kindWmo(h.weather_code[i]), isDay: !!h.is_day[i], pop: h.precipitation_probability[i] }; });
  const aqv = aq && aq.current ? aq.current.us_aqi : null;
  return { place, geo: false, temp: c.temperature_2m, feels: c.apparent_temperature, desc: WMO[c.weather_code] || 'unknown',
    kind: kindWmo(c.weather_code), isDay: !!c.is_day, hum: c.relative_humidity_2m, wind: c.wind_speed_10m, windDir: c.wind_direction_10m, press: c.surface_pressure,
    tz: w.utc_offset_seconds, uv: dly.uv_index_max[0], aqi: aqv == null ? null : { value: Math.round(aqv), label: usAqiLabel(aqv) },
    sunrise: dly.sunrise[0].slice(11, 16), sunset: dly.sunset[0].slice(11, 16), nowMin: mins(c.time.slice(11, 16)), rain: dly.precipitation_probability_max[0], hourly,
    forecast: dly.time.map((tm, i) => ({ date: tm, min: dly.temperature_2m_min[i], max: dly.temperature_2m_max[i], kind: kindWmo(dly.weather_code[i]), pop: dly.precipitation_probability_max[i] })) };
}

/* ---------- UI ---------- */
const cv = c => unit === 'c' ? c : c * 9 / 5 + 32;
const t = c => Math.round(cv(c)) + '°';
const localTime = tz => new Date(Date.now() + tz * 1000).toLocaleString('en-GB', { timeZone: 'UTC', weekday: 'long', hour: '2-digit', minute: '2-digit' });
const dayName = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
const pop = v => v == null ? '' : v + '%';
const same = (a, b) => a.name === b.name && a.country === b.country;

function setStatus(type, text) {
  const s = $('#status');
  s.className = type || ''; s.textContent = '';
  if (type === 'loading') { const sp = document.createElement('div'); sp.className = 'spin'; s.append(sp, 'Fetching live weather...'); }
  else if (type === 'error') s.append('⚠ ' + text);
}
function message(e, q) {
  if (e.status === 404) return typeof q === 'string' ? `We couldn’t find “${q}”. Check the spelling or try another city.` : 'That location could not be found.';
  if (e.status === 401) return 'The OpenWeatherMap API key is invalid or not active yet. New keys can take up to two hours to start working.';
  if (e.status === 429) return 'Too many requests. Please wait a minute and try again.';
  if (e instanceof TypeError || !navigator.onLine) return 'Network problem. Check your internet connection and try again.';
  return 'Something went wrong while loading the weather. Please try again.';
}
function render() {
  const d = data; if (!d) return;
  const f0 = d.forecast[0], name = d.place.name + (d.place.country ? ', ' + d.place.country : '');
  document.body.dataset.sky = (d.kind === 'partly' ? 'clouds' : d.kind) + (d.isDay ? '-day' : '-night');
  $('#city').textContent = name;
  $('#time').textContent = 'Local time: ' + localTime(d.tz);
  $('#bigicon').innerHTML = icon(d.kind, d.isDay);
  $('#temp').textContent = t(d.temp);
  $('#desc').textContent = d.desc;
  $('#feels').textContent = 'Feels like ' + t(d.feels);
  $('#hilo').textContent = `High ${t(f0.max)} · Low ${t(f0.min)}`;
  $('#m-hum').textContent = d.hum + '%';
  $('#m-wind').textContent = (unit === 'c' ? Math.round(d.wind) + ' km/h' : Math.round(d.wind / 1.609) + ' mph') + (d.windDir == null ? '' : ' ' + compass(d.windDir));
  $('#m-press').textContent = Math.round(d.press) + ' hPa';
  $('#upd').textContent = 'Updated ' + d.updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const saved = favs.some(p => same(p, d.place));
  const fb = $('#fav'); fb.hidden = d.geo; fb.setAttribute('aria-pressed', saved); fb.textContent = saved ? '★ Saved' : '☆ Save';

  $('#hours').innerHTML = d.hourly.map((h, i) => `<div class='hr'><span>${i ? h.label : 'Now'}</span>${icon(h.kind, h.isDay)}<b>${t(h.temp)}</b><small>${pop(h.pop)}</small></div>`).join('');

  const tile = (l, v, s) => `<div class='tile'><span>${l}</span><b>${v}</b><small>${s || '&nbsp;'}</small></div>`;
  $('#tiles').innerHTML = tile('UV index', d.uv == null ? '—' : Math.round(d.uv), d.uv == null ? 'Not available' : uvLabel(d.uv) + ' (today’s peak)') +
    tile('Air quality', d.aqi ? d.aqi.value : '—', d.aqi ? d.aqi.label : 'Not available') +
    tile('Rain chance', d.rain == null ? '—' : d.rain + '%', 'today') +
    tile('Wind direction', d.windDir == null ? '—' : compass(d.windDir), d.windDir == null ? '' : Math.round(d.windDir) + '°') +
    tile('Sunrise', d.sunrise, '') + tile('Sunset', d.sunset, '');
  const sr = mins(d.sunrise), ss = mins(d.sunset), span = Math.max(ss - sr, 1);
  const pr = Math.min(1, Math.max(0, (d.nowMin - sr) / span)), up = d.nowMin >= sr && d.nowMin <= ss;
  $('#daylight').innerHTML = `<p><span>Daylight: ${fmtDur(span)}</span><span>${up ? 'Sun is up' : 'Sun is down'}</span></p>` +
    `<div class='track${up ? '' : ' night'}' role='img' aria-label='${up ? 'Sun is up' : 'Sun is down'}, ${Math.round(pr * 100)}% of daylight elapsed'><i style='width:${pr * 100}%'></i><em style='left:${pr * 100}%'></em></div>`;

  $('#fch').textContent = d.forecast.length + '-day forecast';
  $('#days').innerHTML = d.forecast.map((f, i) => `<article class='day'><b>${i ? dayName(f.date) : 'Today'}</b>${icon(f.kind, true)}<span class='hi'>${t(f.max)}</span><span class='lo'>${t(f.min)}</span><small>${pop(f.pop)}</small></article>`).join('');
  trend(d.forecast);
  ['#now', '#hourly', '#details', '#fc'].forEach(s => { $(s).hidden = false; });
  document.title = `${t(d.temp)} ${d.place.name} | SkyPulse`;
}
function trend(f) {
  const mx = f.map(d => cv(d.max)), mn = f.map(d => cv(d.min)), all = mx.concat(mn);
  const lo = Math.min(...all), hi = Math.max(...all), r = hi - lo || 1;
  const X = i => 20 + i * (260 / (f.length - 1 || 1)), Y = v => 18 + (hi - v) / r * 40;
  const line = (a, c, dy) => `<polyline points='${a.map((v, i) => X(i) + ',' + Y(v)).join(' ')}' fill='none' stroke='${c}' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/>` +
    a.map((v, i) => `<circle cx='${X(i)}' cy='${Y(v)}' r='3.5' fill='${c}'/><text x='${X(i)}' y='${Y(v) + dy}'>${Math.round(v)}°</text>`).join('');
  $('#trend').innerHTML = `<svg viewBox='0 0 300 78' role='img' aria-label='High and low temperature trend'>${line(mx, '#ffb347', -8)}${line(mn, '#7fd1ff', 16)}</svg>` +
    `<p class='legend'><i style='background:#ffb347'></i>High <i style='background:#7fd1ff'></i>Low</p>`;
}
function chips(el, list, kind, star) {
  el.replaceChildren(...list.map((p, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.i = i; b.dataset.k = kind;
    const dup = list.some((o, j) => j !== i && o.name === p.name);   // disambiguate e.g. London, GB vs London, CA
    b.textContent = (star ? '★ ' : '') + p.name + (dup && p.country ? ', ' + p.country : '');
    b.title = p.name + (p.country ? ', ' + p.country : '');
    return b;
  }));
}
function lists() { chips($('#favs'), favs, 'fav', true); chips($('#recent'), recents, 'rec', false); }
// Reverse geocoding: coordinates -> city name (free, no key, CORS enabled)
async function reverseGeo(lat, lon) {
  try {
    const r = await get(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
    return { name: r.city || r.locality || r.principalSubdivision || '', country: r.countryCode || '' };
  } catch (e) { return { name: '', country: '' }; }
}
async function load(q, quiet) {
  if (busy) return;
  busy = true;
  if (!quiet) setStatus('loading');
  $('.go').disabled = true;
  try {
    const d = await (KEY ? owm(q) : meteo(q));
    if (typeof q === 'object' && q.geo) {
      d.geo = true;
      // Turn the GPS coordinates into a real place name (falls back to "Your location" if the lookup fails)
      const rg = await reverseGeo(q.lat, q.lon);
      d.place = { name: rg.name || 'Your location', country: rg.country || '', lat: q.lat, lon: q.lon };
    }
    d.updated = new Date(); data = d;
    render(); setStatus('');
    if (!d.geo) {
      recents = [d.place].concat(recents.filter(p => !same(p, d.place))).slice(0, 6);
      store.set('sp.recent', recents); store.set('sp.last', d.place); lists();
    }
  } catch (e) { if (!quiet || !data) setStatus('error', message(e, q)); }
  finally { busy = false; $('.go').disabled = false; }
}

/* ---------- autocomplete ---------- */
const sg = $('#sugg'), qi = $('#q');
let sItems = [], sActive = -1, sSeq = 0, sTimer = 0;
function closeSugg() { sg.hidden = true; qi.setAttribute('aria-expanded', 'false'); qi.removeAttribute('aria-activedescendant'); sActive = -1; }
function markActive() {
  [...sg.children].forEach((li, i) => li.setAttribute('aria-selected', i === sActive));
  if (sActive >= 0) qi.setAttribute('aria-activedescendant', 'sg' + sActive); else qi.removeAttribute('aria-activedescendant');
}
function showSugg(items) {
  sItems = items; sActive = -1;
  if (!items.length) return closeSugg();
  sg.replaceChildren(...items.map((p, i) => {
    const li = document.createElement('li'), s = document.createElement('small');
    li.id = 'sg' + i; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', 'false'); li.dataset.i = i;
    li.append(p.name); s.textContent = [p.region, p.country].filter(Boolean).join(', '); li.append(s);
    return li;
  }));
  sg.hidden = false; qi.setAttribute('aria-expanded', 'true');
}
function pick(p) { qi.value = p.name; closeSugg(); load({ name: p.name, country: p.country, lat: p.lat, lon: p.lon }); }
qi.addEventListener('input', () => {
  clearTimeout(sTimer);
  const v = qi.value.trim();
  if (v.length < 2) { sSeq++; return closeSugg(); }
  const my = ++sSeq;
  sTimer = setTimeout(async () => {
    try { const items = await suggest(v); if (my === sSeq) showSugg(items); } catch (e) { if (my === sSeq) closeSugg(); }
  }, 250);
});
qi.addEventListener('keydown', e => {
  if (sg.hidden) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); sActive = (sActive + 1) % sItems.length; markActive(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); sActive = (sActive - 1 + sItems.length) % sItems.length; markActive(); }
  else if (e.key === 'Enter' && sActive >= 0) { e.preventDefault(); pick(sItems[sActive]); }
  else if (e.key === 'Escape') closeSugg();
});
sg.addEventListener('mousedown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); pick(sItems[+li.dataset.i]); } });
document.addEventListener('click', e => { if (!e.target.closest('.field')) closeSugg(); });

/* ---------- events ---------- */
$('#src').textContent = KEY ? 'OpenWeatherMap' : 'Open-Meteo';
$('#year').textContent = new Date().getFullYear();
$('#form').addEventListener('submit', e => {
  e.preventDefault(); sSeq++; clearTimeout(sTimer); closeSugg();
  const q = qi.value.trim();
  if (!q) return setStatus('error', 'Please type a city name first.');
  load(q);
});
function chipClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  const p = (b.dataset.k === 'fav' ? favs : recents)[+b.dataset.i];
  if (p) { qi.value = p.name; load(p); }
}
$('#recent').addEventListener('click', chipClick);
$('#favs').addEventListener('click', chipClick);
$('#fav').addEventListener('click', () => {
  if (!data || data.geo) return;
  favs = favs.some(p => same(p, data.place)) ? favs.filter(p => !same(p, data.place)) : [data.place].concat(favs).slice(0, 8);
  store.set('sp.favs', favs); lists(); render();
});
$('#refresh').addEventListener('click', () => { if (data) load(data.geo ? { lat: data.place.lat, lon: data.place.lon, geo: true } : data.place); });
$('#geo').addEventListener('click', () => {
  if (!navigator.geolocation) return setStatus('error', 'Your browser does not support location.');
  setStatus('loading');
  navigator.geolocation.getCurrentPosition(p => load({ lat: p.coords.latitude, lon: p.coords.longitude, name: 'Your location', country: '', geo: true }), () => setStatus('error', 'Location permission was denied. Search for a city instead.'));
});
document.querySelectorAll('.units button').forEach(b => {
  b.setAttribute('aria-pressed', b.dataset.u === unit);
  b.addEventListener('click', () => {
    unit = b.dataset.u; store.set('sp.unit', unit);
    document.querySelectorAll('.units button').forEach(x => x.setAttribute('aria-pressed', x === b));
    render();
  });
});
// Keep the data fresh: refresh every 10 minutes while the tab is visible
setInterval(() => { if (data && !document.hidden) load(data.geo ? { lat: data.place.lat, lon: data.place.lon, geo: true } : data.place, true); }, 600000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && data && Date.now() - data.updated > 600000) $('#refresh').click(); });

lists();
const last = store.get('sp.last', null);
load(isPlace(last) ? last : 'London');
