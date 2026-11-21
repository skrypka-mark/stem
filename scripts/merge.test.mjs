// Two branches that each follow the skill must merge without conflict.
// These tests build throwaway repositories and merge for real, so the
// claim is shown rather than asserted — and the last test shows the 0.1
// shapes failing the same way they did in the field.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const P = 'docs/planning';
const ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 't',
  GIT_AUTHOR_EMAIL: 't@example.com',
  GIT_COMMITTER_NAME: 't',
  GIT_COMMITTER_EMAIL: 't@example.com',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_SYSTEM: '/dev/null',
};

function repository(files) {
  const root = mkdtempSync(join(tmpdir(), 'stem-merge-'));
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, env: ENV, stdio: 'pipe' }).toString();
  const write = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const read = (path) => readFileSync(join(root, path), 'utf8');
  const change = (path, from, to) => {
    const before = read(path);
    assert.ok(before.includes(from), `${path} should contain ${from}`);
    write(path, before.replace(from, to));
  };
  const branch = (name, work) => {
    git('checkout', '-q', '-b', name, 'main');
    work();
    git('add', '-A');
    git('commit', '-q', '-m', name);
  };
  // Merges both branches into main; reports what, if anything, conflicted.
  const mergeBoth = (a, b) => {
    git('checkout', '-q', 'main');
    git('merge', '-q', '--no-edit', a);
    try {
      git('merge', '-q', '--no-edit', b);
      return [];
    } catch {
      return git('diff', '--name-only', '--diff-filter=U').trim().split('\n');
    }
  };
  git('init', '-q', '-b', 'main');
  for (const [path, text] of Object.entries(files)) write(path, text);
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  return { root, git, write, read, change, branch, mergeBoth };
}

const BLOCK = `<!-- stem -->
Always work through the stem skill: size the work, keep the planning
docs current, verify before done.
Planning docs: docs/planning/
Git: commit on work branches as pieces land; never push unasked.
<!-- /stem -->
`;

const SHARED = `---
title: Shared initiative
summary: Two branches work on this at once.
owners: [Ada Lovelace]
started: 2026-11-21 09:00
---

## Plan

- [x] One · 2026-11-21 09:30

- [ ] Two

- [ ] Three

- [ ] Four
`;

const entry = (title) =>
  `---\ntype: change\nby: Ada Lovelace\ninitiative: shared\n---\n# ${title}\n\nWhy: w.\nWhat: x.\n`;

