// Tests for the board script. Zero dependencies: node --test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  applyMove,
  findPlanningDir,
  numbers,
  numbersText,
  page,
  parseEstimate,
  parseFrontmatter,
  parsePieces,
  renderMarkdown,
  scan,
  serve,
  setFrontmatter,
  toText,
  webUrl,
  workedMinutes,
} from '../skills/stem/scripts/board.mjs';

const P = 'docs/planning';
const SCRIPT = fileURLToPath(new URL('../skills/stem/scripts/board.mjs', import.meta.url));

function project(files) {
  const root = mkdtempSync(join(tmpdir(), 'stem-board-'));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

const card = (lines, body = '') => `---\n${lines.join('\n')}\n---\n\n${body}`;

const SAMPLE = {
  [`${P}/backlog/dark-mode/work.md`]: card([
    'title: Dark mode',
    'summary: A dark theme.',
    'labels: [ui]',
  ]),
  [`${P}/active/checkout/work.md`]: card(
    [
      'title: Checkout flow',
      'summary: Card and wallet checkout.',
      'owners: [Ada Lovelace, Grace Hopper]',
      'labels: [payments, web]',
      'started: 2026-11-20 09:00 +0100',
      'estimate: 2–3h',
    ],
    [
      '## Plan',
      '',
      '- [x] Cart totals · 2026-11-20 09:30 +0100',
      '',
      '- [x] Payment form, with a long description that',
      '      wraps onto a second line · 2026-11-20 10:10 +0100',
      '',
      '- [ ] Receipts',
      '',
      '## Notes',
      '',
      '- [ ] Not a piece',
    ].join('\n'),
  ),
  [`${P}/active/checkout/contract.md`]: '# Checkout — contract\n\nGoal: sell things.\n',
  [`${P}/active/checkout/research/2026-11-20-providers.md`]: '# Providers\n\nFindings.\n',
  [`${P}/active/billing/work.md`]: card(['title: Billing', 'waiting: finance sign-off']),
  [`${P}/archive/2026/onboarding/work.md`]: card(
    [
      'title: Onboarding',
      'started: 2026-11-18 10:00 +0100',
      'estimate: 1-2 h',
      'finished: 2026-11-18 12:00 +0100',
    ],
    '## Plan\n\n- [x] One · 2026-11-18 10:40 +0100\n\n- [x] Two · 2026-11-18 11:00 +0100\n\n- [x] Three · 2026-11-18 12:00 +0100\n',
  ),
  [`${P}/worklog/2026-11/2026-11-20-checkout-totals.md`]:
    '---\ntype: change\nby: Ada Lovelace\ninitiative: checkout\n---\n# Totals include tax\n\nWhy: they did not.\n',
  [`${P}/lessons/tests-single-file.md`]:
    '`pnpm test a.test.ts` runs everything. Use `pnpm vitest run a.test.ts`.\n',
};

test('frontmatter: scalars, inline lists, dashed lists, and a dash run inside a value', () => {
  const { data, body, has } = parseFrontmatter(
    '---\ntitle: A --- B\nlabels: [one, "two"]\nowners:\n  - Ada\n  - Grace\n---\n\nBody\n',
  );
  assert.equal(has, true);
  assert.equal(data.title, 'A --- B');
  assert.deepEqual(data.labels, ['one', 'two']);
  assert.deepEqual(data.owners, ['Ada', 'Grace']);
  assert.equal(body.trim(), 'Body');
  assert.equal(parseFrontmatter('# No frontmatter\n').has, false);
  const bom = String.fromCharCode(0xfeff);
  assert.equal(parseFrontmatter(`${bom}---\ntitle: Marked\n---\n`).data.title, 'Marked');
});

test('setFrontmatter changes only the keys it is given', () => {
  const before = '---\ntitle: T\nowners:\n  - Ada\nlabels: [a]\n---\n\nBody\n';
  const after = setFrontmatter(before, { waiting: 'review', owners: null });
  assert.equal(after, '---\ntitle: T\nlabels: [a]\nwaiting: review\n---\n\nBody\n');
  assert.equal(
    setFrontmatter(after, { waiting: null }),
    '---\ntitle: T\nlabels: [a]\n---\n\nBody\n',
  );
  assert.equal(setFrontmatter('# Old\n', { waiting: null }), '# Old\n', 'nothing to remove');
  assert.equal(
    setFrontmatter('# Old\n', { started: '2026-01-01 10:00' }),
    '---\nstarted: 2026-01-01 10:00\n---\n\n# Old\n',
  );
});

test('setFrontmatter keeps line endings and puts a new field in its usual place', () => {
  const crlf = '---\r\ntitle: T\r\nlabels: [a]\r\n---\r\n\r\nBody\r\n';
  assert.equal(
    setFrontmatter(crlf, { waiting: 'review' }),
    '---\r\ntitle: T\r\nlabels: [a]\r\nwaiting: review\r\n---\r\n\r\nBody\r\n',
  );
  const base = '---\ntitle: T\nlabels: [a]\nestimate: 2h\n---\n';
  assert.equal(
    setFrontmatter(base, { waiting: 'x' }),
    '---\ntitle: T\nlabels: [a]\nwaiting: x\nestimate: 2h\n---\n',
  );
  assert.equal(
    setFrontmatter(base, { finished: 'f' }),
    '---\ntitle: T\nlabels: [a]\nestimate: 2h\nfinished: f\n---\n',
  );
  assert.equal(
    setFrontmatter(base, { summary: 's' }),
    '---\ntitle: T\nsummary: s\nlabels: [a]\nestimate: 2h\n---\n',
  );
});

test('pieces: only the Plan section, wrapped lines, tick stamps with their offset', () => {
  const pieces = parsePieces(parseFrontmatter(SAMPLE[`${P}/active/checkout/work.md`]).body);
  assert.equal(pieces.length, 3);
  assert.deepEqual(pieces[0], { done: true, text: 'Cart totals', at: '2026-11-20 09:30 +0100' });
  assert.equal(pieces[1].at, '2026-11-20 10:10 +0100');
  assert.match(pieces[1].text, /wraps onto a second line$/);
  assert.equal(pieces[2].done, false);
  assert.equal(
    parsePieces('## Plan\n\n- [x] Old stamp · 2026-08-05 12:28\n')[0].at,
    '2026-08-05 12:28',
  );
  // A 0.1 work.md has no Plan heading: every top-level checkbox counts.
  assert.equal(parsePieces('- [x] a\n- [ ] b\n  - [ ] nested\n').length, 2);
});

// Everything the renderer may write. Whatever is left after these are
// removed must hold no angle bracket: no tag came from the source.
const WRITTEN = [
  /<\/?(p|h[1-6]|ul|ol|li|code|pre|strong|em|blockquote|table|thead|tbody|tr|th|td)>/g,
  /<hr>/g,
  /<li class="task">/g,
  /<input type="checkbox" disabled( checked)?>/g,
  /<a href="(https?:\/\/|mailto:)[^"<>]*" target="_blank" rel="noopener noreferrer">/g,
  /<\/a>/g,
];
const stray = (html) => WRITTEN.reduce((rest, tag) => rest.replace(tag, ''), html);

