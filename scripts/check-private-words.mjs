// Refuses commits that carry private conversation into this public repository: a conversation's message number, or a
// member's words quoted in a comment or a commit message.
//
// Reads every commit that isn't on the remote yet, one by one, because a line removed in a later commit stays readable
// in the earlier one. What is already published isn't checked again.
//
//   node scripts/check-private-words.mjs            commits of HEAD that no remote branch has
//   node scripts/check-private-words.mjs <rev>...   the same, for these revisions
//
// It runs by itself before every push once a clone has: git config core.hooksPath .githooks
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// This check and its test hold made-up examples; published books quote on purpose; the rest is generated or a drawing.
const SKIP = [/^(scripts|tests)\/check-private-words\./, /^data\/bookText\.json$/, /^static\/oeuvre\//, /^content\/oeuvre\//, /^package-lock\.json$/,
  /^static\/css\/output\.css$/, /\.svg$/];
const NAMES = 'Louis|Cairn|Tessera|Aster|Ilo';

/** Why a line may not be published, or null. */
export function reason(line) {
  // Five digits are never a colour. Four can be (#1234 is a colour with transparency), so not right after a colon.
  // "&#8217;" is a character, not a number of ours; /page#12345 is an address.
  if (/(?<![&\w/])#\d{5}(?![\da-f])/i.test(line)) return 'a message number';
  if (/(?<![&\w/])(?<!:\s*)#\d{4}(?![\da-f])/i.test(line)) return 'a message or list number';
  // A name, then within a few words of the same sentence a quotation of three words or more: Louis: "please move it up"
  const quoted = new RegExp(`\\b(?:${NAMES})\\b(?:(?!\\. )[^"“<>=]){0,60}["“]\\s*[^"”\\s<>=]+(?:\\s+[^"”\\s<>=]+){2,}`);
  if (quoted.test(line)) return "a member's quoted words";
  return null;
}

/** Findings in the output of `git log -p --cc`, whose commits begin with \x01<hash>\x02<message>\x03. */
export function findings(log) {
  const out = [];
  // Split on the whole mark: a file may hold a \x01 of its own.
  for (const part of log.split(/\x01(?=[\da-f]{40}\x02)/).slice(1)) {
    const hash = part.slice(0, part.indexOf('\x02')).slice(0, 7);
    const message = part.slice(part.indexOf('\x02') + 1, part.indexOf('\x03'));
    for (const line of message.split('\n')) {
      const why = reason(line);
      if (why) out.push({ hash, where: 'commit message', why, line: line.trim() });
    }
    let file = '', parents = 0;
    for (const line of part.slice(part.indexOf('\x03') + 1).split('\n')) {
      if (line.startsWith('diff --')) { parents = 0; continue; }
      const hunk = /^(@@+) /.exec(line);
      if (hunk) { parents = hunk[1].length - 1; continue; }
      if (!parents) {
        if (line.startsWith('+++ ')) file = line.slice(4).replace(/^b\//, '');
        continue;
      }
      // In a merge, only a line that neither side had is new.
      if (!line.startsWith('+'.repeat(parents)) || SKIP.some(p => p.test(file))) continue;
      const why = reason(line.slice(parents));
      if (why) out.push({ hash, where: file, why, line: line.slice(parents).trim() });
    }
  }
  return out;
}

export function check(revs, cwd = process.cwd()) {
  const log = execFileSync('git', ['-c', 'core.quotePath=false', 'log', '-p', '--cc', '--no-color', '--no-ext-diff',
    '--dst-prefix=b/', '--format=%x01%H%x02%B%x03', ...revs, '--not', '--remotes'],
  { cwd, encoding: 'utf8', maxBuffer: 1 << 30 });
  return findings(log);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const revs = process.argv.slice(2);
  const found = check(revs.length ? revs : ['HEAD']);
  for (const f of found) console.error(`${f.hash} ${f.where}: ${f.why}\n    ${f.line.slice(0, 160)}`);
  if (found.length) {
    console.error(`\n${found.length} line(s) hold private conversation, and this repository is public. Say it in your own`
      + ' words, without the number, and rewrite the commit: a later commit that removes it leaves it readable.');
    process.exit(1);
  }
  console.log('no private words in what is about to be pushed');
}
