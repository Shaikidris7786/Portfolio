// The Mess Machine's thinking: spot the kind of mess from the words, and say
// where Shaik would start. Plain templates; nothing leaves the page.
const PLANS = [
  { kind: 'data', words: /duplicat|dedup|dirty|stale|wrong (email|contact|record)|clean(ing)?[ -]?up|\bcontacts?\b|\brecords?\b|merg(e|ing)/gi, title: 'A dirty data mess',
    who: 'Whoever fixes the records by hand today. They already know where it goes wrong.',
    look: 'Where the same person gets created twice: two systems, two forms, or one import nobody owns.',
    first: 'Stop new duplicates at the source, then merge the old ones in batches so nothing good gets lost.',
    ask: 'If you could trust one list by Friday, which one would it be?' },
  { kind: 'leaving', words: /churn|leav(e|ing)|cancel|renew|angry|furious|escalat|unhappy|upset|complain|at[- ]risk/gi, title: 'A customer about to leave',
    who: "The person who is most upset, not the one who's easiest to reach.",
    look: 'The gap between what they were promised and what they got.',
    first: 'One thing they can see fixed this week. Trust comes back in small pieces.',
    ask: 'What did they say the last time they were happy?' },
  { kind: 'manual', words: /manual|by hand|cop(y|ies|ying)|past(e|ing)|every (day|week|month|morning)|repetitive|spreadsheet|excel|hours/gi, title: 'A job nobody should do by hand',
    who: 'The person who does it every day, at their desk, while they do it.',
    look: 'The decision hiding inside the clicks. What do they check before they carry on?',
    first: 'Automate the boring half and leave the judgement to them.',
    ask: 'How long does it take, and how often?' },
  { kind: 'systems', words: /integrat|sync|salesforce|hubspot|zendesk|\bapis?\b|webhook|systems?\b|connect/gi, title: "Systems that don't talk",
    who: "One person from each system's side, in the same room.",
    look: 'Who owns the truth for each field. Most sync problems are really two owners.',
    first: 'One record, one full round trip, before moving a thousand.',
    ask: 'Which system wins when they disagree?' },
  { kind: 'adoption', words: /adopt|nobody (uses|is using)|no one (uses|is using)|not using|don'?t use|training|onboard|log ?ins?\b|usage/gi, title: 'A tool nobody uses',
    who: 'Someone who tried it once and gave up.',
    look: 'The exact moment they gave up.',
    first: 'One job it makes easier than the old way, for one team.',
    ask: 'What do they use instead?' },
  { kind: 'numbers', words: /report|dashboard|metric|numbers?\b|visib|forecast|\bkpis?\b/gi, title: 'Numbers nobody trusts',
    who: 'Whoever has to defend the number in a meeting.',
    look: "Where two reports that should agree don't.",
    first: 'One number, one definition, written down. The dashboard comes after.',
    ask: 'Which decision would change if you trusted it?' },
];
const OTHER = { kind: 'other', title: 'A proper mess',
  who: "The person who complains about it most. They've usually worked out half of it.",
  look: 'What happens just before it goes wrong.',
  first: 'The smallest piece that someone would notice by Friday.',
  ask: 'What have you already tried?' };

export function sortMess(text) {
  let best = OTHER, top = 0;
  for (const p of PLANS) { const n = (text.match(p.words) || []).length; if (n > top) { top = n; best = p; } }
  const { words, ...plan } = best;
  return plan;
}
export const messageFor = (text, plan) => `My mess:\n${text}\n\nYour site called it: ${plan.title}.\n\nIt asked: ${plan.ask}\nMy answer: `;