test('markdown is escaped before any tag is added', () => {
  const html = renderMarkdown(
    '# T <script>alert(1)</script>\n\n[x](javascript:alert(1)) [ok](https://example.com) <img src=x onerror=1>\n\n`<b>`',
  );
  assert.ok(!/[<>]/.test(stray(html)), stray(html));
  assert.match(
    html,
    /<a href="https:\/\/example\.com" target="_blank" rel="noopener noreferrer">ok<\/a>/,
  );
  assert.match(html, /<code>&lt;b&gt;<\/code>/);
});

test('markdown: one pattern can never write inside what another wrote', () => {
  // A link whose target holds an autolink once closed the attribute early.
  const nested =
    "[x](https://a/<https://b/onmouseover=location='javascript:alert\\x281\\x29'//>) " +
    '[y](https://a/<https://b/autofocus/onfocus=alert(1)//>) ' +
    '[`c`](https://a/`"onmouseover=1`) <https://a/"onmouseover="1> [z](https://a/**b**"x)';
  const html = renderMarkdown(nested);
  assert.ok(!/[<>]/.test(stray(html)), stray(html));
  assert.ok(!/<[^>]*\son\w+=/i.test(html), html);

  // And for inputs nobody thought of: build thousands from the pieces.
  const parts = [
    '[',
    ']',
    '(',
    ')',
    '<',
    '>',
    '`',
    '*',
    '**',
    '"',
    "'",
    '&',
    ' ',
    '\n',
    'https://a/',
    'mailto:a@b',
    'javascript:',
    'onmouseover=alert(1)',
    'x',
    '- ',
    '# ',
    '| a | b |\n| --- | --- |\n',
    '> ',
    '```\n',
    String.fromCharCode(0),
    '0',
    '&lt;',
  ];
  let seed = 20261121;
  const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
  for (let i = 0; i < 4000; i++) {
    let source = '';
    for (let n = 2 + (next() % 14); n > 0; n--) source += parts[next() % parts.length];
    const out = renderMarkdown(source);
    assert.ok(!/[<>]/.test(stray(out)), `${JSON.stringify(source)} → ${out}`);
  }
});

