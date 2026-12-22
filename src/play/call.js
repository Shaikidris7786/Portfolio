// Red account: a made-up VP, four messages, three replies each. The best reply
// in every round is the one Shaik would send.
export const ROUNDS = [
  { says: 'Our renewal is in 60 days and your numbers have been wrong three weeks running. Give me one reason not to leave.', replies: [
    { text: "I'm sorry for any inconvenience. I've logged a ticket.", move: -5, back: 'A ticket. Wonderful.' },
    { text: "You're right to be angry. Which wrong number hurt you the most?", move: 25, back: "…Nobody's asked me that yet." },
    { text: 'Have you tried refreshing the page?', move: -25, back: 'Have YOU tried refreshing your job title?' } ] },
  { says: 'The contact count. I told my board 40,000. Half of them were duplicates.', replies: [
    { text: "Let me find out why before I promise a fix. I'll show you what I find on Thursday, even if it's bad news.", move: 25, back: 'Thursday. I will hold you to that.' },
    { text: "No problem, it'll be fixed by tomorrow.", move: -10, back: "That's what the last person said." },
    { text: 'Duplicates usually come from the customer side.', move: -25, back: 'Excuse me?' } ] },
  { says: "It's Thursday. What did you find?", replies: [
    { text: "I've made 64 slides. Slide one is our company history.", move: -20, back: 'I have a hard stop. Now.' },
    { text: "We're still looking, but it's a top priority.", move: -10, back: "So: nothing." },
    { text: "Two systems were each creating the same people. Here's the cause, the fix, and the two hours I need from your team.", move: 25, back: 'Finally, a straight answer.' } ] },
  { says: "And how do I know it won't happen again?", replies: [
    { text: "It shouldn't.", move: -15, back: '"Shouldn\'t."' },
    { text: "A check runs every night and tells us both. And we talk every week until you're bored of me.", move: 20, back: 'Fine. Send the invite.' },
    { text: 'Would a 5% discount help?', move: -10, back: "I didn't ask for cheaper. I asked for right." } ] },
];
export const ENDINGS = {
  green: ['She renewed.', 'You listened first and promised second. That is most of the job.'],
  amber: ['She gave you one more quarter.', 'Not bad. There is still work to do.'],
  red: ['She left.', 'It happens. I won back 6 of 8 red accounts, not 8 of 8.'],
};
export function createCall() {
  const c = {
    health: 30, step: 0, history: [], done: false,
    get round() { return ROUNDS[c.step]; },
    get colour() { return c.health >= 75 ? 'green' : c.health >= 40 ? 'amber' : 'red'; },
    choose(i) {
      const reply = c.round.replies[i];
      c.health = Math.max(0, Math.min(100, c.health + reply.move));
      c.history.push(i); c.step++; c.done = c.step >= ROUNDS.length;
      return reply;
    },
  };
  return c;
}
