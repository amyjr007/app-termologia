// Gera ícones PWA (termômetro) em PNG puro, sem dependências externas.
const zlib = require('zlib');
const fs = require('fs');

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function smoothstep(e0, e1, x) { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
// cobertura: 1 dentro (d<0), 0 fora, AA em ~1.5px
function aa(d) { return 1 - smoothstep(-0.75, 0.75, d); }
function mix(c1, c2, t) { return [c1[0]+(c2[0]-c1[0])*t, c1[1]+(c2[1]-c1[1])*t, c1[2]+(c2[2]-c1[2])*t]; }

function sdVCapsule(px, py, cx, ya, yb, r) {
  const pax = px - cx, pay = py - ya;
  const bay = yb - ya;
  const h = clamp((pay * bay) / (bay * bay), 0, 1);
  const dx = pax, dy = pay - bay * h;
  return Math.hypot(dx, dy) - r;
}
function sdCircle(px, py, cx, cy, r) { return Math.hypot(px - cx, py - cy) - r; }

function render(S) {
  const cx = 0.5 * S;
  const top = 0.18 * S, bulbY = 0.80 * S;
  const rTube = 0.085 * S, rBulb = 0.135 * S;
  const mercTop = 0.44 * S, rMerc = 0.042 * S, rBulbMerc = 0.105 * S;
  const w = 0.020 * S; // meia-largura do contorno

  const bg = [0xFB, 0xF6, 0xEE];     // creme
  const glass = [0xFF, 0xFF, 0xFF];  // vidro branco
  const hot = [0xE8, 0x5D, 0x2C];    // mercúrio quente
  const ink = [0x1F, 0x18, 0x10];    // contorno

  const buf = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const px = x + 0.5, py = y + 0.5;
      const dGlass = Math.min(sdVCapsule(px, py, cx, top, bulbY, rTube), sdCircle(px, py, cx, bulbY, rBulb));
      const dMerc = Math.min(sdVCapsule(px, py, cx, mercTop, bulbY, rMerc), sdCircle(px, py, cx, bulbY, rBulbMerc));
      const dRing = Math.abs(dGlass) - w;

      let col = bg;
      col = mix(col, glass, aa(dGlass));
      col = mix(col, hot, aa(dMerc));
      col = mix(col, ink, aa(dRing));

      const i = (y * S + x) * 4;
      buf[i] = Math.round(col[0]); buf[i+1] = Math.round(col[1]); buf[i+2] = Math.round(col[2]); buf[i+3] = 255;
    }
  }
  return buf;
}

// ---- Codificador PNG ----
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
  return t;
})();
function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function encodePNG(rgba, S) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(S * (S * 4 + 1));
  for (let y = 0; y < S; y++) {
    raw[y * (S * 4 + 1)] = 0;
    rgba.copy(raw, y * (S * 4 + 1) + 1, y * S * 4, (y + 1) * S * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

for (const S of [192, 512, 180]) {
  const name = S === 180 ? 'apple-touch-icon.png' : `icon-${S}.png`;
  fs.writeFileSync('images/' + name, encodePNG(render(S), S));
  console.log('gerado images/' + name);
}
