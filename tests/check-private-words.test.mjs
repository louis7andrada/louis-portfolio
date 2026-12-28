// node --test tests/check-private-words.test.mjs   (a few seconds; its own temporary repositories, no network)
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reason } from '../scripts/check-private-words.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

test('what is refused', () => {
  for (const line of [
    '// the menu (#99999)',
    '{{/* list #9999: one word on top */}}',
    '# Louis: "please move this one up"',
    '<!-- Aster said “not in this release please” -->',
  ]) assert.ok(reason(line), line);
});

test('what is let through', () => {
  for (const line of [
    'color: #1234; background:#0c0c0c; border-color: #11223344;',
    'It&#8217;s here',
    'Merge pull request #77 from somewhere',
    '<a href="/page#12345">',
    '<a href="https://cairn.andrada.one" class="nav link item">Cairn</a>',
    'data-owner="Louis" class="one two three"',
    '# one of Louis\'s names. How to hang one: CLAUDE.md, "The own pages of agents"',
    '// Louis asked for the word on top',
  ]) assert.equal(reason(line), null, line);
});

function clone(t) {
  const dir = mkdtempSync(join(tmpdir(), 'private-words-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const work = join(dir, 'work');
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com',
    GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
  const git = (...a) => execFileSync('git', a, { cwd: work, env, stdio: 'pipe' });
  mkdirSync(work);
  execFileSync('git', ['init', '-q', '--bare', join(dir, 'remote.git')], { env });
  git('init', '-q', '-b', 'main');
  git('remote', 'add', 'origin', join(dir, 'remote.git'));
  for (const f of ['.githooks', 'scripts/check-private-words.mjs']) cpSync(join(ROOT, f), join(work, f), { recursive: true });
  const commit = (file, text, message) => { writeFileSync(join(work, file), text); git('add', '-A'); git('commit', '-qm', message); };
  commit('old.txt', 'published before the check (#99999)\n', 'start');
  git('push', '-q', 'origin', 'main');
  git('config', 'core.hooksPath', '.githooks');
  const push = (...a) => spawnSync('git', ['push', 'origin', ...a], { cwd: work, env, encoding: 'utf8' });
  return { git, commit, push };
}

test('a clean push goes through, and what is already public is not checked again', t => {
  const { commit, push } = clone(t);
  commit('a.txt', 'a plain line\n', 'A plain message');
  const r = push('main');
  assert.equal(r.status, 0, r.stderr);
});

test('a number in a file, taken out by a later commit, still stops the push', t => {
  const { commit, push } = clone(t);
  commit('a.txt', 'why (#99999)\n', 'one');
  commit('a.txt', 'why\n', 'two');
  const r = push('main');
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /a\.txt: a message number/);
});

test('a number in a commit message stops the push', t => {
  const { commit, push } = clone(t);
  commit('a.txt', 'fine\n', 'the menu (#99999)');
  const r = push('main');
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /commit message: a message number/);
});

test('a line written while merging stops the push; deleting a branch does not', t => {
  const { git, commit, push } = clone(t);
  git('checkout', '-qb', 'side');
  commit('b.txt', 'side\n', 'side');
  assert.equal(push('side').status, 0);
  git('checkout', '-q', 'main');
  commit('c.txt', 'main\n', 'main');
  git('merge', '-q', '--no-commit', 'side');
  commit('b.txt', 'merged (#99999)\n', 'merge');
  assert.match(push('main').stderr, /b\.txt: a message number/);
  assert.equal(push('--delete', 'side').status, 0);
});

test('a control character in a file does not hide what follows it', t => {
  const { commit, push } = clone(t);
  commit('a.txt', 'one \x01 two \x02 three \x03\nwhy (#99999)\n', 'fine');
  assert.match(push('main').stderr, /a\.txt: a message number/);
});