test('two branches that follow the skill merge clean', () => {
  const r = repository({
    'CLAUDE.md': BLOCK,
    [`${P}/active/shared/work.md`]: SHARED,
    [`${P}/active/closing/work.md`]:
      '---\ntitle: Closing\nstarted: 2026-11-20 10:00\n---\n\n## Plan\n\n- [ ] Last\n',
    [`${P}/backlog/idea/work.md`]: '---\ntitle: Idea\n---\n',
    [`${P}/lessons/tests-single-file.md`]: 'Use the single-file form.\n',
    [`${P}/worklog/2026-11/2026-11-20-first.md`]: entry('First'),
  });

  r.branch('a', () => {
    r.change(`${P}/active/shared/work.md`, '- [ ] Two', '- [x] Two · 2026-11-21 10:05');
    r.change(
      `${P}/active/shared/work.md`,
      'owners: [Ada Lovelace]',
      'owners: [Ada Lovelace]\nwaiting: design review',
    );
    r.write(`${P}/worklog/2026-11/2026-11-21-totals-include-tax.md`, entry('Totals include tax'));
    r.write(`${P}/lessons/shell-quote-globs.md`, 'Quote the glob.\n');
    r.write(`${P}/active/alpha/work.md`, '---\ntitle: Alpha\n---\n\n## Plan\n\n- [ ] First\n');
    r.write(`${P}/active/alpha/contract.md`, '# Alpha — contract\n');
    // Close an initiative the way plan.md says: tick, stamp, archive, entry.
    r.change(`${P}/active/closing/work.md`, '- [ ] Last', '- [x] Last · 2026-11-21 10:30');
    r.change(
      `${P}/active/closing/work.md`,
      'started: 2026-11-20 10:00',
      'started: 2026-11-20 10:00\nfinished: 2026-11-21 10:30',
    );
    mkdirSync(join(r.root, P, 'archive/2026'), { recursive: true });
    renameSync(join(r.root, P, 'active/closing'), join(r.root, P, 'archive/2026/closing'));
    r.write(`${P}/worklog/2026-11/2026-11-21-closing-shipped.md`, entry('Closing shipped'));
  });

  r.branch('b', () => {
    r.change(`${P}/active/shared/work.md`, '- [ ] Three', '- [x] Three · 2026-11-21 10:10');
    // An idea left out of the plan is a backlog card, never a line in it.
    r.write(
      `${P}/backlog/gift-cards/work.md`,
      '---\ntitle: Gift cards\n---\n\nFound while building shared.\n',
    );
    r.write(`${P}/active/shared/research/2026-11-21-providers.md`, '# Providers\n');
    r.write(
      `${P}/worklog/2026-11/2026-11-21-one-payment-provider.md`,
      entry('One payment provider'),
    );
    r.write(`${P}/lessons/env-no-cd-chains.md`, 'One command per call.\n');
    r.write(`${P}/active/beta/work.md`, '---\ntitle: Beta\n---\n\n## Plan\n\n- [ ] First\n');
    r.write(`${P}/backlog/faster-ci/work.md`, '---\ntitle: Faster CI\nlabels: [speed]\n---\n');
    renameSync(join(r.root, P, 'backlog/idea'), join(r.root, P, 'active/idea'));
  });

  assert.deepEqual(r.mergeBoth('a', 'b'), [], 'nothing conflicted');
  const shared = r.read(`${P}/active/shared/work.md`);
  assert.match(shared, /- \[x\] Two · 2026-11-21 10:05/);
  assert.match(shared, /- \[x\] Three · 2026-11-21 10:10/);
  assert.match(shared, /waiting: design review/);
  assert.match(r.read(`${P}/backlog/gift-cards/work.md`), /Found while building shared/);
  assert.match(r.read(`${P}/archive/2026/closing/work.md`), /finished: 2026-11-21 10:30/);
  const files = r.git('ls-files', P).trim().split('\n');
  assert.equal(files.filter((f) => f.includes('/worklog/')).length, 4);
  assert.equal(files.filter((f) => f.includes('/lessons/')).length, 3);
  assert.ok(
    !files.some((f) => f.startsWith(`${P}/active/closing/`)),
    'the closed folder left active/',
  );
  assert.equal(r.read('CLAUDE.md'), BLOCK, 'the managed block was never touched');
});

test('after a squash merge, git names the commit and pull request of an entry', () => {
  const r = repository({ 'README.md': 'x\n' });
  const file = `${P}/worklog/2026-11/2026-11-21-totals-include-tax.md`;
  r.branch('feature', () => {
    r.write('src/totals.js', 'export const tax = true;\n');
    r.write(file, entry('Totals include tax'));
  });
  r.git('checkout', '-q', 'main');
  r.git('merge', '-q', '--squash', 'feature');
  r.git('commit', '-q', '-m', 'Totals include tax (#42)');
  const found = r.git('log', '--diff-filter=A', '--format=%h %s', '--', file).trim();
  assert.match(
    found,
    /^[0-9a-f]{7,} Totals include tax \(#42\)$/,
    'no stored reference was needed',
  );
});

test('the 0.1 shapes conflict — which is why they are gone', () => {
  const r = repository({
    'CLAUDE.md':
      '<!-- stem -->\nAlways work through the stem skill.\nNow: nothing yet.\n<!-- /stem -->\n',
    [`${P}/worklog.md`]: '# Worklog\n\n## 2026-11-20 · fix · Older\n\nBy: A\nRef: abc1234\n',
    [`${P}/active/shared/work.md`]: '## Plan\n\n- [ ] One\n- [ ] Two\n- [ ] Three\n',
  });
  const prepend = (title) =>
    r.change(
      `${P}/worklog.md`,
      '# Worklog\n\n',
      `# Worklog\n\n## 2026-11-21 · feat · ${title}\n\nBy: A\nRef: pending\n\n`,
    );
  r.branch('a', () => {
    prepend('From A');
    r.change('CLAUDE.md', 'Now: nothing yet.', 'Now: initiative A — piece two.');
    r.change(`${P}/active/shared/work.md`, '- [ ] One', '- [x] One');
  });
  r.branch('b', () => {
    prepend('From B');
    r.change('CLAUDE.md', 'Now: nothing yet.', 'Now: initiative B — piece one.');
    r.change(`${P}/active/shared/work.md`, '- [ ] Two', '- [x] Two');
  });
  assert.deepEqual(r.mergeBoth('a', 'b').sort(), [
    'CLAUDE.md',
    `${P}/active/shared/work.md`,
    `${P}/worklog.md`,
  ]);
});