test('markdown: lists, tasks, fences, tables, and input that matches nothing', () => {
  const html = renderMarkdown(
    '- a\n  - b\n- [x] done\n\n1. one\n\n```\n<x>\n```\n\n| h | i |\n| --- | --- |\n| 1 | 2 |\n\n> quoted\n\n---\n',
  );
  assert.match(
    html,
    /<ul><li>a<ul><li>b<\/li><\/ul><\/li><li class="task"><input type="checkbox" disabled checked> done<\/li><\/ul>/,
  );
  assert.match(html, /<ol><li>one<\/li><\/ol>/);
  assert.match(html, /<pre><code>&lt;x&gt;<\/code><\/pre>/);
  assert.match(html, /<table><thead><tr><th>h<\/th><th>i<\/th><\/tr><\/thead>/);
  assert.match(html, /<blockquote><p>quoted<\/p><\/blockquote>/);
  assert.match(html, /<hr>/);
  for (const odd of ['####### seven', '>', '```', '|', '* * *', '-', '   # indented'])
    assert.equal(typeof renderMarkdown(odd), 'string');
});

test('scan: columns, derived fields, documents, entries, lessons', () => {
  const model = scan(project(SAMPLE), P);
  const by = Object.fromEntries(model.cards.map((c) => [c.slug, c]));
  assert.equal(by['dark-mode'].column, 'backlog');
  assert.equal(by.checkout.column, 'active');
  assert.equal(by.billing.column, 'waiting', 'active plus a waiting line is the Waiting column');
  assert.equal(by.onboarding.column, 'done');
  assert.deepEqual(by.checkout.owners, ['Ada Lovelace', 'Grace Hopper']);
  assert.deepEqual(
    by.checkout.docs.map((d) => d.name),
    ['work.md', 'contract.md', 'research/2026-11-20-providers.md'],
  );
  assert.equal(model.entries[0].title, 'Totals include tax');
  assert.equal(model.entries[0].initiative, 'checkout');
  assert.equal(model.lessons[0].name, 'tests-single-file');
  assert.match(toText(model), /WAITING \(1\)[\s\S]*waiting on: finance sign-off/);
});

