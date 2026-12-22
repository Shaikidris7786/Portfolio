// What time it is where Shaik is, and what that means for the milkshake.
const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' });

export function hyderabad(date = new Date()) {
  const p = Object.fromEntries(parts.formatToParts(date).map((x) => [x.type, x.value]));
  const h = Number(p.hour) % 24;
  return { h, text: `${h % 12 || 12}:${p.minute} ${h < 12 ? 'am' : 'pm'}` };
}
export const drinkAt = (h) => (h >= 5 && h < 11 ? 'coffee' : h >= 11 && h < 22 ? 'shake' : 'chocolate');

export function clockLine(date = new Date()) {
  const { h, text } = hyderabad(date);
  const doing = h < 7 ? "I'll reply after breakfast" : h < 11 ? 'Coffee first, then replies' : h < 19 ? 'Good time to write to me' : "I'll probably reply tomorrow";
  return `It's ${text} in Hyderabad. ${doing}.`;
}
