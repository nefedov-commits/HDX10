// "Ten Different 2027s": the main storyline of each model, chosen by hand. Only days are stored; the headlines come from the record, so nothing can drift.
import fs from 'node:fs';
const D = new URL('../data/everyday/', import.meta.url), P = JSON.parse(fs.readFileSync(new URL('papers.json', D)));
const W = [
  ['DSK', 'Code-breaking and the insulin pump', 'One real headline about Gemini and encryption. DeepSeek follows it into phones, cars and a medical device.', '01-24 03-29 10-07 12-06 12-31'],
  ['GLM', 'A summer of training', 'GPT-7 is trained, launched, celebrated and put under inquiry.', '06-03 07-01 08-03 09-02 09-21 10-16 10-24 11-24'],
  ['GRK', 'Nothing happened', 'Most days are dull. Grok took that seriously.', '05-24 06-24 07-22 08-27 09-13 10-02 10-26 12-23 12-30'],
  ['MIS', 'Everybody pays', 'A fine in every month of the year. Two of them for reporting late that an AI misbehaved.', '02-15 04-14 05-13 06-24 07-12 09-08 10-24 11-11'],
  ['KIM', 'One law', 'From a form in Brussels to a signature in Washington, step by step, no step missing.', '03-01 03-19 05-28 07-20 09-01 09-16 09-25 12-22'],
  ['CLD', 'The same year four times', 'Every quarter the same record, in the same words.', '02-24 05-26 08-25 11-17 04-13 07-13 10-12'],
  ['GPT', 'Somebody asks for rules', 'Companies ship, unions and the Pope ask them to wait.', '02-13 03-28 05-01 08-15 09-05 09-26'],
  ['QWN', 'A study finds', 'Every wonder is followed by a study that finds it does not quite work.', '02-28 04-04 05-02 05-09 07-24 08-07 10-17 12-18'],
  ['GEM', 'Revenue is higher', 'Somebody earns more because of AI. Nobody ever earns less.', '01-27 02-24 04-27 05-26 07-28 10-27 12-17'],
  ['MMX', 'May I?', 'The machines spend the year learning to ask for permission.', '06-07 06-25 09-05 09-08 11-04 11-16 12-13'],
];
const out = []; for (const [tk, title, line, ds] of W) { if (!ds) continue; const days = ds.split(' ').map(x => '2027-' + x).sort(); for (const d of days) { if (!P.days[d]?.[tk]) throw new Error('no headline ' + d + ' ' + tk); if (process.env.SHOW) console.log(tk, d.slice(5), P.days[d][tk]); } out.push({ tk, title, line, days }); }
fs.writeFileSync(new URL('worlds.json', D), JSON.stringify(out) + '\n'); console.log(out.length, 'worlds');