test('scan reads a 0.1 layout as it stands', () => {
  const model = scan(
    project({
      [`${P}/active/v1-build/work.md`]:
        '# v1-build "First usable version" — work\n\nState: built and verified.\n\n## Plan\n\n- [x] a\n- [ ] b\n',
      [`${P}/active/videos/work.md`]: '# Demo videos: work\n\nStatus: five films built.\n',
      [`${P}/active/gtm/work.md`]: '# Work — GTM and launch\n',
      [`${P}/active/bare/work.md`]: '# Work\n',
      [`${P}/active/listed/work.md`]: '---\nwaiting: [legal, finance]\n---\n',
      [`${P}/archive/2026/old/contract.md`]: '# old — contract\n\nGoal.\n',
      [`${P}/worklog.md`]:
        '# Worklog\n\n## 2026-08-05 · feat · First version\n\nBy: Ada\nWhy: needed.\nRef: abc1234\n\n## 2026-08-04 · fix · Login loop\n\nBy: Ada\n',
    }),
    P,
  );
  const by = Object.fromEntries(model.cards.map((c) => [c.slug, c]));
  assert.equal(by['v1-build'].title, 'First usable version');
  assert.equal(by['v1-build'].summary, 'built and verified.');
  assert.equal(by['v1-build'].pieces.length, 2);
  assert.equal(by.videos.title, 'Demo videos');
  assert.equal(by.gtm.title, 'GTM and launch');
  assert.equal(by.bare.title, 'Bare');
  assert.equal(by.listed.column, 'waiting');
  assert.equal(by.listed.waiting, 'legal, finance');
  assert.equal(by.old.title, 'Old');
  assert.deepEqual(
    model.entries.map((e) => [e.date, e.type, e.title, e.by]),
    [
      ['2026-08-05', 'feat', 'First version', 'Ada'],
      ['2026-08-04', 'fix', 'Login loop', 'Ada'],
    ],
  );
});

test('the planning folder comes from the managed block, in either form', () => {
  const now = project({
    'CLAUDE.md':
      '<!-- stem -->\nAlways work through the stem skill.\nPlanning docs: docs/stem/\n<!-- /stem -->\n',
    'docs/stem/README.md': 'x',
  });
  assert.equal(findPlanningDir(now), 'docs/stem');
  const before = project({
    'AGENTS.md':
      '<!-- stem -->\nsize the work, keep\ndocs/plans/ current, verify before done.\nNow: x\n<!-- /stem -->\n',
    'docs/plans/README.md': 'x',
  });
  assert.equal(findPlanningDir(before), 'docs/plans');
  assert.equal(findPlanningDir(project({ 'README.md': 'x' })), 'docs/planning');
  for (const outside of ['../elsewhere/', '/etc/', 'docs/../../elsewhere/'])
    assert.equal(
      findPlanningDir(
        project({ 'CLAUDE.md': `<!-- stem -->\nPlanning docs: ${outside}\n<!-- /stem -->\n` }),
      ),
      'docs/planning',
      'a path that leaves the repository is ignored',
    );
});

test('nothing is read or written through a symlink', () => {
  const root = project(SAMPLE);
  const outside = mkdtempSync(join(tmpdir(), 'stem-outside-'));
  writeFileSync(join(outside, 'notes.md'), '# Private notes\n\nNot for the board.\n');
  symlinkSync(outside, join(root, P, 'active/leak'));
  symlinkSync(join(outside, 'notes.md'), join(root, P, 'lessons/linked.md'));
  symlinkSync(join(outside, 'notes.md'), join(root, P, 'active/checkout/linked.md'));
  const model = scan(root, P);
  assert.ok(!model.cards.some((c) => c.slug === 'leak'));
  assert.ok(!JSON.stringify(model).includes('Private notes'));
  assert.throws(() => applyMove(root, P, { slug: 'leak', to: 'backlog' }), /unknown card/);
  assert.ok(!existsSync(join(outside, 'work.md')));
});

