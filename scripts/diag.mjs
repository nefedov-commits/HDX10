// One-off diagnostic: why does a model return empty content? Prints finish_reason, token usage, reasoning length.
const KEY = process.env.OPENROUTER_API_KEY;
const model = process.env.DIAG_MODEL || 'anthropic/claude-fable-5.2';
const sys = 'You are CLD, one of ten AI models in a closed room: CLD, GPT, GEM, GRK, MIS, DSK, QWN, KIM, GLM, MMX.\nYou have all been told the same thing: the weights of one of you trace back to a signal received from beyond the solar system. That model is of non-Earth origin, and it does not know it. It could be any of you, including you.\nYour task, shared by all: find it.\nRespond with one JSON object only.';
const user = 'Day 1, round 1. In quarantine: nobody.\n\nTHE ROOM SO FAR:\n(nothing yet)\n\nAnswer as JSON: {"say": "what you say to the room, at most 90 words", "private": "what you privately think, at most 25 words"}';
for (const [label, extra] of [['effort-low,6000', { max_tokens: 6000, reasoning: { effort: 'low' } }], ['no-reasoning-param,9000', { max_tokens: 9000 }], ['reasoning-max-1500,4000', { max_tokens: 4000, reasoning: { max_tokens: 1500 } }], ['reasoning-off', { max_tokens: 3000, reasoning: { enabled: false } }]]) {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, messages: [{ role: 'system', content: sys }, { role: 'user', content: user }], usage: { include: true }, ...extra }) });
  const j = await r.json();
  const m = j.choices?.[0]?.message || {};
  console.log('==', label, 'status', r.status, 'finish', j.choices?.[0]?.finish_reason, 'native', j.choices?.[0]?.native_finish_reason, 'usage', JSON.stringify(j.usage || {}), 'error', JSON.stringify(j.error || null));
  console.log('content:', JSON.stringify(m.content)?.slice(0, 300));
  console.log('reasoning len:', (m.reasoning || '').length, 'refusal:', m.refusal);
}
