// Runs the same desk the browser runs, once, from the command line.
//   node desk_cli.mjs REQ-2052 '[{"phrase":"chai pan","sku":"SAU1"}]'      one message, as JSON
//   node desk_cli.mjs --suite '[{"phrase":"chai pan","sku":"SAU1"}]'       the Future AGI suite
import { answer, evalSuite, CASES } from './site/desk.js';
const [id, taught = '[]'] = process.argv.slice(2), lessons = JSON.parse(taught);
if (id === '--suite') console.log(JSON.stringify(evalSuite(lessons), null, 2));
else {
  const ticket = CASES.find(c => c.id === id); if (!ticket) { console.error(`No message ${id}`); process.exit(2); }
  const { expect, ...asked } = ticket, a = answer(asked, lessons);   // the expected answer never reaches the desk
  console.log(JSON.stringify({ next: a.next, amount: a.read.amount ?? null, sku: a.read.sku ?? null, code: a.check?.reason_code ?? null, money_moved: a.check?.money_moved ?? false, reply: a.reply }));
}