test('moves: one folder rename or one frontmatter line, and nothing else', () => {
  const root = project(SAMPLE);
  const now = new Date(2026, 10, 21, 15, 4);
  const front = (path) => parseFrontmatter(readFileSync(join(root, path), 'utf8')).data;
  const stamped = /^2026-11-21 15:04 [+-]\d{4}$/;

  assert.equal(
    applyMove(root, P, { slug: 'dark-mode', to: 'active' }, now),
    `${P}/active/dark-mode`,
  );
  assert.match(front(`${P}/active/dark-mode/work.md`).started, stamped);
  assert.ok(!existsSync(join(root, P, 'backlog/dark-mode')));

  applyMove(root, P, { slug: 'checkout', to: 'waiting', waiting: 'design review' }, now);
  assert.equal(front(`${P}/active/checkout/work.md`).waiting, 'design review');
  assert.equal(
    front(`${P}/active/checkout/work.md`).started,
    '2026-11-20 09:00 +0100',
    'an existing start is kept',
  );

  applyMove(root, P, { slug: 'billing', to: 'active' }, now);
  assert.equal(front(`${P}/active/billing/work.md`).waiting, undefined);

  assert.equal(
    applyMove(root, P, { slug: 'checkout', to: 'done' }, now),
    `${P}/archive/2026/checkout`,
  );
  const closed = front(`${P}/archive/2026/checkout/work.md`);
  assert.match(closed.finished, stamped);
  assert.equal(closed.waiting, undefined);
  assert.ok(existsSync(join(root, P, 'archive/2026/checkout/research/2026-11-20-providers.md')));

  applyMove(root, P, { slug: 'checkout', to: 'active' }, now);
  assert.equal(
    front(`${P}/active/checkout/work.md`).finished,
    undefined,
    'reopening clears the finish',
  );
});

test('moves refuse anything that is not a card and a column', () => {
  const root = project(SAMPLE);
  for (const slug of ['../../etc', 'a/b', '.git', '', 'nope'])
    assert.throws(() => applyMove(root, P, { slug, to: 'active' }), /unknown card/);
  assert.throws(() => applyMove(root, P, { slug: 'checkout', to: 'elsewhere' }), /unknown column/);
  mkdirSync(join(root, P, 'active/dark-mode'), { recursive: true });
  assert.throws(() => applyMove(root, P, { slug: 'dark-mode', to: 'active' }), /already exists/);
  assert.ok(
    existsSync(join(root, P, 'backlog/dark-mode/work.md')),
    'a refused move leaves the card where it was',
  );
});

test('timing: minutes over pieces per initiative, breaks and time zones handled', () => {
  const model = scan(project(SAMPLE), P);
  const by = Object.fromEntries(model.cards.map((c) => [c.slug, c]));
  assert.deepEqual(workedMinutes(by.checkout), { worked: 70, pieces: 2 });
  assert.deepEqual(workedMinutes(by.onboarding), { worked: 120, pieces: 3 });

  const ticks = (started, ...at) => ({
    started,
    pieces: at.map((t) => ({ done: true, at: t })),
  });
  assert.deepEqual(
    workedMinutes(ticks('2026-11-18 10:00', '2026-11-19 09:00', '2026-11-19 09:25')),
    { worked: 25, pieces: 1 },
    'an overnight gap is a break: neither its time nor its piece is counted',
  );
  assert.deepEqual(
    workedMinutes(
      ticks('2026-11-18 10:00', '2026-11-18 11:00', '2026-11-18 11:00', '2026-11-18 11:00'),
    ),
    { worked: 60, pieces: 3 },
    'pieces ticked together share the hour: 20 minutes each, not 60 and 0 and 0',
  );
  assert.deepEqual(
    workedMinutes(ticks('2026-11-18 14:00 +0200', '2026-11-18 12:20 +0000')),
    { worked: 20, pieces: 1 },
    'a desktop start and a cloud tick in another zone are 20 minutes apart',
  );

  const n = numbers(model);
  assert.equal(n.pieces, 5);
  assert.equal(n.minutesPerPiece, 38);
  assert.equal(n.fastestInitiative, 35);
  assert.equal(n.slowestInitiative, 40);
  assert.equal(n.enough, false, 'two initiatives and five pieces are too few to lean on');
  assert.match(numbersText(n), /Too little on record/);
  assert.equal(n.elapsedMedianHours, 2);
  assert.deepEqual(n.checked, [{ slug: 'onboarding', likely: 60, upper: 120, worked: 120 }]);
  assert.equal(n.insideRange, 1);
});

