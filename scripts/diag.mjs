// How much is left on the OpenRouter account. Calls no model.
const KEY = process.env.OPENROUTER_API_KEY, get = async p => (await (await fetch('https://openrouter.ai/api/v1/' + p, { headers: { Authorization: `Bearer ${KEY}` } })).json()).data || {};
const c = await get('credits'), k = await get('key');
console.log('RESULT ' + JSON.stringify({ left: c.total_credits - c.total_usage, used: c.total_usage, limit: k.limit, limit_left: k.limit_remaining, reset: k.limit_reset, today: k.usage_daily }));
