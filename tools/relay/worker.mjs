// The credential-specific API key stays in Worker secrets. A TURN client
// necessarily sees its own username/password. Rotate them in Metered.
const turn = /^turns?:[a-z0-9-]+\.relay\.metered\.ca:(80|443|3478|5349)(\?transport=(tcp|udp))?$/i;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = { 'Cache-Control': 'no-store', 'Vary': 'Origin' };
    const fail = status => new Response(null, { status, headers });
    if (url.pathname !== '/ice' || url.search) return fail(404);
    if (request.method !== 'GET') return fail(405);
    if (!env.GAME_ORIGIN || request.headers.get('Origin') !== env.GAME_ORIGIN) return fail(403);
    headers['Access-Control-Allow-Origin'] = env.GAME_ORIGIN;
    if (!/^[a-z0-9-]+\.metered\.live$/i.test(env.METERED_DOMAIN || '') ||
        !env.METERED_TURN_KEY) return fail(503);
    try {
      const { success } = await env.ISSUANCE.limit({ key: 'eggcade' });
      if (!success) return fail(429);
      const api = new URL('https://' + env.METERED_DOMAIN + '/api/v1/turn/credentials');
      api.searchParams.set('apiKey', env.METERED_TURN_KEY);
      const response = await fetch(api, { redirect: 'manual', signal: AbortSignal.timeout(1500) });
      if (!response.ok) return fail(502); // a redirect is never followed: 'manual' hands back the 3xx, which is not ok
      const data = await response.json();
      if (!Array.isArray(data)) return fail(502);
      const iceServers = [];
      for (const server of data) {
        const { username, credential, urls } = server || {};
        if (typeof username !== 'string' || !username || typeof credential !== 'string' || !credential) continue;
        const allowed = [urls].flat().filter(u => typeof u === 'string' && turn.test(u));
        if (allowed.length) iceServers.push({ urls: allowed, username, credential });
      }
      if (!iceServers.length) return fail(502);
      // Poll for operator rotations. This interval does not expire a Metered password.
      return Response.json({ iceServers, refreshSeconds: 600 }, { headers });
    } catch { return fail(503); }
  }
};