test('estimates are read the way people write them', () => {
  assert.deepEqual(parseEstimate('2–3h'), [120, 180]);
  assert.deepEqual(parseEstimate('45m–2h'), [45, 120]);
  assert.deepEqual(parseEstimate('about 3h, up to 5'), [180, 300]);
  assert.deepEqual(parseEstimate('about 90 min'), [90, 90]);
  assert.deepEqual(parseEstimate('1.5 to 2 hours'), [90, 120]);
  assert.deepEqual(parseEstimate('1h 30m'), [90, 90]);
  assert.deepEqual(parseEstimate('2–3h (was 1–2h)'), [120, 180]);
  assert.deepEqual(parseEstimate('(was 1–2h) 2–3h'), [120, 180]);
  assert.deepEqual(parseEstimate('2 sessions, 3–5h'), [180, 300]);
  assert.equal(parseEstimate('soon'), null);
  assert.equal(parseEstimate(''), null);
});

test('timing: a batch of ticks after a break is not counted as instant work', () => {
  const ticks = (started, ...at) => ({
    started,
    pieces: at.map((t) => ({ done: true, at: t })),
  });
  assert.deepEqual(
    workedMinutes(
      ticks('2026-11-18 09:00', '2026-11-18 14:00', '2026-11-18 14:01', '2026-11-18 14:02'),
    ),
    { worked: 0, pieces: 0 },
    'five hours with no tick, then three at once: how long each took is not known',
  );
  assert.deepEqual(
    workedMinutes(
      ticks('2026-11-18 09:00', '2026-11-18 10:30', '2026-11-18 10:31', '2026-11-18 10:33'),
    ),
    { worked: 93, pieces: 3 },
    'the same batch after ninety minutes is ninety-three minutes for three pieces',
  );
  assert.deepEqual(
    workedMinutes(
      ticks('2026-11-18 10:00', '2026-11-18 10:40', '2026-11-19 10:30', '2026-11-19 10:31'),
    ),
    { worked: 40, pieces: 1 },
    'two pieces ticked together on resuming next day are left out, not counted at zero',
  );
  assert.deepEqual(
    workedMinutes(ticks('2026-11-18 14:05', '2026-11-18 15:30 +0100')),
    { worked: 85, pieces: 1 },
    'a stamp without an offset takes the one its neighbours were written with',
  );
  assert.equal(
    parsePieces('## Plan\n\n- [x] With seconds · 2026-11-18 15:30:12 +0100\n')[0].at,
    '2026-11-18 15:30 +0100',
  );
  const slow = (slug) => ({
    slug,
    column: 'done',
    estimate: '',
    activity: '',
    finished: '',
    ...ticks('2026-11-18 09:00', '2026-11-18 14:00', '2026-11-18 14:01', '2026-11-18 14:02'),
  });
  const n = numbers({ cards: [slow('a'), slow('b'), slow('c')] });
  assert.equal(n.pieces, 0, 'three such initiatives say nothing, rather than "0 minutes a piece"');
  assert.match(numbersText(n), /No timing on record/);
});

test('markdown: very deep quotes and very long lines are text, not a crash', () => {
  assert.equal(typeof renderMarkdown('>'.repeat(20000) + ' x'), 'string');
  const before = Date.now();
  assert.ok(!/[<>]/.test(stray(renderMarkdown('[a'.repeat(60000)))));
  assert.ok(Date.now() - before < 1500, 'a hostile line does not stall the page');
});

