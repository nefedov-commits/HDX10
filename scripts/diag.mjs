// Which models on OpenRouter take a picture and return a picture, and what they cost. Calls no model.
const l = [];
for (const u of ['https://openrouter.ai/api/v1/models?output_modalities=image', 'https://openrouter.ai/api/v1/models']) try { const d = (await (await fetch(u)).json()).data || []; for (const m of d) if (m.architecture?.output_modalities?.includes('image') && m.architecture?.input_modalities?.includes('image') && !l.some(x => x.id === m.id)) l.push({ id: m.id, created: new Date(m.created * 1000).toISOString().slice(0, 10), price: m.pricing, par: m.supported_parameters?.slice(0, 30) }); } catch (e) { l.push(String(e.message)); }
console.log('RESULT ' + JSON.stringify({ l: l.sort((a, b) => (b.created || '').localeCompare(a.created || '')).slice(0, 30) }));
