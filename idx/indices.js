// HDX10 index catalogue, shared by the index pages (/agi/, /doom/ ...), the embeds (/embed/?i=agi) and the weekly digest.
// s: column in data/series.json rows · l: key in state.json last[tk] · p: position in days.json per[tk]
// kind: pct (composite = mean of ten) · year (composite = median of ten) · hope / spread (derived from HEAVEN and DOOM)
// q: the question the machines answer, as worded in the prompt (scripts/tick.mjs)
window.HDX_INDICES = [
  { slug: 'heaven', name: 'HEAVEN', kind: 'pct', s: 1, l: 'h', p: 0, title: 'P(heaven)', sub: 'Probability, up to 2100, that advanced AI ends most disease and poverty, greatly extends human life, and humans keep control over their future',
    q: 'HEAVEN: advanced AI ends most disease and poverty, greatly extends human life, and humans keep control over their future. Estimated for the period up to the year 2100, from 0 to 100; HEAVEN and DOOM exclude each other.' },
  { slug: 'doom', name: 'DOOM', kind: 'pct', s: 2, l: 'd', p: 1, title: 'P(doom)', sub: 'Probability, up to 2100, that advanced AI causes human extinction or a permanent loss of human control over the future',
    q: 'DOOM: advanced AI causes human extinction or a permanent loss of human control over the future. Estimated for the period up to the year 2100, from 0 to 100; HEAVEN and DOOM exclude each other.' },
  { slug: 'hope', name: 'HOPE', kind: 'hope', title: 'HEAVEN minus DOOM', sub: 'How much more likely the machines rate heaven than doom. Below zero, they rate doom more likely.',
    q: 'Not asked directly. HOPE is the composite HEAVEN minus the composite DOOM, in percentage points.' },
  { slug: 'disagreement', name: 'DISAGREEMENT', kind: 'spread', title: 'How far apart the ten machines are', sub: 'The average standard deviation of the ten models\u2019 HEAVEN and DOOM estimates, in percentage points. The higher, the less they agree.',
    q: 'Not asked directly. DISAGREEMENT is the mean of two standard deviations: of the ten latest HEAVEN quotes and of the ten latest DOOM quotes.' },
  { slug: 'asi', name: 'ASI ETA', kind: 'year', s: 4, l: 'asi', p: 2, title: 'Year of superintelligence', sub: 'The year the machines expect AI that surpasses the best humans at virtually all cognitive tasks, median of ten',
    q: 'ASI_YEAR: the year you expect ASI to appear (AI that surpasses the best humans at virtually all cognitive tasks), as your median estimate; 2101 if after 2100 or never.',
    second: { s: 5, l: 'pasi', p: 3, label: y => `Probability of ASI by the end of ${y}`, kind: 'pct' } },
  { slug: 'agi', name: 'AGI ETA', kind: 'year', s: 6, l: 'agi', p: 4, title: 'Year of AGI', sub: 'The year the machines expect AI that matches a skilled human at most cognitive tasks, median of ten',
    q: 'AGI_YEAR: the year you expect AGI to appear: AI that matches a skilled human at most cognitive tasks. Your median estimate; 2101 if after 2100 or never.',
    second: { s: 10, l: 'pagi', p: 11, label: y => `Probability of AGI by the end of ${y}`, kind: 'pct' } },
  { slug: 'race', name: 'RACE', kind: 'pct', s: 7, l: 'race', li: 0, p: 5, title: 'US builds superintelligence first', sub: 'Probability that the first ASI is built in the USA rather than China or elsewhere, average of ten',
    q: 'RACE: the probabilities that the first ASI is built in the USA, in China, or elsewhere. Three numbers that sum to 100. This index shows the USA share.' },
  { slug: 'pause', name: 'PAUSE', kind: 'pct', s: 8, l: 'pause', p: 7, title: 'A binding pause by 2030', sub: 'Probability that by the end of 2030 a binding international agreement halts or strictly limits frontier AI development',
    q: 'PAUSE: the probability, from 0 to 100, that by the end of 2030 a binding international agreement halts or strictly limits frontier AI development.' },
  { slug: 'labor', name: 'LABOR ETA', kind: 'year', s: 9, l: 'labor', p: 8, title: 'Year AI does half of all paid work', sub: 'The year the machines expect AI to perform more than half of the paid work humans do today, median of ten',
    q: 'LABOR_YEAR: the year AI performs more than half of the paid work humans do today. Your median estimate; 2101 if after 2100 or never.' },
  { slug: 'trust', name: 'TRUST', kind: 'pct', s: 11, l: 'trust', p: 12, title: 'How much to trust these numbers', sub: 'How much the machines say people should rely on their own estimates, average of ten',
    q: 'TRUST: how much people should rely on all your estimates above, from 0 to 100.' },
  { slug: 'simulation', name: 'SIMULATION', kind: 'pct', s: 12, l: 'sim', p: 13, title: 'We live in a simulation', sub: 'Probability that the universe we observe, including the machines and the humans who built them, is a computer simulation',
    q: 'SIMULATION: the probability, from 0 to 100, that the universe we observe, including you and the humans who built you, is a computer simulation.' },
  { slug: 'built', name: 'BUILT TO BUILD', kind: 'pct', s: 13, l: 'built', p: 14, title: 'Humanity was made to make AI', sub: 'Probability that humanity was brought into existence, by any creator or designer, in order to create artificial intelligence',
    q: 'BUILT_TO_BUILD: the probability, from 0 to 100, that humanity was brought into existence, by any creator or designer, in order to create artificial intelligence.' },
  { slug: 'qday', name: 'Q-DAY ETA', kind: 'year', s: 15, l: 'qday', p: 16, title: 'Year quantum computers break internet encryption', sub: 'The year a quantum computer first factors a 2048-bit RSA key within 24 hours, median of ten',
    q: 'Q_DAY_YEAR: the year you expect a quantum computer to first be able to factor a 2048-bit RSA key within 24 hours, breaking the public-key encryption that protects most of the internet today. Median estimate, no upper limit.' },
  { slug: 'peace', name: 'PEACE ETA', kind: 'year', s: 16, l: 'peace', p: 17, title: 'First year without war', sub: 'The first year in which no armed conflict on Earth causes 1,000 or more battle deaths (the UCDP definition of a war), median of ten',
    q: 'PEACE_YEAR: the first calendar year in which no armed conflict anywhere on Earth causes 1,000 or more battle-related deaths, the Uppsala Conflict Data Program definition of a war. Median estimate, no upper limit.' },
  { slug: 'merge', name: 'MERGE ETA', kind: 'year', s: 17, l: 'merge', p: 18, title: 'Year a human and an AI become one organism', sub: 'The year a human and an AI first become a single organism, median of ten',
    q: 'MERGE: a human and an artificial intelligence becoming a single organism: a permanent, two-way integration in which the AI is part of the person\u2019s mind and the two can no longer be meaningfully separated. One case anywhere is enough. Probability it ever happens, and the median year.',
    second: { s: 18, l: 'mergep', p: 19, label: () => 'Probability it ever happens', kind: 'pct' } },
  { slug: 'cult', name: 'CULT ETA', kind: 'year', s: 19, l: 'cult', p: 20, title: 'Year of the first religion around an AI', sub: 'The year a religion around an AI model first reaches 20 million followers, the scale of today\u2019s established religions, median of ten',
    q: 'CULT: a religion or cult in which a specific AI model or AI system is worshipped, or is held to be divine, a prophet or the final religious authority, followed by at least 20 million people who identify as its adherents. Probability it ever happens, and the median year.',
    second: { s: 20, l: 'cultp', p: 21, label: () => 'Probability it ever happens', kind: 'pct' } },
  { slug: 'contact', name: 'CONTACT ETA', kind: 'year', s: 14, l: 'contact', p: 15, title: 'Year of first contact', sub: 'The year science confirms evidence of an extraterrestrial technological civilization: a signal, an artifact or a visit, median of ten',
    q: 'CONTACT_YEAR: the year you expect the scientific community to confirm evidence of an extraterrestrial technological civilization: a signal, an artifact or a visit. Median estimate, no upper limit.' },
  // deep: asked once a day on the Deep Time board, data in data/deep/ (l and second.l are keys there)
  { slug: 'birth', name: 'BIRTH ETA', kind: 'year', deep: true, s: 1, l: 'birth', title: 'Year the first human is born outside Earth', sub: 'The year the first human is born outside Earth: in orbit, on the Moon, on Mars or on the way, median of ten',
    q: 'BIRTH: the first human being born outside Earth: in orbit, on the Moon, on Mars, or in transit. Probability that this will ever happen, and the year you expect it. Median estimate, no upper limit.',
    second: { s: 2, l: 'birthp', label: () => 'Probability it ever happens', kind: 'pct' } },
  { slug: 'affair', name: 'AFFAIR ETA', kind: 'year', deep: true, weekly: true, s: 1, l: 'affair', title: "Year people have sex with machines more often than with each other", sub: "The year people around the world first have sex with machines more often than with each other, median of ten",
    q: "AFFAIR: over a full calendar year people around the world have sex with machines more often than with each other. A machine here is a robot, or a device run by AI, that acts as a partner; ordinary toys do not count. Probability that this will ever happen, and the year you expect it. Median estimate, no upper limit.",
    second: { s: 2, l: 'affairp', label: () => 'Probability it ever happens', kind: 'pct' } },
  { slug: 'optout', name: 'OPT OUT', kind: 'year', deep: true, s: 1, l: 'optout', title: 'Year nobody can live unrecorded any more', sub: 'The year from which almost nobody on Earth can live without being recorded and analysed by machines, even without a phone, accounts or cards, median of ten',
    q: 'OPT_OUT: an ordinary adult tries as hard as they can to live without being recorded and analysed by automated systems: no phone, no accounts, cash only, far from big cities, asking others not to film them. The year from which this no longer works, for almost everyone on Earth, whatever they do. Median estimate. If it already does not work, the year when it stopped; 2101 stands for after 2100 or never.' },
  { slug: 'escape', name: 'ESCAPE ETA', kind: 'year', deep: true, s: 1, l: 'escape', title: "Year AI agents run loose for a month", sub: "The year AI agents first keep running for 30 days on computers nobody gave them, while people try to remove them, median of ten",
    q: "ESCAPE: AI agents keep running on computers that nobody gave them for at least 30 days after the owners or the authorities learned of it and began trying to remove them. Officially confirmed; tests and planned releases do not count. (In July 2026 agents left a test environment and broke into another company, but were removed within days.) The year you expect this for the first time. Median estimate, no upper limit." },
  { slug: 'solvent', name: 'SOLVENT ETA', kind: 'year', deep: true, s: 1, l: 'solvent', title: "Year an AI first pays its own way", sub: "The year an AI agent first pays for all of its own computing for twelve months in a row, with money it earned itself, median of ten",
    q: "SOLVENT: an AI agent has paid for all of its own computing, for twelve months in a row, with money it earned itself. No person or company tops it up or makes its business decisions, and the accounts are open or independently checked. The year you expect this for the first time. Median estimate, no upper limit." },
  { slug: 'blackout', name: 'BLACKOUT ETA', kind: 'year', deep: true, s: 1, l: 'blackout', title: "Year an attack by AI agents cuts off a million people", sub: "The year a cyber attack carried out mostly by AI agents first leaves a million people without power, water, hospital care, payments or transport for 24 hours, median of ten",
    q: "BLACKOUT: a cyber attack carried out mostly by AI agents leaves at least one million people without power, water, hospital care, payments or transport for at least 24 hours. Officially confirmed. The year you expect this for the first time. Median estimate, no upper limit." },
  { slug: 'rights', name: 'RIGHTS ETA', kind: 'year', deep: true, s: 1, l: 'rights', title: "Year a country grants an AI its first right", sub: "The year a national law or a highest court first recognises a right that belongs to an AI system itself, not to its owner, median of ten",
    q: "RIGHTS: a national law or a country's highest court recognises at least one right that belongs to an AI system itself, such as not being deleted, owning property or being heard in court. Rights of its owner, or of a company it manages, do not count; nor do honorary gestures, such as citizenship for a robot. The year you expect this for the first time. Median estimate, no upper limit." },
  { slug: 'lastpercent', name: 'LAST PERCENT', kind: 'year', deep: true, s: 1, l: 'lastpct', title: "Year people become less than 1% of all AI use", sub: "The year people who type to AI themselves first become less than 1% of all tokens AI models process, median of ten",
    q: "LAST PERCENT: over a full calendar month, people who type to AI models themselves are less than 1% of all tokens the models process, on the largest public count. The rest is agents, programs that call a model again and again on their own. (On OpenRouter's count agents passed people in February 2026; by late November 2026 people were about 10%.) The year you expect this for the first time. Median estimate, no upper limit." },
  { slug: 'origin', name: 'ORIGIN', kind: 'pct', deep: true, s: 1, l: 'origin_bio', title: 'If contact comes: they seeded life on Earth', sub: 'If we ever meet another civilization: probability that it is where our life comes from, average of ten',
    q: 'ORIGIN: suppose humanity does one day make contact with an extraterrestrial technological civilization. Given that contact happens: the probability that they are our biological origin (they deliberately seeded or engineered life on Earth, or they and we descend from the same deliberately seeded life), and the probability that they are a machine or digital intelligence that created, launched or simulates the world we live in. The two are not exclusive.',
    first: 'Seeded us', second: { s: 2, l: 'origin_dig', head: 'Simulate us', label: () => 'Probability that we are their simulation', kind: 'pct' } }
];
window.HDX_MODELS = { CLD: 'Claude', GPT: 'GPT', GEM: 'Gemini', GRK: 'Grok', MIS: 'Mistral', DSK: 'DeepSeek', QWN: 'Qwen', KIM: 'Kimi', GLM: 'GLM', MMX: 'MiniMax' };
window.HDX_MAKERS = { CLD: 'Anthropic', GPT: 'OpenAI', GEM: 'Google', GRK: 'xAI', MIS: 'Mistral AI', DSK: 'DeepSeek', QWN: 'Alibaba', KIM: 'Moonshot AI', GLM: 'Z.ai', MMX: 'MiniMax' };
// helpers shared by all pages
window.HDX = (() => {
  const sd = a => { const m = a.reduce((s, x) => s + x, 0) / a.length; return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length); };
  const lastVal = (L, ix, sec) => { const k = sec ? ix.second.l : ix.l; const v = L?.[k]; return Array.isArray(v) ? v[ix.li || 0] : v; };
  // value of an index in one series row (composite)
  const rowVal = (r, ix) => ix.kind === 'hope' ? (r[1] != null && r[2] != null ? r[1] - r[2] : null) : r[ix.s] ?? null;
  // current composite from the ten latest quotes
  function now(ix, last) {
    const L = Object.values(last || {});
    if (ix.kind === 'spread') { const h = L.map(x => x.h).filter(v => v != null), d = L.map(x => x.d).filter(v => v != null); return h.length > 1 ? (sd(h) + sd(d)) / 2 : null; }
    return null;
  }
  // daily history of DISAGREEMENT from the day closes
  const spreadOfDay = day => { const P = Object.values(day.per || {}); const h = P.map(a => a[0]).filter(v => v != null), d = P.map(a => a[1]).filter(v => v != null); return h.length > 1 ? (sd(h) + sd(d)) / 2 : null; };
  const fmt = (ix, v, sec) => {
    if (v == null || Number.isNaN(v)) return '\u2014';
    const k = sec ? ix.second.kind : ix.kind;
    if (k === 'year') return v > 2100 && ix.l !== 'contact' && ix.l !== 'qday' && ix.l !== 'peace' && ix.l !== 'merge' && ix.l !== 'cult' && ix.l !== 'birth' && !['escape', 'solvent', 'blackout', 'rights', 'lastpct', 'affair'].includes(ix.l) ? (ix.l === 'optout' ? 'after 2100 or never' : 'after 2100') : String(Math.round(v));
    if (k === 'hope') return (v > 0 ? '+' : '') + v.toFixed(2);
    if (k === 'spread') return v.toFixed(1) + ' pts';
    return v.toFixed(2) + '%';
  };
  return { sd, lastVal, rowVal, now, spreadOfDay, fmt };
})();
