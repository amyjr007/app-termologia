/* Service Worker — App Termologia (PWA)
   Estratégia:
   - Precache do "app shell" (HTML, JS, imagens, vídeos e ícones) na instalação.
   - Cache-first para recursos do próprio app (carrega offline e rápido).
   - Stale-while-revalidate para as fontes do Google Fonts.
   - Fallback para index.html em navegações quando offline.
   Para publicar uma atualização, troque o número da versão em CACHE_VERSION. */

const CACHE_VERSION = 'v1';
const CACHE_NAME = 'termologia-' + CACHE_VERSION;

const PRECACHE = [
  './',
  './index.html',
  './exercicio_bequer.html',
  './exercicio_temperatura.html',
  './sim_agitacao_termica.html',
  './sim_equilibrio_termico.html',
  './sim_lata_fria.html',
  './sim_vasos_comunicantes.html',
  './three.min.js',
  './manifest.json',
  './images/icon-192.png',
  './images/icon-512.png',
  './images/apple-touch-icon.png',
  './images/belem_temperatura.png',
  './images/bread_hot.webp',
  './images/burning_pan.png',
  './images/coarti_icoaraci.jpeg',
  './images/cofee_hot.webp',
  './images/gas_seringa.png',
  './images/glass_water.png',
  './images/icoaraci_hot.png',
  './images/light_energy.png',
  './images/metal_cold.png',
  './images/pool_cup.png',
  './images/rock_transparent.jpeg',
  './images/sick_guy.jpeg',
  './images/temp_dif.png',
  './images/veropa_hot.png',
  './images/water_cup.jpg',
  './videos/febre_termometro.mp4',
  './videos/zoom_in_atom.mp4'
];

// Instala: pré-carrega o app shell. addAll falha se um arquivo faltar,
// então usamos requisições individuais tolerantes a erro.
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(PRECACHE.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'reload' });
        if (res.ok) await cache.put(url, res);
      } catch (_) { /* ignora recurso ausente */ }
    }));
    self.skipWaiting();
  })());
});

// Ativa: remove caches antigos e assume o controle imediato.
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Google Fonts: stale-while-revalidate.
  if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req);
      const network = fetch(req).then((res) => {
        if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
        return res;
      }).catch(() => null);
      return cached || (await network) || new Response('', { status: 504 });
    })());
    return;
  }

  // Mesmo domínio: cache-first com atualização em segundo plano.
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) {
        fetch(req).then((res) => { if (res && res.ok) cache.put(req, res.clone()); }).catch(() => {});
        return cached;
      }
      try {
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      } catch (_) {
        if (req.mode === 'navigate') {
          return (await cache.match('./index.html')) || (await cache.match('./')) || new Response('Offline', { status: 503 });
        }
        return new Response('', { status: 504 });
      }
    })());
  }
});