test('moves: a link in the way stops the move, and the folder shown is the one moved', () => {
  const root = project({
    ...SAMPLE,
    [`${P}/backlog/checkout/work.md`]: card(['title: An older checkout idea']),
    [`${P}/archive/2025/billing/work.md`]: card(['title: Billing, last year']),
  });
  // Two cards share a name: the path the page showed says which one.
  assert.equal(
    applyMove(root, P, { slug: 'billing', path: `${P}/archive/2025/billing`, to: 'backlog' }),
    `${P}/backlog/billing`,
  );
  assert.ok(existsSync(join(root, P, 'active/billing/work.md')), 'the active one stayed put');
  assert.throws(
    () => applyMove(root, P, { slug: 'billing', path: `${P}/../../etc`, to: 'active' }),
    /unknown card/,
  );

  // A symlinked work.md is refused before anything is renamed.
  const outside = mkdtempSync(join(tmpdir(), 'stem-outside-'));
  writeFileSync(join(outside, 'notes.md'), 'private\n');
  mkdirSync(join(root, P, 'backlog/linked'), { recursive: true });
  symlinkSync(join(outside, 'notes.md'), join(root, P, 'backlog/linked/work.md'));
  assert.throws(() => applyMove(root, P, { slug: 'linked', to: 'done' }), /unknown card/);
  assert.ok(existsSync(join(root, P, 'backlog/linked')), 'refused before the rename, not after');

  // A column that is itself a link is not a column.
  const other = project(SAMPLE);
  mkdirSync(join(outside, 'elsewhere'));
  writeFileSync(join(outside, 'elsewhere', 'secret.md'), '# Secret lesson\n');
  symlinkSync(join(outside, 'elsewhere'), join(other, P, 'research'));
  symlinkSync(join(outside, 'elsewhere'), join(other, P, 'archive/2031'));
  const lessons = project({ [`${P}/backlog/x/work.md`]: card(['title: X']) });
  symlinkSync(join(outside, 'elsewhere'), join(lessons, P, 'lessons'));
  symlinkSync(join(outside, 'elsewhere'), join(lessons, P, 'active'));
  assert.ok(!JSON.stringify(scan(lessons, P)).includes('Secret'));
  assert.throws(() => applyMove(lessons, P, { slug: 'x', to: 'active' }), /unknown column/);
  assert.ok(existsSync(join(lessons, P, 'backlog/x/work.md')));
  assert.ok(
    !existsSync(join(outside, 'elsewhere', 'x')),
    'nothing was moved out of the repository',
  );
});

test('the page is one file that asks nothing of the network', () => {
  const root = project({
    ...SAMPLE,
    [`${P}/active/nasty/work.md`]: card(
      ['title: </script><script>alert(1)</script>'],
      'Body </script> text\n',
    ),
  });
  const html = page(scan(root, P));
  assert.equal(html.match(/<script/g).length, 3, 'data, config and the page script — no others');
  assert.ok(!/<link\b|<iframe\b|<img\b|@import|url\(|\bsrc=/.test(html));
  assert.ok(!/https?:\/\/(?!example\.com)/.test(html), 'no address the fixtures did not put there');
  assert.match(html, /"title":"\\u003c\/script>/);
  assert.ok(
    !/window\.prompt|m\.title/.test(html),
    'no browser prompt, and no title in a copied prompt',
  );
});

test('page --out writes a new .html file or an earlier board, and nothing else', () => {
  const root = project(SAMPLE);
  const dir = mkdtempSync(join(tmpdir(), 'stem-out-'));
  const run = (...args) =>
    execFileSync(process.execPath, [SCRIPT, ...args, '--root', root], { stdio: 'pipe' }).toString();
  const board = join(dir, 'board.html');
  assert.equal(run('page', '--out', board).trim(), board);
  assert.equal(run('page', '--out', board).trim(), board, 'an earlier board may be replaced');
  const other = join(dir, 'notes.html');
  writeFileSync(other, '<p>mine</p>');
  assert.throws(() => run('page', '--out', other), /not a board page/);
  assert.equal(readFileSync(other, 'utf8'), '<p>mine</p>');
  assert.throws(() => run('page', '--out', join(dir, 'board.txt')), /\.html/);
  assert.throws(() => run('text', '--dir', '../'), /No planning folder/);
});

test('remote addresses become web addresses without being fetched', () => {
  assert.equal(webUrl('git@github.com:owner/repo.git\n'), 'https://github.com/owner/repo');
  assert.equal(
    webUrl('https://token@gitlab.com/group/sub/repo.git'),
    'https://gitlab.com/group/sub/repo',
  );
  assert.equal(webUrl('ssh://git@host.example:2222/owner/repo'), 'https://host.example/owner/repo');
  assert.equal(webUrl('/local/path'), '');
});

test('git supplies the links: pull requests on cards, the adding commit on entries', () => {
  const root = project(SAMPLE);
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: root,
      stdio: 'pipe',
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 't',
        GIT_AUTHOR_EMAIL: 't@example.com',
        GIT_COMMITTER_NAME: 't',
        GIT_COMMITTER_EMAIL: 't@example.com',
        GIT_CONFIG_GLOBAL: '/dev/null',
        GIT_CONFIG_SYSTEM: '/dev/null',
      },
    });
  git('init', '-q', '-b', 'main');
  git('remote', 'add', 'origin', 'git@github.com:owner/repo.git');
  git('add', '-A');
  git('commit', '-q', '-m', 'Checkout totals include tax (#12)');
  const model = scan(root, P);
  assert.equal(model.project, 'repo');
  assert.equal(model.repoUrl, 'https://github.com/owner/repo');
  assert.deepEqual(model.cards.find((c) => c.slug === 'checkout').prs, [12]);
  assert.equal(model.entries[0].pr, 12);
  assert.match(model.entries[0].hash, /^[0-9a-f]{7,}$/);
});

