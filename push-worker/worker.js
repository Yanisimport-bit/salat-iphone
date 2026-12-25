// Salat — serveur de notifications push (Cloudflare Worker, offre gratuite)
// Reçoit les abonnements de l'app, puis chaque minute envoie une alerte
// aux appareils dont une prière (ou sa pré-alerte) tombe à cette minute,
// dans le fuseau horaire de chaque appareil.
import { buildPushPayload } from '@block65/webcrypto-web-push';

const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const AR = { Fajr: 'الفجر', Dhuhr: 'الظهر', Asr: 'العصر', Maghrib: 'المغرب', Isha: 'العشاء' };

function cors() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

async function hash(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

function localParts(timezone, date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = t => parts.find(p => p.type === t).value;
  return {
    year: Number(get('year')), month: Number(get('month')), day: Number(get('day')),
    hhmm: `${get('hour')}:${get('minute')}`,
  };
}

function shift(hhmm, minutes) {
  const [h, m] = hhmm.split(':').map(Number);
  let total = (h * 60 + m + minutes) % 1440;
  if (total < 0) total += 1440;
  return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
}

async function timingsFor(env, sub, year, month) {
  const cacheKey = `cal:${sub.lat.toFixed(3)}|${sub.lng.toFixed(3)}|${sub.method}|${sub.school}|${year}-${month}`;
  const cached = await env.SUBS.get(cacheKey, 'json');
  if (cached) return cached;
  const custom = { 9901: '16,0,15', 9902: '18,0,16' }[sub.method];
  const methodParams = custom ? `method=99&methodSettings=${custom}` : `method=${sub.method}`;
  const url = `https://api.aladhan.com/v1/calendar/${year}/${month}` +
    `?latitude=${sub.lat}&longitude=${sub.lng}&${methodParams}&school=${sub.school || 0}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('Aladhan HTTP ' + r.status);
  const j = await r.json();
  await env.SUBS.put(cacheKey, JSON.stringify(j.data), { expirationTtl: 7 * 24 * 3600 });
  return j.data;
}

async function sendPush(env, sub, title, body, tag) {
  const payload = await buildPushPayload(
    { data: JSON.stringify({ title, body, tag, url: './' }), options: { ttl: 300 } },
    sub.subscription,
    {
      subject: env.VAPID_SUBJECT,
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
    },
  );
  const r = await fetch(sub.subscription.endpoint, {
    method: 'POST', headers: payload.headers, body: payload.body,
  });
  if (r.status === 404 || r.status === 410) {
    await env.SUBS.delete('sub:' + await hash(sub.subscription.endpoint));
  }
  return r.status;
}

async function checkSubscriptions(env) {
  const list = await env.SUBS.list({ prefix: 'sub:' });
  for (const key of list.keys) {
    try {
      const sub = await env.SUBS.get(key.name, 'json');
      if (!sub || !sub.subscription) continue;
      const now = localParts(sub.timezone || 'Europe/Paris');
      const days = await timingsFor(env, sub, now.year, now.month);
      const today = days.find(d => Number(d.date.gregorian.day) === now.day);
      if (!today) continue;
      for (const prayer of PRAYERS) {
        const raw = String(today.timings[prayer]).split(' ')[0];
        const at = shift(raw, (sub.adjustments && sub.adjustments[prayer]) || 0);
        const events = [{ type: 'adhan', time: at,
          title: `🕌 Il est l'heure de ${prayer}`,
          body: `${AR[prayer]} · ${sub.city || 'votre position'}` }];
        if (sub.preAlert > 0) {
          events.push({ type: 'pre', time: shift(at, -sub.preAlert),
            title: `⏰ ${prayer} dans ${sub.preAlert} min`,
            body: `${AR[prayer]} · ${sub.city || 'votre position'}` });
        }
        for (const ev of events) {
          if (ev.time !== now.hhmm) continue;
          const sentKey = `sent:${await hash(sub.subscription.endpoint)}:${now.year}-${now.month}-${now.day}:${prayer}:${ev.type}`;
          if (await env.SUBS.get(sentKey)) continue;
          await env.SUBS.put(sentKey, '1', { expirationTtl: 2 * 24 * 3600 });
          await sendPush(env, sub, ev.title, ev.body, `salat-${prayer}-${ev.type}`);
        }
      }
    } catch (e) {
      console.error('subscription check failed', e);
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors() });
    if (url.pathname === '/health') {
      return Response.json({ ok: true, service: 'salat-push' }, { headers: cors() });
    }
    if (url.pathname === '/subscribe' && request.method === 'POST') {
      const body = await request.json().catch(() => null);
      if (!body || !body.subscription || !body.subscription.endpoint ||
          typeof body.lat !== 'number' || typeof body.lng !== 'number') {
        return Response.json({ error: 'invalid subscription' }, { status: 400, headers: cors() });
      }
      const id = await hash(body.subscription.endpoint);
      await env.SUBS.put('sub:' + id, JSON.stringify(body));
      try {
        await sendPush(env, body, '🕌 Salat', 'Notifications activées : vous recevrez les alertes de prière même app fermée.', 'salat-welcome');
      } catch (e) { console.error('welcome push failed', e); }
      return Response.json({ ok: true }, { headers: cors() });
    }
    return Response.json({ error: 'not found' }, { status: 404, headers: cors() });
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(checkSubscriptions(env));
  },
};
