// How much is left on the OpenRouter account. Calls no model.
const KEY = process.env.OPENROUTER_API_KEY, out = {};
for (const p of ['credits', 'key']) try { const r = await fetch('https://openrouter.ai/api/v1/' + p, { headers: { Authorization: `Bearer ${KEY}` } }), j = await r.json(), d = j.data || {}; out[p] = { status: r.status, error: j.error?.message, ...Object.fromEntries(Object.entries(d).filter(([k, v]) => typeof v === 'number' || v === null).slice(0, 20)) }; } catch (e) { out[p] = String(e.message); }
console.log('RESULT ' + JSON.stringify(out));
