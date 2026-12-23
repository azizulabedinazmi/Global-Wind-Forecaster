'use strict';
const $ = id => document.getElementById(id), W = 360, H = 181, COLS = 6, RAD = Math.PI / 180;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const S = { view: 'compare', scene: 0, t: 0, playing: false, lat: 30, lon: 60, zoom: 1, split: .5, spot: null, dirty: true };
let motion = !calm; // people who ask for less motion get none until they press Play
let D, gl, prog, U = {}, tex = {}, fields = {}, horizon, cw, ch, dpr, R, cx, cy, parts = [];
const lines = $('lines').getContext('2d'), wind = $('wind').getContext('2d');

const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D ai, real; uniform vec2 c; uniform float R, t, split, stepAi, dpr; uniform vec3 view; uniform int mode; out vec4 o;
vec2 frame(sampler2D s, vec2 p, float f, float st) {
  ivec2 at = ivec2(int(mod(f, 6.)) * 360, int(f / 6.) * 181); vec2 b = floor(p), w = p - b; ivec2 i = ivec2(b);
  int x0 = (i.x % 360 + 360) % 360, x1 = (x0 + 1) % 360, y0 = clamp(i.y, 0, 180), y1 = min(y0 + 1, 180);
  vec2 a = mix(mix(texelFetch(s, at + ivec2(x0, y0), 0).rg, texelFetch(s, at + ivec2(x1, y0), 0).rg, w.x), mix(texelFetch(s, at + ivec2(x0, y1), 0).rg, texelFetch(s, at + ivec2(x1, y1), 0).rg, w.x), w.y);
  return (a * 255. - 128.) * st;
}
vec2 uv(sampler2D s, vec2 p, float st) { float f = min(floor(t), 39.); return mix(frame(s, p, f, st), frame(s, p, f + 1., st), t - f); }
vec3 ramp(float x) {
  vec3 k[8] = vec3[8](vec3(.027,.078,.149), vec3(.051,.227,.361), vec3(.067,.439,.498), vec3(.212,.690,.561), vec3(.788,.863,.478), vec3(.969,.753,.290), vec3(.937,.435,.235), vec3(.710,.122,.306));
  x = clamp(x, 0., .9999) * 7.; int i = int(x); return mix(k[i], k[i + 1], fract(x));
}
vec3 viridis(float x) { vec3 k[6] = vec3[6](vec3(.267,.004,.329), vec3(.255,.267,.529), vec3(.165,.471,.557), vec3(.133,.659,.518), vec3(.478,.820,.318), vec3(.992,.906,.145)); x = clamp(x, 0., .9999) * 5.; int i = int(x); return mix(k[i], k[i + 1], fract(x)); }
vec3 magma(float x) { vec3 k[5] = vec3[5](vec3(.030,.035,.09), vec3(.318,.071,.486), vec3(.718,.216,.475), vec3(.988,.537,.380), vec3(.988,.992,.749)); x = clamp(x, 0., .9999) * 4.; int i = int(x); return mix(k[i], k[i + 1], fract(x)); }
void main() {
  vec2 q = vec2(gl_FragCoord.x - c.x, gl_FragCoord.y - c.y) / R; float r = length(q);
  if (r > 1.) { float g = exp(-(r - 1.) * 14.) * .55; o = vec4(vec3(.25, .85, .85) * g, g); return; }
  float z = sqrt(1. - r * r), sl = sin(view.x), cl = cos(view.x);
  float lat = asin(clamp(z * sl + q.y * cl, -1., 1.)), lon = view.y + atan(q.x, z * cl - q.y * sl);
  vec2 p = vec2(mod(degrees(lon), 360.), 90. - degrees(lat)); vec3 col;
  if (mode == 0) col = ramp(length(gl_FragCoord.x < split ? uv(ai, p, stepAi) : uv(real, p, stepAi)) / 25.);
  else if (mode == 1) { ivec2 i = ivec2(int(p.x + .5) % 360, int(p.y + .5)); col = viridis(texelFetch(ai, i, 0).r * 255. / 40.); }
  else col = magma(sqrt(length(uv(ai, p, stepAi)) / 6.));
  float edge = smoothstep(1., 1. - 1.5 * dpr / R, r); col *= .72 + .28 * z; col += vec3(.12, .5, .55) * pow(1. - z, 4.) * .6; o = vec4(col * edge, edge);
}`;
function initGL() {
  gl = $('gl').getContext('webgl2', { antialias: false, premultipliedAlpha: true }); if (!gl) return false;
  const sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; };
  prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.;gl_Position=vec4(p,0,1);}')); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog); gl.useProgram(prog);
  for (const n of ['ai', 'real', 'c', 'R', 't', 'split', 'stepAi', 'dpr', 'view', 'mode']) U[n] = gl.getUniformLocation(prog, n);
  gl.bindVertexArray(gl.createVertexArray()); gl.uniform1i(U.ai, 0); gl.uniform1i(U.real, 1); return true;
}
async function load(name, ext = 'webp') {
  if (fields[name]) return fields[name];
  return fields[name] = (async () => {
    const b = await createImageBitmap(await (await fetch(`${name}.${ext}`)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0);
    const px = x.getImageData(0, 0, b.width, b.height).data, T = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, b.width, b.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(px.buffer));
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return { px, T, w: b.width };
  })();
}
function sample(f, lat, lon, step, t = S.t) { // bilinear in space, linear in time
  const x = ((lon % W) + W) % W, y = Math.min(179.999, Math.max(0, 90 - lat)), i = x | 0, j = y | 0, a = x - i, b = y - j, i1 = (i + 1) % W, f0 = Math.min(39, t | 0), m = t - f0; let u = 0, v = 0;
  for (let k = 0; k < 2; k++) { const F = f0 + k, ox = F % COLS * W, oy = (F / COLS | 0) * H, wt = k ? m : 1 - m; if (!wt) continue;
    for (const [q, r, w] of [[i, j, (1 - a) * (1 - b)], [i1, j, a * (1 - b)], [i, j + 1, (1 - a) * b], [i1, j + 1, a * b]]) { const p = ((oy + r) * f.w + ox + q) * 4; u += f.px[p] * w * wt; v += f.px[p + 1] * w * wt; } }
  return [(u - 128) * step, (v - 128) * step];
}
let sl, cl; const trig = () => { sl = Math.sin(S.lat * RAD); cl = Math.cos(S.lat * RAD); };
function project(lat, lon) { const a = lat * RAD, l = (lon - S.lon) * RAD, ca = Math.cos(a), sa = Math.sin(a), co = Math.cos(l); return [cx + R * ca * Math.sin(l), cy - R * (cl * sa - sl * ca * co), sl * sa + cl * ca * co]; }
function unproject(px, py) { const x = (px - cx) / R, y = (cy - py) / R, r = x * x + y * y; if (r > 1) return null; const z = Math.sqrt(1 - r); return [Math.asin(z * sl + y * cl) / RAD, S.lon + Math.atan2(x, z * cl - y * sl) / RAD]; }
let now = {}; // the current fields
const mapOnly = () => S.view === 'trust' || S.view === 'live';
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1); cw = innerWidth; ch = innerHeight;
  for (const id of ['gl', 'lines', 'wind']) { const c = $(id); c.width = cw * dpr; c.height = ch * dpr; } lines.setTransform(dpr, 0, 0, dpr, 0, 0); wind.setTransform(dpr, 0, 0, dpr, 0, 0);
  const small = cw <= 820; cx = small ? cw / 2 : cw / 2 + Math.min(150, Math.max(0, (cw - 1000) / 2)); cy = small ? ch * .3 : ch / 2 - 34; S.base = small ? Math.min(cw * .46, ch * .25) : Math.min((ch - 170) / 2, (cw - 400) / 2.1);
  parts = Array.from({ length: small ? 1300 : 3600 }, () => ({ age: 1e9 })); if (!S.moved) S.split = cx / cw; placeSplit(); S.dirty = true;
}
function drawGlobe() {
  R = S.base * S.zoom; trig(); gl.viewport(0, 0, cw * dpr, ch * dpr); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); if (!now.a) return;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, now.a.T); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, (now.b || now.a).T);
  gl.uniform2f(U.c, cx * dpr, (ch - cy) * dpr); gl.uniform1f(U.R, R * dpr); gl.uniform1f(U.t, S.t); gl.uniform1f(U.split, splitX() * dpr); gl.uniform1f(U.stepAi, now.step); gl.uniform1f(U.dpr, dpr); gl.uniform3f(U.view, S.lat * RAD, S.lon * RAD, 0); gl.uniform1i(U.mode, now.mode); gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function drawLines() {
  lines.clearRect(0, 0, cw, ch); lines.lineWidth = 1; lines.strokeStyle = mapOnly() ? '#ffffffcc' : '#eafffb99'; lines.beginPath();
  for (const c of D.coast) { let on = false; for (let i = 0; i < c.length; i += 2) { const p = project(c[i + 1], c[i]); if (p[2] > 0) { on ? lines.lineTo(p[0], p[1]) : lines.moveTo(p[0], p[1]); on = true; } else on = false; } } lines.stroke();
  const mark = (lat, lon, col) => { const p = project(lat, lon); if (p[2] <= 0) return; lines.strokeStyle = col; lines.lineWidth = 2; lines.beginPath(); lines.arc(p[0], p[1], 7, 0, 7); lines.stroke(); lines.beginPath(); lines.arc(p[0], p[1], 1.6, 0, 7); lines.stroke(); };
  const s = D.scenes[S.scene]; if (S.view === 'compare' && s.day) mark(s.lat, s.lon, '#ffffff'); if (S.view === 'butterfly') mark(23.8, 90.4, '#5ff0d0'); if (S.spot) mark(S.spot[0], S.spot[1], mapOnly() ? '#02070d' : '#ffc14d');
}
const splitX = () => S.split * cw;
function drawWind(moved) {
  if (moved || !motion) wind.clearRect(0, 0, cw, ch); else { wind.globalCompositeOperation = 'destination-in'; wind.fillStyle = 'rgba(0,0,0,.93)'; wind.fillRect(0, 0, cw, ch); wind.globalCompositeOperation = 'source-over'; }
  if (S.view !== 'compare' || !now.a || !motion) return;
  wind.lineWidth = 1.05; wind.strokeStyle = '#ffffffb0'; wind.beginPath(); const sx = splitX(), k = .028 / Math.sqrt(S.zoom), box = Math.min(1, Math.hypot(cw, ch) / 2 / R);
  for (const p of parts) {
    if (p.age++ > p.life || p.age > 1e6) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * box, g = unproject(cx + Math.cos(a) * r * R, cy + Math.sin(a) * r * R); if (!g) continue; p.lat = g[0]; p.lon = g[1]; p.age = 0; p.life = 40 + Math.random() * 70; }
    const a = project(p.lat, p.lon); if (a[2] < .06) { p.age = 1e9; continue; }
    const w = sample(a[0] < sx ? now.a : now.b, p.lat, p.lon, now.step); p.lat += w[1] * k; p.lon += w[0] * k / Math.max(.12, Math.cos(p.lat * RAD)); if (Math.abs(p.lat) > 88) { p.age = 1e9; continue; }
    const b = project(p.lat, p.lon); if (b[2] < .06 || (a[0] < sx) !== (b[0] < sx)) { p.age = 1e9; continue; } wind.moveTo(a[0], a[1]); wind.lineTo(b[0], b[1]);
  } wind.stroke();
}
const at = (a, t) => { const i = t - 1; if (i <= 0) return a[0] * t; const k = Math.min(38, i | 0); return a[k] + (a[k + 1] - a[k]) * (i - k); };
const days = x => x >= 10 ? '10 or more' : `${+x.toFixed(x % 1 ? 1 : 0)}`;
function hud() {
  const s = D.scenes[S.scene], d = S.t / 4, start = S.view === 'butterfly' ? D.scenes[0].start : s.start, when = new Date(Date.parse(start + ':00Z') + S.t * 216e5); $('hud').hidden = mapOnly();
  $('lead').textContent = S.t < .5 ? 'Start' : `${d.toFixed(1)} days ahead`; $('date').textContent = when.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC';
  $('err').textContent = S.view === 'compare' ? `typical error by now: ${at(D.error.model, S.t).toFixed(1)} m/s` : `change so far: ${at(D.butterfly['1.0K'], S.t).toPrecision(2)} m/s`; $('t').value = S.t; $('t').setAttribute('aria-valuetext', $('lead').textContent); spot();
}
function spot() {
  const p = S.spot; $('spot').hidden = !p || !now.a; if (!p) return; const lon = ((p[1] + 540) % 360 + 360) % 360 - 180, name = `${Math.abs(p[0]).toFixed(1)}°${p[0] < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(1)}°${lon < 0 ? 'W' : 'E'}`;
  if (S.view === 'live') { $('spot').hidden = true; return live(p[0], lon, name); }
  if (S.view === 'trust') { const h = horizon.px[((Math.round(90 - p[0]) * W) + (Math.round(p[1]) % W + W) % W) * 4] / 4; $('spot').innerHTML = `<div style="grid-column:1/3"><span class="big real">${days(h)} day${h === 1 ? '' : 's'}</span>of useful wind forecast</div>`; $('spotname').textContent = name; return; }
  const v = f => Math.hypot(...sample(f, p[0], p[1], now.step)), one = (c, l, x) => `<div><span class="${c} small">${l}</span><span class="big num">${x.toFixed(1)}</span>m/s, ${Math.round(x * 3.6)} km/h</div>`;
  $('spot').innerHTML = S.view === 'compare' ? one('ai', 'AI forecast', v(now.a)) + one('real', 'What happened', v(now.b)) : `<div style="grid-column:1/3"><span class="big num">${v(now.a).toFixed(2)} m/s</span>changed by the extra warmth</div>`; $('spotname').textContent = name;
}
// Live wind for one place, from Open-Meteo (open-meteo.com). Nothing is asked until the Live tab is open.
const seen = new Map(), NESW = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']; let asked = '';
async function ask(url) { const r = await fetch(url, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw Error(r.status); return r.json(); }
async function live(lat, lon, name) {
  const la = Math.round(lat * 4) / 4, lo = Math.round(lon * 4) / 4, key = la + ',' + lo, title = S.place && S.place.key === key ? S.place.name : name; if (asked === key) return; asked = key;
  $('liveplace').textContent = title; $('livenow').textContent = '…'; $('livetext').textContent = 'Asking for the latest forecast'; $('livechart').innerHTML = '';
  try {
    if (!seen.has(key)) seen.set(key, await ask(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&hourly=wind_speed_10m,wind_direction_10m&wind_speed_unit=ms&forecast_days=12&models=ecmwf_aifs025_single&timeformat=unixtime`));
    if (asked !== key) return; const h = seen.get(key).hourly, t0 = Date.now() / 1000, i = h.time.findIndex(t => t > t0) - 1, v = h.wind_speed_10m.slice(i, i + 241), n = v.findIndex(x => x === null), w = n < 0 ? v : v.slice(0, n); if (i < 0 || w.length < 24) throw Error('no data');
    const top = Math.max(...w), k = w.indexOf(top), when = new Date((h.time[i] + k * 3600) * 1000).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), hz = horizon.px[((Math.round(90 - lat) * W) + (Math.round(lon) % W + W) % W) * 4] / 4;
    $('livenow').textContent = w[0].toFixed(1); $('livetext').textContent = `m/s now, from the ${NESW[Math.round(h.wind_direction_10m[i] / 45) % 8]}. Strongest in the next ten days: ${top.toFixed(1)} m/s on ${when}.`;
    const m = Math.max(10, top * 1.1), X = j => 22 + j / 240 * 274, Y = x => 74 - x / m * 66, tick = m > 25 ? 20 : m > 12 ? 10 : 5;
    $('livechart').innerHTML = `<svg viewBox="0 0 300 92" width="100%" role="img" aria-label="Wind for the next ten days"><path d="M22 74H296M22 ${Y(tick)}H296" stroke="#7fe6d633"/><text x="0" y="78">0</text><text x="0" y="${Y(tick) + 4}">${tick}</text><path d="M${w.map((x, j) => X(j).toFixed(1) + ' ' + Y(x).toFixed(1)).join('L')}" fill="none" stroke="#ffc14d" stroke-width="2" stroke-linejoin="round"/>${[0, 2, 4, 6, 8, 10].map(d => `<text x="${X(d * 24)}" y="90" text-anchor="${d === 10 ? 'end' : d ? 'middle' : 'start'}">${d ? d + (d === 10 ? ' days' : '') : 'now'}</text>`).join('')}</svg>`;
    $('livetrust').textContent = `In my 2022 test, the small model beat the average wind here for ${days(hz)} day${hz === 1 ? '' : 's'}. This live forecast comes from a different, larger model.`;
  } catch (e) { if (asked !== key) return; asked = ''; seen.delete(key); $('livenow').textContent = '–'; $('livetext').textContent = 'The live forecast did not load. Tap the place again in a moment.'; }
}
async function find(e) {
  e.preventDefault(); const q = $('q').value.trim(), box = $('found'); if (q.length < 2) return; box.textContent = 'Searching…';
  try {
    const r = (await ask(`https://geocoding-api.open-meteo.com/v1/search?count=4&language=en&name=${encodeURIComponent(q)}`)).results || []; box.textContent = r.length ? '' : 'No place with that name.';
    for (const x of r) { const b = document.createElement('button'), name = [x.name, x.admin1, x.country].filter((a, i, l) => a && l.indexOf(a) === i).join(', '); b.type = 'button'; b.textContent = name; b.onclick = () => { S.place = { name, key: Math.round(x.latitude * 4) / 4 + ',' + Math.round(x.longitude * 4) / 4 }; asked = ''; S.spot = [x.latitude, x.longitude]; S.lat = x.latitude * .8; S.lon = x.longitude; S.zoom = Math.max(S.zoom, 1.6); S.dirty = S.lined = true; box.textContent = ''; spot(); }; box.append(b); }
  } catch { box.textContent = 'The search did not answer. Try again in a moment.'; }
}
function placeSplit() { $('split').style.left = splitX() + 'px'; $('split').setAttribute('aria-valuenow', Math.round(S.split * 100)); }
let last = '', req = 0, clock = 0;
function loop(ms) {
  const dt = Math.min(.5, (ms - clock) / 1000 || 0); clock = ms;
  if (S.playing) { S.t += dt * 2.2; // ten days in 18 seconds
    if (S.view === 'butterfly' && !S.held) S.lon -= dt * 7; // follow the change westwards
    if (S.t >= 40) { S.t = 40; play(false); } S.dirty = true; hud(); }
  const v = [S.lat, S.lon, S.zoom, cw, ch, S.view].join(), moved = v !== last; if (S.dirty || moved) { drawGlobe(); if (moved || S.lined) { drawLines(); S.lined = false; } last = v; S.dirty = false; } drawWind(moved); requestAnimationFrame(loop);
}
function play(on) { S.playing = on; $('play').textContent = on ? '❚❚' : '▶'; $('play').setAttribute('aria-label', on ? 'Pause' : 'Play'); }
async function show(view, scene = S.scene, turn = true) {
  const id = ++req; S.view = view; S.scene = scene; const s = D.scenes[scene]; for (const b of document.querySelectorAll('[role=tab]')) { const on = b.id === 't-' + view; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $('p-' + b.id.slice(2)).hidden = !on; }
  [...$('scenes').children].forEach((b, i) => b.setAttribute('aria-pressed', i === scene)); $('split').hidden = view !== 'compare'; $('time').hidden = mapOnly(); $('side').classList.toggle('tall', mapOnly()); $('spotname').hidden = view === 'live';
  $('story').textContent = s.day ? `${s.title} reached ${s.place.replace(/^(?=Isle|Barishal)/, 'the ')} on ${new Date(s.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}. This forecast was made five days before. Strongest wind within 500 km of landfall that day: ${s.forecast_max} m/s in the forecast, ${s.real_max} m/s in ERA5. Both are far below the gusts people felt, because the grid is about 100 km wide.` : 'The first ten days of 2022. On day 5 the forecast has the big North Atlantic storm almost right. By day 10 the storm is in the wrong place.';
  $('load').firstChild.textContent = 'Loading the wind…'; const slow = setTimeout(() => $('load').classList.remove('off'), 350);
  let n; try { n = view === 'compare' ? { a: await load(s.id + '_ai'), b: await load(s.id + '_real'), step: D.step, mode: 0 } : mapOnly() ? { a: horizon = await load('horizon', 'png'), step: 1, mode: 1 } : { a: await load('butterfly'), step: .05, mode: 2 }; } catch (e) { clearTimeout(slow); $('load').classList.remove('off'); $('load').firstChild.textContent = 'The wind did not load. Check your connection and reload.'; throw e; }
  clearTimeout(slow); if (id !== req) return; now = n; $('load').classList.add('off'); parts.forEach(p => p.age = 1e9);
  if (turn) { play(false); if (view === 'compare') { S.lat = s.day ? s.lat * .8 : s.lat; S.lon = s.lon; S.zoom = s.day ? 1.7 : 1; S.t = 0; S.moved = false; S.split = cx / cw; placeSplit(); } if (view === 'butterfly') { S.lat = 25; S.lon = 90; S.zoom = 1; S.t = 0; S.held = false; } if (view === 'trust') S.zoom = 1; if (view === 'live') { S.t = 0; S.spot ||= [23.8, 90.4]; S.lat = S.spot[0] * .8; S.lon = S.spot[1]; } if (!calm && !mapOnly()) play(true); }
  history.replaceState(null, '', view === 'compare' ? '#' + s.id : '#' + view); S.dirty = S.lined = true; hud();
}
function zoom(k) { S.zoom = Math.min(6, Math.max(.7, S.zoom * k)); }
function events() {
  const g = $('gl'), P = new Map(); let moved = 0, pinch = 0;
  g.onpointerdown = e => { S.held = true; g.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; pinch = 0; g.classList.add('drag'); };
  g.onpointermove = e => { const q = P.get(e.pointerId); if (!q) return; const dx = e.clientX - q[0], dy = e.clientY - q[1]; P.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
    if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(d / pinch); pinch = d; return; } S.lon -= dx / R / RAD; S.lat = Math.max(-89, Math.min(89, S.lat + dy / R / RAD)); };
  g.onpointerup = g.onpointercancel = e => { P.delete(e.pointerId); pinch = 0; g.classList.remove('drag'); if (moved < 6 && e.type === 'pointerup') { S.spot = unproject(e.clientX, e.clientY); if (!S.spot) $('spotname').textContent = 'Tap the globe to read the wind anywhere.'; S.dirty = S.lined = true; spot(); } };
  g.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0012)); }, { passive: false });
  g.onkeydown = e => { const k = { ArrowLeft: [0, -5], ArrowRight: [0, 5], ArrowUp: [5, 0], ArrowDown: [-5, 0] }[e.key]; if (k) { S.lat = Math.max(-89, Math.min(89, S.lat + k[0])); S.lon += k[1]; e.preventDefault(); } };
  const s = $('split'), set = x => { S.moved = true; S.split = Math.max(.04, Math.min(.96, x)); placeSplit(); S.dirty = true; };
  s.onpointerdown = e => s.setPointerCapture(e.pointerId); s.onpointermove = e => { if (s.hasPointerCapture(e.pointerId)) set(e.clientX / cw); }; s.onkeydown = e => { const k = { ArrowLeft: -.02, ArrowRight: .02 }[e.key]; if (k) set(S.split + k); };
  $('in').onclick = () => zoom(1.35); $('out').onclick = () => zoom(1 / 1.35); $('home').onclick = () => { S.zoom = 1; S.lat = 20; }; $('play').onclick = () => { motion = true; if (!S.playing && S.t >= 40) S.t = 0; play(!S.playing); }; $('t').oninput = e => { play(false); S.t = +e.target.value; S.dirty = true; hud(); };
  const tabs = [...document.querySelectorAll('[role=tab]')]; tabs.forEach((b, i) => { b.onclick = () => show(b.id.slice(2)); b.onkeydown = e => { const k = { ArrowRight: 1, ArrowLeft: 2 }[e.key]; if (k) { const n = tabs[(i + (k === 1 ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); n.click(); } }; });
  $('share').onclick = async () => { const url = location.href, text = 'An AI forecast the wind of the whole planet. Drag the line to see if it was right.'; try { if (navigator.share) return await navigator.share({ title: document.title, text, url }); await navigator.clipboard.writeText(url); $('share').textContent = 'Link copied'; } catch (e) { if (e.name !== 'AbortError') $('share').textContent = 'Copy the address bar to share'; } setTimeout(() => $('share').textContent = 'Share this view', 2200); };
  $('find').onsubmit = find; addEventListener('resize', resize);
}
(async () => {
  if (!initGL()) { $('load').firstChild.textContent = 'This globe needs WebGL 2, which this browser does not offer.'; return; }
  D = await (await fetch('data.json')).json(); D.scenes.forEach((s, i) => { const b = document.createElement('button'); b.textContent = s.title; b.onclick = () => show('compare', i); $('scenes').append(b); });
  const h = D.horizon, B = D.butterfly, e = D.butterfly_error[39]; $('trusttext').textContent = `Over the whole planet it is ${days(h.global)} days, measured on 52 weekly forecasts of 2022. In the tropics it is ${h.tropics >= 10 ? 'at least 10, where the forecast ends' : days(h.tropics)}. I expected the tropics to fail first; they lasted longest. Single spots are noisy: treat the map as a guide.`;
  $('bflytext').textContent = `After ten days the change is ${B['1.0K'][39].toPrecision(2)} m/s on average, and the forecast's real error is ${e.toFixed(1)} m/s. Warming by only 0.01 °C changes it by ${B['0.01K'][39].toPrecision(2)} m/s.`;
  resize(); events(); const k = location.hash.slice(1), i = D.scenes.findIndex(s => s.id === k); await show(['trust', 'butterfly', 'live'].includes(k) ? k : 'compare', Math.max(0, i)); requestAnimationFrame(loop);
})().catch(e => { console.error(e); $('load').classList.remove('off'); $('load').firstChild.textContent = 'Something went wrong while loading. Please reload.'; });