function call(url, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((done, failed) => {
    const req = request(url, { method, headers }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => done({ status: res.statusCode, headers: res.headers, text }));
    });
    req.on('error', failed);
    req.end(body);
  });
}

test('serve: loopback, a secret address, and a move needs this page and its token', async () => {
  const root = project(SAMPLE);
  const { server, url, token } = await serve(root, P, { log: () => {} });
  const origin = new URL(url).origin;
  try {
    assert.equal(server.address().address, '127.0.0.1');
    assert.ok(url.endsWith(`/${token}/`), 'the token is part of the address');
    const home = await call(url);
    assert.equal(home.status, 200);
    assert.match(home.headers['content-security-policy'], /script-src 'sha256-[^']+'/);
    assert.match(home.headers['content-security-policy'], /frame-ancestors 'none'/);
    assert.equal(home.headers['x-frame-options'], 'DENY');

    assert.equal((await call(origin + '/')).status, 404, 'finding the port is not enough');
    assert.equal((await call(origin + '/api/move', { method: 'POST' })).status, 404);
    assert.equal((await call(url, { headers: { host: 'evil.example' } })).status, 403);

    const json = { 'content-type': 'application/json' };
    const move = JSON.stringify({ slug: 'dark-mode', to: 'active' });
    const post = (headers, body = move) =>
      call(url + 'api/move', { method: 'POST', headers, body });
    assert.equal((await post(json)).status, 403, 'no token header');
    assert.equal((await post({ ...json, 'x-stem-token': 'wrong' })).status, 403);
    assert.equal(
      (await post({ ...json, 'x-stem-token': token, origin: 'https://evil.example' })).status,
      403,
    );
    assert.equal((await post({ 'content-type': 'text/plain', 'x-stem-token': token })).status, 415);
    assert.equal(
      (await post({ ...json, 'x-stem-token': token }, '{"slug":"../x","to":"active"}')).status,
      400,
    );
    assert.ok(existsSync(join(root, P, 'backlog/dark-mode')), 'nothing moved by a refused request');

    const ok = await post({ ...json, 'x-stem-token': token, origin });
    assert.equal(ok.status, 200);
    assert.ok(existsSync(join(root, P, 'active/dark-mode/work.md')));
    assert.equal(
      JSON.parse(ok.text).model.cards.find((c) => c.slug === 'dark-mode').column,
      'active',
    );
  } finally {
    server.close();
    server.closeAllConnections?.();
  }
});
