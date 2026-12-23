// The tour's stops: what to show, what to say, for how long. Sixty seconds in all.
export const STEPS = [
  { at: '.hero-text h1', seconds: 6, say: "Hi, I'm Shaik. Here's my story in a minute. Sit back, I'll scroll." },
  { at: '#now .glance', seconds: 8, say: "Today I'm a Forward Deployed Engineer at Whatfix. I grew up in Saudi Arabia and work with US and UK customers." },
  { at: '#work .jobs', seconds: 7, say: 'Four years at Gainsight, intern to senior: I set customers up for success, so they stay and renew.' },
  { at: '.numbers', seconds: 8, say: 'I looked after 15+ enterprise accounts, worth $3.5M, at 95% gross revenue retention.' },
  { at: '.wipe', seconds: 9, wipe: true, say: 'Part of that was messy data, coming in from everywhere. My biggest clean-up: 300,000 duplicate contacts.' },
  { at: '.card-built:nth-child(2)', seconds: 7, say: 'I was given 8 accounts at risk of leaving. I got 6 of them to renew, and lost 2.' },
  { at: '#how .flow', seconds: 8, say: 'How I work: sit with people, find the decisions they repeat, then build agents for them.' },
  { at: '#contact h2', seconds: 7, say: "That's the minute. Got a messy problem? I'd love to hear it." },
];
