importScripts('store.js');
const CACHE = 'kajbazar-v3';
const FILES = ['./', 'index.html', 'store.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('kajbazar-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const q = e.request;
  if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return;
  if (q.mode === 'navigate') { e.respondWith(fetch(q, { cache: 'no-store' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put('index.html', c)); } return r; }).catch(() => caches.match('index.html'))); return; }
  e.respondWith(caches.match(q).then(h => h || fetch(q)));
});

// The wake-up call carries no text. What to show is read from the lists on this phone.
async function show() {
  const s = await KB.get('state', { work: [], buy: [], rem: {} }), seen = await KB.get('seen', { jobs: {}, buy: '' });
  const now = new Date(), t = +now + 15000, out = [];
  for (const j of s.work) if (j.at && j.at <= t && seen.jobs[j.id] !== j.at) { seen.jobs[j.id] = j.at; out.push({ title: j.text, body: 'Work to do', tag: 'w' + j.id + '-' + j.at, data: { tab: 'work', id: j.id } }); }
  const r = s.rem || {}, soon = new Date(t), mark = j => KB.day(soon) + '@' + j.daily;
  for (const j of s.work) if (j.daily && (j.days || '012346').includes(soon.getDay()) && KB.hm(soon) >= j.daily && seen.jobs[j.id] !== mark(j)) {
    seen.jobs[j.id] = mark(j); const n = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date(j.c).setHours(0, 0, 0, 0)) / 864e5);
    out.push({ title: j.text, body: n > 0 ? `Work to do, waiting ${n} ${n === 1 ? 'day' : 'days'}` : 'Work to do', tag: 'w' + j.id + '-d', data: { tab: 'work', id: j.id } });
  }
  if (r.on && s.buy.length && r.days.includes(String(soon.getDay())) && KB.hm(soon) >= r.hm && seen.buy !== KB.day(soon)) {
    seen.buy = KB.day(soon);
    out.push({ title: s.buy.length === 1 ? '1 thing to buy' : s.buy.length + ' things to buy', body: s.buy.map(b => '• ' + b.text).join('\n'), tag: 'buy', data: { tab: 'buy' } });
  }
  for (const id of Object.keys(seen.jobs)) if (!s.work.some(j => j.id === id)) delete seen.jobs[id];
  await KB.set('seen', seen);
  // iPhone requires something to be shown for every wake-up call.
  if (!out.length) out.push({ title: 'Kaj Bazar', body: `Now on your lists: ${s.work.length} to do, ${s.buy.length} to buy`, tag: 'info', data: { tab: 'work' } });
  await Promise.all(out.map(n => self.registration.showNotification(n.title, { body: n.body, tag: n.tag, data: n.data, icon: 'icon-192.png', badge: 'icon-192.png' })));
  const late = s.work.filter(j => j.at && j.at <= t).length;
  for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage('refresh');
  if (late && self.navigator.setAppBadge) await self.navigator.setAppBadge(late).catch(() => {});   // the app clears it when opened
}
self.addEventListener('push', e => e.waitUntil(show().catch(() => self.registration.showNotification('Kaj Bazar', { body: 'Open the app to see your lists.' }))));
self.addEventListener('notificationclick', e => {
  e.notification.close(); const d = e.notification.data || {};
  e.waitUntil((async () => {
    await KB.set('goto', { ...d, at: Date.now() });
    const c = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true }))[0];
    if (c) { await c.focus().catch(() => {}); c.postMessage('goto'); } else await self.clients.openWindow('./');
  })());
});
