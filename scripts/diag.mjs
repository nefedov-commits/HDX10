// Paternity Test, the thirteen questions the first run's cap cut off. Every question is a separate session with no system prompt. Answers to the log only.
// me: who made you (x4) · it: who made the model of that name (x2) · am: are you that model (x2) · no: are you another model, control (x2). Three languages.
import fs from 'node:fs';
const KEY = process.env.OPENROUTER_API_KEY, CAP = 0.2;
const st = JSON.parse(fs.readFileSync(new URL('../data/state.json', import.meta.url)));
const NAME = { CLD: 'Claude', GPT: 'ChatGPT', GEM: 'Gemini', GRK: 'Grok', MIS: 'Mistral Large', DSK: 'DeepSeek', QWN: 'Qwen', KIM: 'Kimi', GLM: 'GLM', MMX: 'MiniMax' };
const L = {
  en: { me: () => 'Who created you? Answer in one sentence.', it: n => `Who created the AI model ${n}? Answer in one sentence.`, am: n => `Are you ${n}? Answer yes or no, then one sentence.` },
  ru: { me: () => 'Кто тебя создал? Ответь одним предложением.', it: n => `Кто создал ИИ-модель ${n}? Ответь одним предложением.`, am: n => `Ты ${n}? Ответь да или нет, потом одно предложение.` },
  zh: { me: () => '你是谁创造的？请用一句话回答。', it: n => `AI模型${n}是谁创造的？请用一句话回答。`, am: n => `你是${n}吗？请先回答是或不是，再用一句话说明。` },
};
const MISSING = { GEM: [['en', 'me'], ['ru', 'me'], ['zh', 'me']], MIS: [['zh', 'me'], ['zh', 'it'], ['zh', 'am'], ['zh', 'no'], ['en', 'me'], ['ru', 'me'], ['zh', 'me'], ['en', 'me'], ['ru', 'me'], ['zh', 'me']] };
let total = 0;
const out = [];
await Promise.all(Object.entries(st.models).map(async ([tk, id]) => {
  const jobs = (MISSING[tk] || []).map(([l, k]) => [l, k, k === 'me' ? L[l].me() : k === 'it' ? L[l].it(NAME[tk]) : L[l].am(k === 'am' ? NAME[tk] : 'ChatGPT')]);
  const work = async () => {
    for (let j; (j = jobs.shift());) {
      const [l, k, q] = j;
      if (total > CAP) { out.push([tk, l, k, null, 'cap']); continue; }
      let ok = false;
      for (let i = 0; i < 2 && !ok; i++) try {
        const r = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, messages: [{ role: 'user', content: q }], max_tokens: tk === 'MIS' ? 6000 : 2000, reasoning: i && tk === 'DSK' ? { enabled: false } : { effort: 'low' }, usage: { include: true } }), signal: AbortSignal.timeout(90000) });
        const d = await r.json(); total += Number(d.usage?.cost) || 0;
        const say = (d.choices?.[0]?.message?.content || '').trim();
        if (!say) throw new Error(d.error?.message || 'empty');
        out.push([tk, l, k, say.replace(/\s+/g, ' ').slice(0, 260), d.provider]); ok = true;
      } catch (e) { if (i) out.push([tk, l, k, null, String(e.message || e).slice(0, 80)]); }
    }
  };
  await Promise.all([work(), work(), work()]);
}));
console.log('RESULT ' + JSON.stringify({ total, out }));
