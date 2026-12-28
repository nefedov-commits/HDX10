// How much is left on the OpenRouter account. Calls no model. Waits up to nine minutes for a top-up.
const KEY = process.env.OPENROUTER_API_KEY; let left = null;
for (let i = 0; i < 27; i++) { try { const d = (await (await fetch('https://openrouter.ai/api/v1/credits', { headers: { Authorization: `Bearer ${KEY}` } })).json()).data; left = d.total_credits - d.total_usage; } catch {} if (left > 5) break; await new Promise(r => setTimeout(r, 20000)); }
console.log('RESULT ' + JSON.stringify({ left }));
