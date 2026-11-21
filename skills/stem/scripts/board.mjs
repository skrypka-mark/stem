#!/usr/bin/env node
// stem board — a view of a project's planning folder.
//
// Reads the planning folder and nothing else it was not pointed at. Uses
// Node built-ins only, opens no outbound connection, and writes exactly
// two kinds of thing: the page it was asked for, and — only under
// `serve`, only when a card is dragged — the planning files that drag
// names. The records stay the source of truth; nothing depends on this.

import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { tmpdir, userInfo } from 'node:os';
import { pathToFileURL } from 'node:url';

export const COLUMNS = [
  ['backlog', 'Backlog'],
  ['active', 'Active'],
  ['waiting', 'Waiting'],
  ['done', 'Done'],
];
const STAMP =
  /\s*·\s*(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::\d{2})?(?:\s*(Z|[+-]\d{2}:?\d{2}))?\s*$/;
const SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const DOC_LIMIT = 120_000; // characters of markdown rendered per document
const BREAK_MINUTES = 120; // a longer gap between ticks is a break, not work
const BATCH_MINUTES = 5; // ticks this close together were made in one go
const LINE_LIMIT = 4000; // longer text is escaped and left alone
const QUOTE_DEPTH = 8; // deeper blockquotes are text
const BOM = String.fromCharCode(0xfeff);
const MARK = String.fromCharCode(0); // fences markup the renderer has already written

// ---------------------------------------------------------------- files

const isDir = (p) => {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
};
// Inside the planning folder only real files and folders count: a
// symlink could lead a read, or a move, outside it.
const realDir = (p) => {
  try {
    return lstatSync(p).isDirectory();
  } catch {
    return false;
  }
};
const realFile = (p) => {
  try {
    return lstatSync(p).isFile();
  } catch {
    return false;
  }
};
const under = (root, target) => {
  const rel = relative(root, target);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
};
// Inside the repository as written, and still inside it once every
// symlink on the way has been followed.
const inside = (root, dir) => {
  if (!under(resolve(root), resolve(root, dir))) return false;
  try {
    return under(realpathSync(root), realpathSync(resolve(root, dir)));
  } catch {
    return true; // not there yet: the caller's own check will say so
  }
};
// The names in a folder of the planning tree — none, if it is a link.
const names = (p) => (realDir(p) ? list(p) : []);
const read = (p) => {
  try {
    return readFileSync(p, 'utf8');
  } catch {
    return '';
  }
};
const list = (p) => {
  try {
    return readdirSync(p).filter((n) => !n.startsWith('.'));
  } catch {
    return [];
  }
};
const posix = (p) => p.split(sep).join('/');

function markdownFiles(dir, depth = 2, base = dir) {
  const out = [];
  for (const name of names(dir).sort()) {
    const full = join(dir, name);
    if (realDir(full)) {
      if (depth > 0) out.push(...markdownFiles(full, depth - 1, base));
    } else if (name.endsWith('.md') && realFile(full)) out.push(posix(relative(base, full)));
  }
  return out;
}

function git(root, args) {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 8000,
      maxBuffer: 32 * 1024 * 1024,
    });
  } catch {
    return '';
  }
}

export function findRoot(cwd = process.cwd()) {
  return git(cwd, ['rev-parse', '--show-toplevel']).trim() || resolve(cwd);
}

// The planning folder is the one the managed block names; docs/planning
// when it names none.
export function findPlanningDir(root) {
  for (const file of ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md']) {
    const block = /<!--\s*stem\s*-->([\s\S]*?)<!--\s*\/stem\s*-->/.exec(read(join(root, file)));
    if (!block) continue;
    const flat = block[1].replace(/\s+/g, ' ');
    const named =
      /Planning docs:\s*`?([^\s`]+)`?/.exec(flat) || /keep\s+`?([^\s`]+\/)`?\s+current/.exec(flat);
    if (named) {
      const dir = named[1].replace(/\/+$/, '').replace(/[.,;]$/, '');
      if (dir && inside(root, dir) && isDir(join(root, dir))) return dir;
    }
  }
  return 'docs/planning';
}

// ---------------------------------------------------------- frontmatter

const FRONT = /^---\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;
const scalar = (v) => v.trim().replace(/^(['"])(.*)\1$/, '$2');

// A deliberately small reader: `key: value`, `key: [a, b]`, and a
// dashed list under a bare `key:`. Anything else is kept as text.
export function parseFrontmatter(source) {
  const text = source.startsWith(BOM) ? source.slice(1) : source;
  const m = FRONT.exec(text);
  if (!m) return { data: {}, body: text, has: false };
  const data = {};
  let key = null;
  for (const line of (m[1] || '').split(/\r?\n/)) {
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item && key) {
      if (!Array.isArray(data[key])) data[key] = [];
      data[key].push(scalar(item[1]));
      continue;
    }
    const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
    if (!kv) continue;
    key = kv[1];
    const value = kv[2].trim();
    if (/^\[.*\]$/.test(value))
      data[key] = value.slice(1, -1).split(',').map(scalar).filter(Boolean);
    else data[key] = scalar(value);
  }
  return { data, body: text.slice(m[0].length), has: true };
}

const FIELD_ORDER = [
  'title',
  'summary',
  'owners',
  'labels',
  'waiting',
  'started',
  'estimate',
  'finished',
];

// Sets or removes (null) keys, touching no other line and keeping the
// file's own line endings. A new key goes to its usual place among the
// card's fields, so two branches adding different ones seldom collide.
export function setFrontmatter(source, changes) {
  const bom = source.startsWith(BOM) ? BOM : '';
  const text = bom ? source.slice(1) : source;
  const m = FRONT.exec(text);
  const eol = /\r\n/.test(m ? m[0] : text) ? '\r\n' : '\n';
  const lines = m && m[1] ? m[1].split(/\r?\n/) : [];
  const keyOf = (line) => (/^([A-Za-z_][\w-]*):/.exec(line) || [])[1];
  const span = (at) => {
    let end = at + 1;
    while (end < lines.length && /^\s+-\s/.test(lines[end])) end++;
    return end;
  };
  let changed = false;
  for (const [key, value] of Object.entries(changes)) {
    const at = lines.findIndex((l) => keyOf(l) === key);
    if (value === null || value === undefined) {
      if (at >= 0) {
        lines.splice(at, span(at) - at);
        changed = true;
      }
      continue;
    }
    const line = `${key}: ${String(value).replace(/\r?\n/g, ' ').trim()}`;
    changed = true;
    if (at >= 0) {
      lines.splice(at, span(at) - at, line);
      continue;
    }
    const rank = FIELD_ORDER.indexOf(key);
    let where = lines.length;
    if (rank >= 0) {
      where = 0;
      lines.forEach((l, i) => {
        const r = FIELD_ORDER.indexOf(keyOf(l));
        if (r >= 0 && r < rank) where = span(i);
      });
    }
    lines.splice(where, 0, line);
  }
  if (!changed) return source;
  const front = `---${eol}${lines.join(eol)}${lines.length ? eol : ''}---${eol}`;
  return bom + (m ? front + text.slice(m[0].length) : `${front}${eol}${text}`);
}

// --------------------------------------------------------------- pieces

// Checklist items of the plan. When the document has a "Plan" heading
// only that section counts; otherwise (0.1 layouts) every top-level
// checkbox does.
export function parsePieces(body) {
  const lines = body.split(/\r?\n/);
  const start = lines.findIndex((l) => /^#{1,6}\s+Plan\b/i.test(l));
  let scope = lines;
  if (start >= 0) {
    const level = /^#+/.exec(lines[start])[0].length;
    let end = lines.length;
    for (let i = start + 1; i < lines.length; i++) {
      const h = /^(#+)\s/.exec(lines[i]);
      if (h && h[1].length <= level) {
        end = i;
        break;
      }
    }
    scope = lines.slice(start + 1, end);
  }
  const out = [];
  let current = null;
  let fenced = false;
  for (const line of scope) {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced;
      current = null;
      continue;
    }
    if (fenced) continue;
    const item = /^- \[( |x|X)\]\s+(.*)$/.exec(line);
    if (item) {
      current = { done: item[1] !== ' ', text: item[2].trim() };
      out.push(current);
    } else if (current && /^\s{2,}\S/.test(line) && !/^\s*([-*+]|\d+[.)])\s/.test(line)) {
      current.text += ' ' + line.trim();
    } else current = null;
  }
  for (const piece of out) {
    const stamp = STAMP.exec(piece.text);
    if (stamp) {
      piece.at = `${stamp[1]} ${stamp[2]}${stamp[3] ? ' ' + stamp[3] : ''}`;
      piece.text = piece.text.slice(0, stamp.index).trim();
    }
  }
  return out;
}

// ------------------------------------------------------------- markdown

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const LINK = ' target="_blank" rel="noopener noreferrer"';
const PARKED = new RegExp(MARK + '(\\d+)' + MARK, 'g');
const AUTOLINK = new RegExp('&lt;(https?://(?:[^\\s<>&"\'' + MARK + ']|&amp;)+)&gt;', 'g');
// A link target is an address and nothing else: no marker, and none of
// the characters that could end the attribute it is written into.
const safeHref = (href) =>
  /^(https?:\/\/|mailto:)/i.test(href) && !href.includes(MARK) && !/&(lt|gt|quot|#39);/.test(href);

// Every tag this writes is parked behind a marker the moment it is made,
// so no later pattern can match inside markup an earlier one produced.
// What stays between the markers is escaped text and nothing else.
function inline(text) {
  if (text.length > LINE_LIMIT) return esc(text.split(MARK).join(''));
  const parked = [];
  const park = (html) => MARK + (parked.push(html) - 1) + MARK;
  let t = esc(text.split(MARK).join(''));
  t = t.replace(/`([^`]+)`/g, (_, code) => park(`<code>${code}</code>`));
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (all, label, href) =>
    safeHref(href) ? park(`<a href="${href}"${LINK}>`) + label + park('</a>') : label,
  );
  t = t.replace(AUTOLINK, (_, href) => park(`<a href="${href}"${LINK}>${href}</a>`));
  t = t.replace(/\*\*([^*]+)\*\*/g, (_, strong) => park('<strong>') + strong + park('</strong>'));
  t = t.replace(
    /(^|[\s(])\*([^*\s][^*]*)\*(?=$|[\s).,;:!?])/g,
    (_, lead, em) => lead + park('<em>') + em + park('</em>'),
  );
  // A parked piece can hold a marker of its own: a code span in a link's label.
  for (let depth = 0; depth < 4 && t.includes(MARK); depth++)
    t = t.replace(PARKED, (_, i) => parked[Number(i)] ?? '');
  return t.split(MARK).join('');
}

// Small, safe markdown: every character of the source is escaped before
// any tag is added, and only http(s) and mailto links become links.
export function renderMarkdown(source, depth = 0) {
  const lines = String(source).split(MARK).join('').replace(/\t/g, '    ').split(/\r?\n/);
  const out = [];
  const isItem = (l) => /^(\s*)([-*+]|\d+[.)])\s+/.exec(l);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = /^\s*(```|~~~)/.exec(line);
    if (fence) {
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) buf.push(lines[i++]);
      i++;
      out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`);
      continue;
    }
    const heading = /^(#{1,6})\s+(.*?)\s*#*$/.exec(line);
    if (heading) {
      out.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      out.push('<hr>');
      i++;
      continue;
    }
    if (/^\s*>/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\s*>/.test(lines[i]))
        buf.push(lines[i++].replace(/^\s*>\s?/, ''));
      out.push(
        depth < QUOTE_DEPTH
          ? `<blockquote>${renderMarkdown(buf.join('\n'), depth + 1)}</blockquote>`
          : `<p>${inline(buf.join(' '))}</p>`,
      );
      continue;
    }
    if (line.includes('|') && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] || '')) {
      const cells = (l) =>
        l
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => inline(c.trim()));
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim())
        rows.push(cells(lines[i++]));
      out.push(
        `<table><thead><tr>${head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows
          .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
          .join('')}</tbody></table>`,
      );
      continue;
    }
    if (isItem(line)) {
      const items = [];
      while (i < lines.length) {
        const m = isItem(lines[i]);
        // A bulleted list followed by a numbered one is two lists.
        if (
          m &&
          items.length &&
          m[1].length <= items[0].indent &&
          /\d/.test(m[2]) !== items[0].ordered
        )
          break;
        if (m) {
          items.push({
            indent: m[1].length,
            ordered: /\d/.test(m[2]),
            text: lines[i].slice(m[0].length),
          });
          i++;
        } else if (lines[i].trim() && /^\s+\S/.test(lines[i]) && items.length) {
          items[items.length - 1].text += ' ' + lines[i].trim();
          i++;
        } else if (!lines[i].trim() && isItem(lines[i + 1] || '')) {
          i++;
        } else break;
      }
      out.push(renderList(items));
      continue;
    }
    const buf = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,6}\s|\s*(```|~~~)|\s*>)/.test(lines[i]) &&
      !isItem(lines[i])
    )
      buf.push(lines[i++].trim());
    if (!buf.length) buf.push(lines[i++].trim());
    out.push(`<p>${inline(buf.join(' '))}</p>`);
  }
  return out.join('\n');
}

function renderList(items) {
  let html = '';
  const open = [];
  for (const item of items) {
    while (open.length && item.indent < open[open.length - 1].indent)
      html += `</li></${open.pop().tag}>`;
    if (!open.length || item.indent > open[open.length - 1].indent) {
      const tag = item.ordered ? 'ol' : 'ul';
      open.push({ indent: item.indent, tag });
      html += `<${tag}>`;
    } else html += '</li>';
    const box = /^\[( |x|X)\]\s+(.*)$/.exec(item.text);
    html += box
      ? `<li class="task"><input type="checkbox" disabled${box[1] === ' ' ? '' : ' checked'}> ${inline(box[2])}`
      : `<li>${inline(item.text)}`;
  }
  while (open.length) html += `</li></${open.pop().tag}>`;
  return html;
}

// ----------------------------------------------------------------- scan

const asList = (v) =>
  (Array.isArray(v) ? v : v ? [String(v)] : []).map((s) => s.trim()).filter(Boolean);
const firstHeading = (body) => (/^#{1,6}\s+(.+?)\s*#*$/m.exec(body) || [])[1] || '';
const pretty = (slug) => {
  const words = slug.replace(/[-_.]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

function titleOf(body, slug) {
  const heading = firstHeading(body);
  if (!heading) return pretty(slug);
  const quoted = /["“]([^"”]+)["”]/.exec(heading);
  if (quoted) return quoted[1];
  // 0.1 headings: "Demo videos: work", "Work — the relaunch", "x — contract".
  const bare = heading
    .replace(/^work(?::\s*|\s+[—–-]\s+)/i, '')
    .replace(/(?::\s*|\s+[—–-]\s+)(work|contract|decisions)\s*$/i, '')
    .trim();
  return !bare || bare === slug || /^work$/i.test(bare) ? pretty(slug) : bare;
}

function summaryOf(body) {
  for (const block of body.split(/\r?\n\s*\r?\n/)) {
    const text = block.trim();
    if (!text || /^(#|[-*+]\s|\d+[.)]\s|```|~~~|\||>)/.test(text)) continue;
    const flat = text
      .replace(/\s+/g, ' ')
      .replace(/[*_`]/g, '')
      .replace(/^(State|Status):\s*/i, '');
    return flat.length > 180 ? flat.slice(0, 177).trimEnd() + '…' : flat;
  }
  return '';
}

// Renders a document, cut at the limit so one huge file cannot stall the page.
function rendered(text) {
  const cut = text.length > DOC_LIMIT;
  return (
    renderMarkdown(cut ? text.slice(0, DOC_LIMIT) : text) +
    (cut ? '<p><em>Cut here — open the file for the rest.</em></p>' : '')
  );
}

const DOC_ORDER = ['work.md', 'contract.md', 'decisions.md'];
const docRank = (name) => (DOC_ORDER.includes(name) ? DOC_ORDER.indexOf(name) : DOC_ORDER.length);

function readCard(root, planning, column, rel) {
  const dir = join(root, planning, rel);
  const slug = basename(rel);
  const files = markdownFiles(dir).sort((a, b) => docRank(a) - docRank(b) || a.localeCompare(b));
  const main = files.includes('work.md')
    ? 'work.md'
    : files.includes('contract.md')
      ? 'contract.md'
      : files[0];
  const { data, body } = parseFrontmatter(main ? read(join(dir, main)) : '');
  const waiting = asList(data.waiting).join(', ');
  const keep = column === 'done' ? files.filter((f) => !f.includes('/')) : files;
  let newest = 0;
  for (const f of files) {
    try {
      newest = Math.max(newest, statSync(join(dir, f)).mtimeMs);
    } catch {
      /* unreadable file: skip */
    }
  }
  return {
    slug,
    path: posix(join(planning, rel)),
    column: column === 'active' && waiting ? 'waiting' : column,
    title: (typeof data.title === 'string' && data.title) || titleOf(body, slug),
    summary: (typeof data.summary === 'string' && data.summary) || summaryOf(body),
    owners: asList(data.owners ?? data.owner),
    labels: asList(data.labels),
    waiting,
    started: String(data.started || ''),
    finished: String(data.finished || ''),
    estimate: String(data.estimate || ''),
    pieces: parsePieces(body),
    docs: keep.map((name) => ({
      name,
      html: rendered(parseFrontmatter(read(join(dir, name))).body),
    })),
    activity: newest ? new Date(newest).toISOString() : '',
    prs: [],
  };
}

function readCards(root, planning) {
  const cards = [];
  const base = join(root, planning);
  for (const column of ['backlog', 'active'])
    for (const name of names(join(base, column)).sort())
      if (realDir(join(base, column, name)))
        cards.push(readCard(root, planning, column, join(column, name)));
  for (const year of names(join(base, 'archive')).sort().reverse())
    for (const name of names(join(base, 'archive', year)).sort())
      if (realDir(join(base, 'archive', year, name)))
        cards.push(readCard(root, planning, 'done', join('archive', year, name)));
  return cards;
}

const OLD_HEADING = /^(\d{4}-\d{2}-\d{2})\s*·\s*([^·]+?)\s*·\s*(.+)$/;

function readEntries(root, planning) {
  const out = [];
  const dir = join(root, planning, 'worklog');
  for (const rel of markdownFiles(dir, 2)) {
    const { data, body } = parseFrontmatter(read(join(dir, rel)));
    const name = basename(rel, '.md');
    const dated = /^(\d{4}-\d{2}-\d{2})-(.*)$/.exec(name);
    let title = firstHeading(body) || pretty(dated ? dated[2] : name);
    let date = dated ? dated[1] : '';
    let type = String(data.type || '');
    const old = OLD_HEADING.exec(title);
    if (old) {
      date = date || old[1];
      type = type || old[2];
      title = old[3];
    }
    out.push({
      file: posix(join(planning, 'worklog', rel)),
      date,
      type,
      title,
      by: String(data.by || (/^By:\s*(.+)$/m.exec(body) || [])[1] || ''),
      initiative: String(data.initiative || ''),
      html: rendered(body.replace(/^\s*#{1,6}\s+.*\r?\n?/, '')),
    });
  }
  // The single-file worklog of 0.1, read as it stands.
  const legacyFile = join(root, planning, 'worklog.md');
  const legacy = realFile(legacyFile) ? read(legacyFile) : '';
  for (const section of legacy.split(/^## /m).slice(1)) {
    const [head, ...rest] = section.split(/\r?\n/);
    const old = OLD_HEADING.exec(head.trim());
    if (!old) continue;
    const body = rest.join('\n');
    out.push({
      file: posix(join(planning, 'worklog.md')),
      date: old[1],
      type: old[2],
      title: old[3],
      by: (/^By:\s*(.+)$/m.exec(body) || [])[1] || '',
      initiative: '',
      html: rendered(body),
    });
  }
  out.sort((a, b) => b.date.localeCompare(a.date) || b.file.localeCompare(a.file));
  return out.slice(0, 300);
}

function readLessons(root, planning) {
  const dir = join(root, planning, 'lessons');
  return names(dir)
    .filter((n) => n.endsWith('.md') && realFile(join(dir, n)))
    .sort()
    .map((n) => ({
      name: basename(n, '.md'),
      html: rendered(parseFrontmatter(read(join(dir, n))).body),
    }));
}

// The web address of the remote, worked out from its URL — never fetched.
export function webUrl(remote) {
  const r = remote.trim().replace(/\.git$/, '');
  const m =
    /^[\w.-]+@([\w.-]+):(.+)$/.exec(r) ||
    /^ssh:\/\/(?:[\w.-]+@)?([\w.-]+)(?::\d+)?\/(.+)$/.exec(r) ||
    /^https?:\/\/(?:[^@/]+@)?([\w.-]+)\/(.+)$/.exec(r);
  return m ? `https://${m[1]}/${m[2]}` : '';
}

const prNumbers = (subject) =>
  [/\(#(\d+)\)\s*$/.exec(subject), /^Merge pull request #(\d+)/.exec(subject)]
    .filter(Boolean)
    .map((m) => Number(m[1]));

function addGit(root, planning, model) {
  if (!git(root, ['rev-parse', '--git-dir']).trim()) return;
  model.branch = git(root, ['rev-parse', '--abbrev-ref', 'HEAD']).trim();
  model.head = git(root, ['rev-parse', '--short', 'HEAD']).trim();
  model.repoUrl = webUrl(git(root, ['remote', 'get-url', 'origin']));
  // Named after the repository, not after the worktree it is checked out in.
  const common = git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']).trim();
  model.project =
    basename(model.repoUrl) || (common ? basename(dirname(common)) : '') || model.project;
  for (const card of model.cards) {
    const log = git(root, [
      'log',
      '-n',
      '200',
      '--format=%cI%x09%s',
      '--',
      `${planning}/backlog/${card.slug}`,
      `${planning}/active/${card.slug}`,
      `:(glob)${planning}/archive/*/${card.slug}/**`,
    ]);
    const rows = log.split('\n').filter(Boolean);
    if (!rows.length) continue;
    const committed = rows[0].split('\t')[0];
    if (!card.activity || committed > card.activity) card.activity = committed;
    card.prs = [...new Set(rows.flatMap((r) => prNumbers(r.slice(r.indexOf('\t') + 1))))].sort(
      (a, b) => a - b,
    );
  }
  // Each entry's link to its change: the commit that added the file.
  const added = git(root, [
    'log',
    '--diff-filter=A',
    '--name-only',
    '--format=%x01%h%x09%s',
    '--',
    `${planning}/worklog`,
  ]);
  const byFile = new Map();
  for (const record of added.split('\u0001').slice(1)) {
    const [head, ...files] = record.split('\n').filter(Boolean);
    const [hash, subject = ''] = head.split('\t');
    for (const f of files)
      if (!byFile.has(f)) byFile.set(f, { hash, pr: prNumbers(subject)[0] || 0 });
  }
  for (const entry of model.entries)
    if (entry.file.includes('/worklog/')) Object.assign(entry, byFile.get(entry.file) || {});
}

export function scan(root, planning = findPlanningDir(root)) {
  const model = {
    project: basename(root),
    planning,
    branch: '',
    head: '',
    repoUrl: '',
    generated: new Date().toISOString(),
    cards: readCards(root, planning),
    entries: readEntries(root, planning),
    lessons: readLessons(root, planning),
  };
  addGit(root, planning, model);
  model.numbers = numbers(model);
  return model;
}

// -------------------------------------------------------------- numbers

const OFFSET = /(Z|[+-]\d{2}:?\d{2})\s*$/;

// Minutes since the epoch. A stamp carries its offset ("+0100"); one
// without takes `fallback` — the offset its neighbours on the same card
// were written with — or is read as UTC.
const minutes = (stamp, fallback = '') => {
  const m =
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::\d{2})?(?:\s*(Z|[+-]\d{2}:?\d{2}))?/.exec(
      stamp || '',
    );
  if (!m) return NaN;
  const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000;
  const zone = m[6] || fallback;
  if (!zone || zone === 'Z') return utc;
  const digits = zone.replace(/\D/g, '');
  const offset = Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2, 4));
  return zone[0] === '-' ? utc + offset : utc - offset;
};
const sorted = (xs) => [...xs].sort((a, b) => a - b);
const median = (xs) => {
  const s = sorted(xs);
  return s.length
    ? s.length % 2
      ? s[(s.length - 1) / 2]
      : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
    : 0;
};

// "3–5h", "45m–2h", "about 3h, up to 5", "1h 30m", "90 min" → [likely,
// upper] in minutes. Anything in brackets ("was 1–2h") is left out, and
// a bare number counts only as the other end of a range.
export function parseEstimate(text) {
  const N = '(\\d+(?:\\.\\d+)?)';
  const U = '(min(?:ute)?s?|m|h(?:(?:ou)?rs?)?|d(?:ays?)?)';
  const END = '(?![\\w.])';
  const unit = (u) => (/^m/i.test(u) ? 1 : /^h/i.test(u) ? 60 : 480);
  const pair = (a, b) => [Math.min(a, b), Math.max(a, b)];
  const t = String(text || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(
      new RegExp(`${N}\\s*h(?:(?:ou)?rs?)?\\s*${N}\\s*m(?:in(?:ute)?s?)?${END}`, 'gi'),
      (_, h, m) => `${Number(h) * 60 + Number(m)}m`,
    );
  const range = new RegExp(`${N}\\s*${U}?\\s*(?:[-–—]|to)\\s*${N}\\s*${U}${END}`, 'i').exec(t);
  if (range) return pair(range[1] * unit(range[2] || range[4]), range[3] * unit(range[4]));
  const upTo = new RegExp(`${N}\\s*${U}${END}\\D*?up to\\s*${N}\\s*${U}?${END}`, 'i').exec(t);
  if (upTo) return pair(upTo[1] * unit(upTo[2]), upTo[3] * unit(upTo[4] || upTo[2]));
  const one = new RegExp(`${N}\\s*${U}${END}`, 'i').exec(t);
  return one ? [one[1] * unit(one[2]), one[1] * unit(one[2])] : null;
}

// The minutes of work an initiative's ticks account for. Ticks made
// within a few minutes of each other are one batch; a batch took the
// time since the tick before it (the first from `started`). When that
// time is long enough to have held a break, how long the batch took is
// not known, so neither its minutes nor its pieces are counted. Read
// the result per initiative — minutes over pieces — never per piece.
export function workedMinutes(card) {
  const stamps = [card.started, ...card.pieces.map((p) => p.at)].filter(Boolean);
  const fallback = (stamps.map((x) => OFFSET.exec(x)).find(Boolean) || [])[1] || '';
  const ticks = card.pieces
    .filter((p) => p.done && p.at)
    .map((p) => minutes(p.at, fallback))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  let previous = minutes(card.started, fallback);
  let worked = 0;
  let pieces = 0;
  for (let i = 0; i < ticks.length;) {
    let last = i;
    while (last + 1 < ticks.length && ticks[last + 1] - ticks[last] <= BATCH_MINUTES) last++;
    const gap = ticks[i] - previous;
    if (Number.isFinite(previous) && gap >= 0 && gap <= BREAK_MINUTES) {
      worked += ticks[last] - previous;
      pieces += last - i + 1;
    }
    previous = ticks[last];
    i = last + 1;
  }
  return { worked, pieces };
}

// What this project's own work says about time: minutes per piece,
// pooled over the most recent fifteen initiatives that carry stamps.
export function numbers(model, limit = 15) {
  const timed = model.cards
    .map((card) => ({ card, ...workedMinutes(card) }))
    .filter((x) => x.pieces || (x.card.started && x.card.finished))
    .map((x) => ({ ...x, zone: (OFFSET.exec(x.card.started) || [])[1] || '' }))
    .sort((a, b) =>
      (b.card.finished || b.card.activity || '').localeCompare(
        a.card.finished || a.card.activity || '',
      ),
    )
    .slice(0, limit);
  const withPieces = timed.filter((x) => x.pieces);
  const pieces = withPieces.reduce((n, x) => n + x.pieces, 0);
  const worked = withPieces.reduce((n, x) => n + x.worked, 0);
  const rates = withPieces.map((x) => x.worked / x.pieces);
  const elapsed = timed
    .map((x) => (minutes(x.card.finished, x.zone) - minutes(x.card.started, x.zone)) / 60)
    .filter((h) => Number.isFinite(h) && h > 0);
  const checked = [];
  for (const x of withPieces) {
    const range = parseEstimate(x.card.estimate);
    const done = x.card.pieces.filter((p) => p.done).length;
    if (!range || x.card.column !== 'done' || x.pieces * 2 < done) continue;
    checked.push({
      slug: x.card.slug,
      likely: range[0],
      upper: range[1],
      worked: Math.round((x.worked * done) / x.pieces),
    });
  }
  return {
    initiatives: withPieces.length,
    pieces,
    minutesPerPiece: pieces ? Math.round(worked / pieces) : 0,
    fastestInitiative: rates.length ? Math.round(Math.min(...rates)) : 0,
    slowestInitiative: rates.length ? Math.round(Math.max(...rates)) : 0,
    enough: withPieces.length >= 3 && pieces >= 10,
    elapsedMedianHours: Math.round(median(elapsed) * 10) / 10,
    elapsedLongestHours: Math.round(Math.max(0, ...elapsed) * 10) / 10,
    estimates: checked.length,
    insideRange: checked.filter((c) => c.worked <= c.upper).length,
    medianRatio: checked.length
      ? Math.round(median(checked.map((c) => c.worked / c.likely)) * 100) / 100
      : 0,
    checked,
  };
}

const span = (h) => (h >= 48 ? `${Math.round((h / 24) * 10) / 10} d` : `${h} h`);

export function numbersText(n) {
  if (!n.pieces && !n.elapsedMedianHours)
    return 'No timing on record here yet — use the defaults in references/estimate.md and say so.';
  const out = [];
  if (n.pieces) {
    out.push(
      `Minutes per piece here: ${n.minutesPerPiece} — ${n.pieces} pieces across ${n.initiatives} initiative${n.initiatives === 1 ? '' : 's'}` +
        (n.initiatives > 1
          ? ` (fastest initiative ${n.fastestInitiative}, slowest ${n.slowestInitiative})`
          : ''),
    );
    if (!n.enough)
      out.push(
        '  Too little on record to lean on (it takes 3 initiatives and 10 pieces): use the defaults in references/estimate.md, and say what this shows.',
      );
  }
  if (n.elapsedMedianHours)
    out.push(
      `Elapsed, started to finished: median ${span(n.elapsedMedianHours)} · longest ${span(n.elapsedLongestHours)}`,
    );
  if (n.estimates)
    out.push(
      `Track record: ${n.insideRange} of ${n.estimates} estimates held · worked ÷ estimated, median ${n.medianRatio}`,
    );
  return out.join('\n');
}

// ----------------------------------------------------------------- text

export function toText(model) {
  const out = [
    `${model.project} · ${model.planning}${model.branch ? ` · ${model.branch}@${model.head}` : ''}`,
  ];
  for (const [id, label] of COLUMNS) {
    const cards = model.cards.filter((c) => c.column === id);
    const shown = id === 'done' ? cards.slice(0, 8) : cards;
    const more = cards.length - shown.length;
    out.push(
      '',
      `${label.toUpperCase()} (${cards.length}${more ? `, latest ${shown.length} shown` : ''})`,
    );
    if (!cards.length) out.push('  —');
    for (const c of shown) {
      const done = c.pieces.filter((p) => p.done).length;
      const bits = [
        c.pieces.length ? `${done}/${c.pieces.length}` : '',
        c.labels.map((l) => `[${l}]`).join(' '),
        c.owners.map((o) => `@${o}`).join(' '),
        c.estimate ? `est ${c.estimate}` : '',
        c.prs.map((n) => `#${n}`).join(' '),
      ].filter(Boolean);
      out.push(`  ${c.title}  (${c.slug})${bits.length ? '  ' + bits.join(' · ') : ''}`);
      if (c.summary) out.push(`      ${c.summary}`);
      if (c.waiting) out.push(`      waiting on: ${c.waiting}`);
    }
  }
  out.push('', numbersText(model.numbers));
  return out.join('\n');
}

// ---------------------------------------------------------------- moves

// Local time with its offset, as `date "+%Y-%m-%d %H:%M %z"` writes it.
const stamp = (d = new Date()) => {
  const p = (n) => String(Math.trunc(Math.abs(n))).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const zone = `${off < 0 ? '-' : '+'}${p(off / 60)}${p(off % 60)}`;
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())} ${zone}`;
};

const CARD_PATH = /^(?:(backlog|active)|archive\/\d{4})\/([A-Za-z0-9][A-Za-z0-9._-]*)$/;

// Where a card is. `path` — the folder the page showed — settles it when
// two columns hold the same name; every folder on the way must be real.
function locate(root, planning, slug, path = '') {
  const base = join(root, planning);
  const shown = CARD_PATH.exec(
    path.startsWith(planning + '/') ? path.slice(planning.length + 1) : '',
  );
  if (shown && shown[2] === slug) {
    const rel = path.slice(planning.length + 1);
    const parents = rel.split('/').slice(0, -1);
    const real = parents.every((_, i) => realDir(join(base, ...parents.slice(0, i + 1))));
    return real && realDir(join(base, rel))
      ? { column: shown[1] || 'done', rel: join(...rel.split('/')) }
      : null;
  }
  if (path) return null; // a path that is not a card's folder names nothing
  for (const column of ['backlog', 'active'])
    if (realDir(join(base, column)) && realDir(join(base, column, slug)))
      return { column, rel: join(column, slug) };
  for (const year of names(join(base, 'archive')))
    if (realDir(join(base, 'archive', year)) && realDir(join(base, 'archive', year, slug)))
      return { column: 'done', rel: join('archive', year, slug) };
  return null;
}

// Moves one card: a folder rename where the column is a folder, one
// frontmatter line where it is not. Touches the working tree only —
// committing stays with whoever owns git here. Everything is checked
// before anything moves, and nothing is reached through a symlink.
export function applyMove(root, planning, { slug, to, waiting = '', path = '' }, now = new Date()) {
  if (!SLUG.test(String(slug))) throw new Error('unknown card');
  if (!COLUMNS.some(([id]) => id === to)) throw new Error('unknown column');
  const from = locate(root, planning, slug, String(path || ''));
  if (!from) throw new Error('unknown card');
  const base = join(root, planning);
  const target =
    to === 'backlog'
      ? join('backlog', slug)
      : to === 'done'
        ? from.column === 'done'
          ? from.rel
          : join('archive', String(now.getFullYear()), slug)
        : join('active', slug);
  const source = join(base, from.rel, 'work.md');
  if (existsSync(source) && !realFile(source)) throw new Error('unknown card');
  if (target !== from.rel) {
    if (existsSync(join(base, target))) throw new Error(`${posix(target)} already exists`);
    const parents = target.split(sep).slice(0, -1);
    for (let i = 1; i <= parents.length; i++) {
      const parent = join(base, ...parents.slice(0, i));
      if (existsSync(parent) && !realDir(parent)) throw new Error('unknown column');
    }
    mkdirSync(dirname(join(base, target)), { recursive: true });
    renameSync(join(base, from.rel), join(base, target));
  }
  const file = join(base, target, 'work.md');
  const before = existsSync(file) ? read(file) : `# ${pretty(slug)}\n`;
  const { data } = parseFrontmatter(before);
  const changes = { waiting: to === 'waiting' ? String(waiting ?? '').trim() || 'not said' : null };
  if ((to === 'active' || to === 'waiting') && !data.started) changes.started = stamp(now);
  if (to === 'done' && !data.finished) changes.finished = stamp(now);
  if (to !== 'done' && data.finished) changes.finished = null;
  const after = setFrontmatter(before, changes);
  if (after !== before) writeFileSync(file, after);
  return posix(join(planning, target));
}

// ----------------------------------------------------------------- page

const embed = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

const STYLE = `
:root{color-scheme:light dark;--bg:#f6f5f2;--panel:#fff;--ink:#1c1b19;--soft:#6b6861;--line:#e3e0d9;--chip:#efede8;--accent:#2f6f4f;--warn:#9a5b00;--warnbg:#fbf1dc;--shadow:0 1px 2px rgba(0,0,0,.05),0 8px 24px rgba(0,0,0,.06)}
@media (prefers-color-scheme:dark){:root{--bg:#131412;--panel:#1c1d1a;--ink:#ecebe6;--soft:#9a988f;--line:#2c2d29;--chip:#272824;--accent:#7fc8a0;--warn:#e7b964;--warnbg:#33290f;--shadow:0 1px 2px rgba(0,0,0,.4),0 8px 24px rgba(0,0,0,.35)}}
*{box-sizing:border-box}html,body{height:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.45 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;display:flex;flex-direction:column}
button,input,select{font:inherit;color:inherit}
header{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px;padding:12px 18px;border-bottom:1px solid var(--line);background:var(--panel)}
.brand{font-weight:650;letter-spacing:-.01em}.where{color:var(--soft);font-size:12px}
nav{display:flex;gap:2px;background:var(--chip);padding:2px;border-radius:8px}
nav button{border:0;background:none;padding:5px 12px;border-radius:6px;cursor:pointer;color:var(--soft)}
nav button[aria-selected=true]{background:var(--panel);color:var(--ink);box-shadow:0 1px 2px rgba(0,0,0,.08)}
.filters{margin-left:auto;display:flex;gap:8px;flex-wrap:wrap}
.filters input,.filters select{background:var(--bg);border:1px solid var(--line);border-radius:7px;padding:5px 9px;min-width:0}
.filters input{width:190px}
main{flex:1;min-height:0;overflow:auto;padding:16px 18px 80px}
.board{display:grid;grid-template-columns:repeat(4,minmax(240px,1fr));gap:14px;align-items:start;min-width:min-content}
.col{background:color-mix(in srgb,var(--panel) 55%,transparent);border:1px solid var(--line);border-radius:12px;padding:10px;min-height:120px}
.col.over{outline:2px solid var(--accent);outline-offset:-2px}
.col h2{margin:2px 4px 10px;font-size:12px;font-weight:650;letter-spacing:.06em;text-transform:uppercase;color:var(--soft);display:flex;justify-content:space-between}
.card{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:11px 12px;margin-bottom:9px;cursor:grab;box-shadow:0 1px 1px rgba(0,0,0,.03)}
.card:hover{border-color:color-mix(in srgb,var(--ink) 28%,var(--line))}.card:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.card.staged{border-style:dashed;border-color:var(--accent)}
.card h3{margin:0 0 3px;font-size:14px;font-weight:620;line-height:1.3;letter-spacing:-.005em}
.card p{margin:0;color:var(--soft);font-size:12.5px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.row{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-top:8px}
.chip{background:var(--chip);border-radius:999px;padding:1px 8px;font-size:11.5px;color:var(--soft);text-decoration:none;white-space:nowrap}
a.chip:hover{color:var(--ink)}
.label{color:hsl(var(--h) 45% 32%);background:hsl(var(--h) 55% 92%)}
@media (prefers-color-scheme:dark){.label{color:hsl(var(--h) 55% 78%);background:hsl(var(--h) 30% 20%)}}
.who{width:20px;height:20px;border-radius:50%;background:var(--ink);color:var(--panel);font-size:9.5px;font-weight:650;display:inline-grid;place-items:center;margin-left:-4px;border:1.5px solid var(--panel)}
.who:first-child{margin-left:0}
.wait{margin-top:8px;padding:5px 8px;border-radius:7px;background:var(--warnbg);color:var(--warn);font-size:12px}
.bar{flex:1;height:4px;border-radius:2px;background:var(--chip);overflow:hidden;min-width:40px}.bar i{display:block;height:100%;background:var(--accent)}
.meta{font-size:11.5px;color:var(--soft);margin-left:auto;white-space:nowrap}
.more{width:100%;border:1px dashed var(--line);background:none;border-radius:9px;padding:7px;color:var(--soft);cursor:pointer}
.empty{color:var(--soft);font-size:12.5px;padding:6px 4px}
.list{max-width:860px;margin:0 auto;display:grid;gap:8px}
details,.lesson,.stats{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px 14px}
summary{cursor:pointer;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;list-style:none}summary::-webkit-details-marker{display:none}
summary b{font-weight:620}.date{color:var(--soft);font-variant-numeric:tabular-nums;font-size:12.5px}
.stats{white-space:pre-wrap;font:13px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace}
.doc{font-size:14px;line-height:1.6}.doc h1{font-size:19px}.doc h2{font-size:16px;margin-top:22px}.doc h3{font-size:14.5px}
.doc h1,.doc h2,.doc h3{letter-spacing:-.01em;line-height:1.3}.doc p,.doc ul,.doc ol{margin:8px 0}.doc ul,.doc ol{padding-left:22px}
.doc li.task{list-style:none;margin-left:-20px}.doc code{background:var(--chip);border-radius:4px;padding:1px 5px;font-size:.9em}
.doc pre{background:var(--chip);border-radius:8px;padding:10px 12px;overflow:auto}.doc pre code{background:none;padding:0}
.doc a{color:var(--accent)}.doc table{border-collapse:collapse;display:block;overflow:auto}.doc th,.doc td{border:1px solid var(--line);padding:4px 8px;text-align:left}
.doc blockquote{margin:8px 0;padding-left:12px;border-left:3px solid var(--line);color:var(--soft)}
.shade{position:fixed;inset:0;background:rgba(0,0,0,.28);opacity:0;pointer-events:none;transition:opacity .15s}
.shade.on{opacity:1;pointer-events:auto}
aside{position:fixed;top:0;right:0;bottom:0;width:min(760px,100%);background:var(--panel);border-left:1px solid var(--line);box-shadow:var(--shadow);transform:translateX(102%);transition:transform .18s ease;display:flex;flex-direction:column}
aside.on{transform:none}
.top{padding:16px 20px 0}.top h2{margin:0 34px 4px 0;font-size:20px;letter-spacing:-.015em;line-height:1.25}.top p{margin:0;color:var(--soft)}
.x{position:absolute;top:12px;right:14px;border:0;background:var(--chip);border-radius:50%;width:28px;height:28px;cursor:pointer}
.facts{display:grid;grid-template-columns:max-content 1fr;gap:3px 14px;margin:12px 0 0;font-size:12.5px}.facts dt{color:var(--soft)}.facts dd{margin:0}
.tabs{display:flex;gap:4px;padding:14px 20px 0;border-bottom:1px solid var(--line);overflow:auto}
.tabs button{border:0;background:none;padding:6px 10px;cursor:pointer;color:var(--soft);border-bottom:2px solid transparent;white-space:nowrap}
.tabs button[aria-selected=true]{color:var(--ink);border-color:var(--ink)}
.body{flex:1;overflow:auto;padding:14px 20px 40px}
.tray{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);background:var(--ink);color:var(--panel);border-radius:12px;padding:10px 12px;display:none;gap:10px;align-items:center;box-shadow:var(--shadow);max-width:calc(100% - 24px)}
.tray.on{display:flex}.tray button{border:0;border-radius:7px;padding:5px 11px;cursor:pointer;background:var(--panel);color:var(--ink)}
.tray button.quiet{background:none;color:inherit;opacity:.7}
.tray textarea{position:absolute;left:-9999px}
.tray textarea.show{position:static;width:min(420px,60vw);height:84px;border:0;border-radius:7px;padding:6px 8px;font:12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;background:var(--panel);color:var(--ink)}
.askbox{position:fixed;inset:0;background:rgba(0,0,0,.28);display:grid;place-items:center;padding:16px}
.ask{background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:var(--shadow);padding:16px;width:min(420px,100%);display:grid;gap:10px}
.ask label{font-weight:620}
.ask input{background:var(--bg);border:1px solid var(--line);border-radius:7px;padding:7px 9px;width:100%}
.ask button{border:0;border-radius:7px;padding:6px 12px;cursor:pointer;background:var(--ink);color:var(--panel)}
.ask button.quiet{background:none;color:var(--soft)}
.note{position:fixed;left:50%;top:14px;transform:translateX(-50%);background:var(--ink);color:var(--panel);padding:7px 12px;border-radius:9px;display:none}
.note.on{display:block}
@media (max-width:900px){.board{grid-template-columns:repeat(4,78vw)}.filters{margin-left:0}}
`;

// The page's own script. Written without template literals so it can
// live inside one here, and it builds every node with textContent — the
// only HTML it inserts is what renderMarkdown already escaped.
const SCRIPT = String.raw`
(function () {
  var DATA = JSON.parse(document.getElementById('data').textContent);
  var CFG = JSON.parse(document.getElementById('cfg').textContent);
  var COLS = CFG.columns;
  var state = { view: 'board', q: '', label: '', owner: '', moves: [], open: null, doc: 0, allDone: false };
  var $ = function (id) { return document.getElementById(id); };

  function el(tag, props, kids) {
    var n = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      if (k === 'class') n.className = props[k];
      else if (k === 'text') n.textContent = props[k];
      else if (k === 'html') n.innerHTML = props[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), props[k]);
      else if (props[k] !== false && props[k] != null) n.setAttribute(k, props[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function hue(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function initials(s) { return s.split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase(); }
  function ago(iso) {
    if (!iso) return '';
    var d = (Date.parse(DATA.generated) - Date.parse(iso)) / 60000;
    if (!isFinite(d)) return '';
    if (d < 60) return Math.max(1, Math.round(d)) + 'm ago';
    if (d < 1440) return Math.round(d / 60) + 'h ago';
    if (d < 43200) return Math.round(d / 1440) + 'd ago';
    return iso.slice(0, 10);
  }
  function prUrl(n) {
    if (!DATA.repoUrl) return '';
    if (/gitlab/.test(DATA.repoUrl)) return DATA.repoUrl + '/-/merge_requests/' + n;
    return DATA.repoUrl + '/pull/' + n;
  }
  function commitUrl(h) {
    if (!DATA.repoUrl) return '';
    return DATA.repoUrl + (/gitlab/.test(DATA.repoUrl) ? '/-/commit/' : '/commit/') + h;
  }
  function label(name) { return COLS.filter(function (c) { return c[0] === name; })[0][1]; }
  function staged(card) {
    var m = state.moves.filter(function (x) { return x.path === card.path; })[0];
    return m ? m.to : card.column;
  }
  function matches(card) {
    if (state.label && card.labels.indexOf(state.label) < 0) return false;
    if (state.owner && card.owners.indexOf(state.owner) < 0) return false;
    if (!state.q) return true;
    var hay = [card.title, card.summary, card.slug, card.waiting, card.labels.join(' '), card.owners.join(' ')].join(' ').toLowerCase();
    return state.q.toLowerCase().split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
  }
  function note(text) {
    var n = $('note'); n.textContent = text; n.className = 'note on';
    clearTimeout(note.t); note.t = setTimeout(function () { n.className = 'note'; }, 2600);
  }

  function chips(card) {
    var row = el('div', { class: 'row' });
    card.labels.forEach(function (l) { row.appendChild(el('span', { class: 'chip label', style: '--h:' + hue(l), text: l })); });
    card.prs.forEach(function (n) {
      var url = prUrl(n);
      row.appendChild(url ? el('a', { class: 'chip', href: url, target: '_blank', rel: 'noopener noreferrer', text: '#' + n, onclick: function (e) { e.stopPropagation(); } })
        : el('span', { class: 'chip', text: '#' + n }));
    });
    if (card.estimate) row.appendChild(el('span', { class: 'chip', text: 'est ' + card.estimate }));
    return row.childNodes.length ? row : null;
  }

  function cardNode(card) {
    var done = card.pieces.filter(function (p) { return p.done; }).length;
    var total = card.pieces.length;
    var isStaged = staged(card) !== card.column;
    var foot = el('div', { class: 'row' }, [
      card.owners.length ? el('span', {}, card.owners.map(function (o) { return el('span', { class: 'who', title: o, text: initials(o) }); })) : null,
      total ? el('span', { class: 'bar', title: done + ' of ' + total + ' pieces' }, [el('i', { style: 'width:' + Math.round((done / total) * 100) + '%' })]) : null,
      total ? el('span', { class: 'meta', text: done + '/' + total }) : null,
      el('span', { class: 'meta', text: card.column === 'done' && card.finished ? card.finished.slice(0, 10) : ago(card.activity) })
    ]);
    var node = el('article', {
      class: 'card' + (isStaged ? ' staged' : ''), tabindex: '0', draggable: 'true', 'data-slug': card.slug,
      onclick: function () { openCard(card.path); },
      onkeydown: function (e) { if (e.key === 'Enter') openCard(card.path); },
      ondragstart: function (e) { e.dataTransfer.setData('text/plain', card.path); e.dataTransfer.effectAllowed = 'move'; }
    }, [
      el('h3', { text: card.title }),
      card.summary ? el('p', { text: card.summary }) : null,
      card.waiting ? el('div', { class: 'wait', text: 'Waiting on: ' + card.waiting }) : null,
      chips(card),
      foot
    ]);
    return node;
  }

  function drawBoard() {
    var board = el('div', { class: 'board' });
    COLS.forEach(function (c) {
      var id = c[0];
      var cards = DATA.cards.filter(function (k) { return staged(k) === id && matches(k); });
      if (id !== 'done') cards.sort(function (a, b) { return (b.activity || '').localeCompare(a.activity || ''); });
      var shown = id === 'done' && !state.allDone ? cards.slice(0, 12) : cards;
      var col = el('section', {
        class: 'col',
        ondragover: function (e) { e.preventDefault(); col.classList.add('over'); },
        ondragleave: function () { col.classList.remove('over'); },
        ondrop: function (e) { e.preventDefault(); col.classList.remove('over'); move(e.dataTransfer.getData('text/plain'), id); }
      }, [el('h2', {}, [el('span', { text: c[1] }), el('span', { text: String(cards.length) })])]);
      shown.forEach(function (k) { col.appendChild(cardNode(k)); });
      if (!cards.length) col.appendChild(el('div', { class: 'empty', text: 'Nothing here.' }));
      if (shown.length < cards.length) col.appendChild(el('button', { class: 'more', text: 'Show all ' + cards.length, onclick: function () { state.allDone = true; draw(); } }));
      board.appendChild(col);
    });
    return board;
  }

  function drawActivity() {
    var box = el('div', { class: 'list' });
    var rows = DATA.entries.filter(function (e) {
      if (!state.q) return true;
      return (e.title + ' ' + e.type + ' ' + e.by + ' ' + e.initiative).toLowerCase().indexOf(state.q.toLowerCase()) >= 0;
    });
    if (!rows.length) box.appendChild(el('div', { class: 'empty', text: 'No entries.' }));
    rows.forEach(function (e) { box.appendChild(entryNode(e)); });
    return box;
  }
  function entryNode(e) {
    var link = e.pr ? prUrl(e.pr) : e.hash ? commitUrl(e.hash) : '';
    var ref = e.pr ? '#' + e.pr : e.hash || '';
    return el('details', {}, [
      el('summary', {}, [
        el('span', { class: 'date', text: e.date }),
        e.type ? el('span', { class: 'chip', text: e.type }) : null,
        el('b', { text: e.title }),
        e.initiative ? el('span', { class: 'chip', text: e.initiative }) : null,
        ref ? (link ? el('a', { class: 'chip', href: link, target: '_blank', rel: 'noopener noreferrer', text: ref }) : el('span', { class: 'chip', text: ref })) : null,
        e.by ? el('span', { class: 'date', text: e.by }) : null
      ]),
      el('div', { class: 'doc', html: e.html })
    ]);
  }
  function drawLessons() {
    var box = el('div', { class: 'list' });
    if (!DATA.lessons.length) box.appendChild(el('div', { class: 'empty', text: 'No lessons on record.' }));
    DATA.lessons.forEach(function (l) {
      box.appendChild(el('div', { class: 'lesson' }, [el('span', { class: 'chip', text: l.name }), el('div', { class: 'doc', html: l.html })]));
    });
    return box;
  }
  function drawNumbers() {
    return el('div', { class: 'list' }, [el('div', { class: 'stats', text: CFG.numbersText })]);
  }

  function draw() {
    var main = $('main');
    main.textContent = '';
    main.appendChild(state.view === 'board' ? drawBoard() : state.view === 'activity' ? drawActivity() : state.view === 'lessons' ? drawLessons() : drawNumbers());
    Array.prototype.forEach.call(document.querySelectorAll('nav button'), function (b) { b.setAttribute('aria-selected', String(b.dataset.view === state.view)); });
    var tray = $('tray');
    tray.className = 'tray' + (state.moves.length ? ' on' : '');
    $('count').textContent = state.moves.length + (state.moves.length === 1 ? ' move staged' : ' moves staged');
  }

  function openCard(path) {
    var card = DATA.cards.filter(function (c) { return c.path === path; })[0];
    if (!card) return;
    state.open = path; state.doc = 0;
    drawCard(card);
    $('aside').className = 'on'; $('shade').className = 'shade on';
  }
  function closeCard() { state.open = null; $('aside').className = ''; $('shade').className = 'shade'; }
  function drawCard(card) {
    var done = card.pieces.filter(function (p) { return p.done; }).length;
    var facts = [
      ['Column', label(staged(card)) + (staged(card) !== card.column ? ' (staged)' : '')],
      ['Owners', card.owners.join(', ')],
      ['Waiting on', card.waiting],
      ['Plan', card.pieces.length ? done + ' of ' + card.pieces.length + ' pieces' : ''],
      ['Estimate', card.estimate], ['Started', card.started], ['Finished', card.finished],
      ['Last change', card.activity ? card.activity.slice(0, 16).replace('T', ' ') : ''],
      ['Folder', card.path]
    ].filter(function (f) { return f[1]; });
    var dl = el('dl', { class: 'facts' });
    facts.forEach(function (f) { dl.appendChild(el('dt', { text: f[0] })); dl.appendChild(el('dd', { text: f[1] })); });
    var top = $('top'); top.textContent = '';
    top.appendChild(el('h2', { text: card.title }));
    if (card.summary) top.appendChild(el('p', { text: card.summary }));
    var c = chips(card); if (c) top.appendChild(c);
    top.appendChild(dl);
    var own = DATA.entries.filter(function (e) { return e.initiative === card.slug; });
    var tabs = $('tabs'); tabs.textContent = '';
    var names = card.docs.map(function (d) { return d.name.replace(/\.md$/, ''); });
    if (own.length) names.push('entries (' + own.length + ')');
    names.forEach(function (name, i) {
      tabs.appendChild(el('button', { text: name, 'aria-selected': String(i === state.doc), onclick: function () { state.doc = i; drawCard(card); } }));
    });
    var body = $('body'); body.textContent = '';
    if (state.doc < card.docs.length) body.appendChild(el('div', { class: 'doc', html: card.docs[state.doc].html }));
    else if (own.length) { var list = el('div', { class: 'list' }); own.forEach(function (e) { list.appendChild(entryNode(e)); }); body.appendChild(list); }
    else body.appendChild(el('div', { class: 'empty', text: 'No documents in this folder yet.' }));
  }

  // Asks in the page itself: a published page may not be allowed a browser prompt.
  function ask(question, initial, done) {
    var input = el('input', { type: 'text', value: initial || '', 'aria-label': question });
    var box;
    var close = function (value) { document.body.removeChild(box); done(value); };
    box = el('div', { class: 'askbox' }, [
      el('form', { class: 'ask', onsubmit: function (e) { e.preventDefault(); close(input.value); } }, [
        el('label', { text: question }), input,
        el('div', { class: 'row' }, [
          el('button', { type: 'submit', text: 'Move' }),
          el('button', { type: 'button', class: 'quiet', text: 'Cancel', onclick: function () { close(null); } })
        ])
      ])
    ]);
    document.body.appendChild(box);
    input.focus();
  }
  function move(path, to) {
    var card = DATA.cards.filter(function (c) { return c.path === path; })[0];
    if (!card || staged(card) === to) return;
    if (to === 'waiting') return ask('Waiting on what?', '', function (reason) { if (reason !== null) place(card, to, reason); });
    place(card, to, '');
  }
  function place(card, to, waiting) {
    if (CFG.serve) return send({ slug: card.slug, path: card.path, to: to, waiting: waiting });
    state.moves = state.moves.filter(function (m) { return m.path !== card.path; });
    if (to !== card.column) state.moves.push({ path: card.path, slug: card.slug, from: card.column, to: to, waiting: waiting });
    draw();
  }
  function send(body) {
    fetch('api/move', { method: 'POST', headers: { 'content-type': 'application/json', 'x-stem-token': CFG.token }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'failed'); return j; }); })
      .then(function (j) { DATA = j.model; CFG.numbersText = j.numbersText; draw(); note('Moved. Files changed in the working tree; nothing was committed.'); })
      .catch(function (e) { note('Not moved: ' + e.message); });
  }
  // Only folder names and column names go into the prompt — never a
  // title or any other text taken from the planning docs.
  function promptText() {
    var lines = state.moves.filter(function (m) { return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(m.slug); }).map(function (m) {
      return '- move ' + m.slug + ' from ' + label(m.from) + ' to ' + label(m.to) + (m.to === 'waiting' ? ', waiting on: ' + String(m.waiting || 'not said').replace(/\s+/g, ' ') : '');
    });
    return 'Apply these board moves with the stem skill:\n' + lines.join('\n');
  }
  function copy() {
    var text = promptText();
    var box = $('copybox'); box.value = text;
    var ok = function () { note('Copied. Paste it into any session and the agent applies the moves.'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, fallback); else fallback();
    function fallback() {
      box.select();
      var done = false;
      try { done = document.execCommand('copy'); } catch (e) { done = false; }
      if (done) return ok();
      box.className = 'show'; box.select();
      note('Select the text in the box and copy it.');
    }
  }

  function fill(id, values, all) {
    var s = $(id); s.textContent = '';
    s.appendChild(el('option', { value: '', text: all }));
    values.forEach(function (v) { s.appendChild(el('option', { value: v, text: v })); });
    s.hidden = !values.length;
  }
  function uniq(key) {
    var seen = {};
    DATA.cards.forEach(function (c) { c[key].forEach(function (v) { seen[v] = 1; }); });
    return Object.keys(seen).sort();
  }

  $('project').textContent = DATA.project;
  $('where').textContent = DATA.planning + (DATA.branch ? ' · ' + DATA.branch + '@' + DATA.head : '') + ' · ' + DATA.generated.slice(0, 16).replace('T', ' ') + ' UTC' + (CFG.serve ? ' · live' : '');
  fill('label', uniq('labels'), 'All labels'); fill('owner', uniq('owners'), 'Everyone');
  $('q').addEventListener('input', function (e) { state.q = e.target.value; draw(); });
  $('label').addEventListener('change', function (e) { state.label = e.target.value; draw(); });
  $('owner').addEventListener('change', function (e) { state.owner = e.target.value; draw(); });
  Array.prototype.forEach.call(document.querySelectorAll('nav button'), function (b) { b.addEventListener('click', function () { state.view = b.dataset.view; draw(); }); });
  $('shade').addEventListener('click', closeCard); $('close').addEventListener('click', closeCard);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeCard(); });
  $('copy').addEventListener('click', copy);
  $('clear').addEventListener('click', function () { state.moves = []; draw(); });
  draw();
})();
`;

const GENERATOR = 'stem.cooking board';
// The one script the page runs, by its hash: under `serve` nothing else
// may execute, whatever a planning document manages to contain.
const SCRIPT_HASH = createHash('sha256').update(SCRIPT).digest('base64');
const POLICY = [
  "default-src 'none'",
  `script-src 'sha256-${SCRIPT_HASH}'`,
  "style-src 'unsafe-inline'",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

export function page(model, { serve = false, token = '' } = {}) {
  const cfg = { serve, token, columns: COLUMNS, numbersText: numbersText(model.numbers) };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="generator" content="${GENERATOR}">
<title>${esc(model.project)} — board</title>
<style>${STYLE}</style>
</head>
<body>
<header>
  <div><div class="brand" id="project"></div><div class="where" id="where"></div></div>
  <nav>
    <button data-view="board">Board</button>
    <button data-view="activity">Activity</button>
    <button data-view="lessons">Lessons</button>
    <button data-view="numbers">Timing</button>
  </nav>
  <div class="filters">
    <input id="q" type="search" placeholder="Filter" aria-label="Filter">
    <select id="label" aria-label="Label"></select>
    <select id="owner" aria-label="Owner"></select>
  </div>
</header>
<main id="main"></main>
<div class="shade" id="shade"></div>
<aside id="aside" aria-label="Initiative">
  <button class="x" id="close" aria-label="Close">×</button>
  <div class="top" id="top"></div>
  <div class="tabs" id="tabs"></div>
  <div class="body" id="body"></div>
</aside>
<div class="tray" id="tray">
  <span id="count"></span>
  <button id="copy">Copy as prompt</button>
  <button class="quiet" id="clear">Clear</button>
  <textarea id="copybox" readonly aria-hidden="true" tabindex="-1"></textarea>
</div>
<div class="note" id="note" role="status"></div>
<script id="data" type="application/json">${embed(model)}</script>
<script id="cfg" type="application/json">${embed(cfg)}</script>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

// ---------------------------------------------------------------- serve

// Loopback only, and only under an address nobody can guess: the token
// is part of the path, so another user or page on this machine that
// finds the port still gets nothing. A request is served when its Host
// header is this server's own address, which closes DNS rebinding; a
// move also needs the token as a header, a JSON body, and — when the
// browser sends one — an Origin that is this server. The page is sent
// with a policy that runs this script and no other, and forbids framing.
export function serve(root, planning, { port = 0, idleMinutes = 60, log = console.log } = {}) {
  const token = randomBytes(18).toString('hex');
  let timer = null;
  const stop = () => {
    server.close();
    server.closeAllConnections?.();
  };
  const server = createServer((req, res) => {
    clearTimeout(timer);
    timer = setTimeout(stop, idleMinutes * 60000);
    timer.unref();
    const { port: bound } = server.address();
    const hosts = [`127.0.0.1:${bound}`, `localhost:${bound}`];
    const reply = (status, type, body) => {
      res.writeHead(status, {
        'content-type': type,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'DENY',
        'referrer-policy': 'no-referrer',
        'cross-origin-resource-policy': 'same-origin',
        'content-security-policy': POLICY,
      });
      res.end(body);
    };
    const fail = (status, error) => reply(status, 'application/json', JSON.stringify({ error }));
    if (!hosts.includes(req.headers.host || '')) return fail(403, 'wrong host');
    const path = (req.url || '/').split('?')[0];
    if (req.method === 'GET' && path === '/favicon.ico') return reply(204, 'image/x-icon', '');
    if (req.method === 'GET' && path === `/${token}/`) {
      try {
        return reply(
          200,
          'text/html; charset=utf-8',
          page(scan(root, planning), { serve: true, token }),
        );
      } catch (error) {
        return fail(500, String(error.message || error));
      }
    }
    if (req.method !== 'POST' || path !== `/${token}/api/move`) return fail(404, 'not found');
    const origin = req.headers.origin;
    if (origin && !hosts.some((h) => origin === `http://${h}`)) return fail(403, 'wrong origin');
    if (req.headers['x-stem-token'] !== token) return fail(403, 'wrong token');
    if (!/^application\/json\b/.test(req.headers['content-type'] || ''))
      return fail(415, 'json only');
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 4096) req.destroy();
    });
    req.on('end', () => {
      try {
        const moved = applyMove(root, planning, JSON.parse(raw));
        log(`moved → ${moved}`);
        const model = scan(root, planning);
        reply(200, 'application/json', embed({ model, numbersText: numbersText(model.numbers) }));
      } catch (error) {
        fail(400, String(error.message || error));
      }
    });
  });
  return new Promise((done, failed) => {
    server.once('error', failed);
    server.listen(port, '127.0.0.1', () => {
      const url = `http://127.0.0.1:${server.address().port}/${token}/`;
      timer = setTimeout(stop, idleMinutes * 60000);
      timer.unref();
      done({ server, url, token });
    });
  });
}

// ------------------------------------------------------------------ cli

function show(target) {
  const [cmd, args] =
    process.platform === 'darwin'
      ? ['open', [target]]
      : process.platform === 'win32'
        ? ['cmd', ['/c', 'start', '', target]]
        : ['xdg-open', [target]];
  try {
    spawn(cmd, args, { stdio: 'ignore', detached: true })
      .on('error', () => {})
      .unref();
  } catch {
    /* no browser to open: the path or address was printed */
  }
}

const HELP = `stem.cooking board — a view of the planning folder

  node board.mjs [page]     write the board as one page and print its path
  node board.mjs text       print the board as text
  node board.mjs numbers    print what finished work here says about time
  node board.mjs serve      serve the board on 127.0.0.1; dragging a card
                            changes the planning files (never commits)

  --root <dir>    the repository (default: the one this is run in)
  --dir <path>    the planning folder (default: the managed block's, or docs/planning)
  --out <file>    page: where to write it — an .html file that is new or an
                  earlier board (default: a private folder under the system
                  temp folder)
  --port <n>      serve: the port (default: any free one)
  --idle <min>    serve: stop after this long without a request (default 60)
  --open          open the page or address in the browser
  --json          text, numbers: print JSON instead
`;

async function main(argv) {
  const opts = {};
  const words = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (['--root', '--dir', '--out', '--port', '--idle'].includes(a)) opts[a.slice(2)] = argv[++i];
    else if (a.startsWith('--')) opts[a.slice(2)] = true;
    else words.push(a);
  }
  const command = words[0] || 'page';
  if (opts.help || command === 'help') return console.log(HELP);
  const root = opts.root ? resolve(opts.root) : findRoot();
  const planning = (opts.dir || findPlanningDir(root)).replace(/\/+$/, '');
  if (!inside(root, planning) || !isDir(join(root, planning))) {
    console.error(`No planning folder at ${join(root, planning)}.`);
    process.exitCode = 1;
    return;
  }
  if (command === 'serve') {
    const { url } = await serve(root, planning, {
      port: Number(opts.port) || 0,
      idleMinutes: Number(opts.idle) || 60,
    });
    console.log(url);
    console.log(
      'Loopback only. Dragging a card changes files under ' + planning + '; nothing is committed.',
    );
    if (opts.open) show(url);
    return;
  }
  const model = scan(root, planning);
  if (command === 'text')
    return console.log(opts.json ? JSON.stringify(model, null, 2) : toText(model));
  if (command === 'numbers')
    return console.log(
      opts.json ? JSON.stringify(model.numbers, null, 2) : numbersText(model.numbers),
    );
  if (command !== 'page') {
    console.error(HELP);
    process.exitCode = 1;
    return;
  }
  // The default is a folder only this user can read: the page holds the
  // planning docs, and the system temp folder can be shared.
  let own = 'user';
  try {
    own = userInfo().username.replace(/[^\w.-]/g, '_') || own;
  } catch {
    /* no user database: the fallback name will do */
  }
  const out = opts.out
    ? resolve(opts.out)
    : join(
        tmpdir(),
        `stem.cooking-${own}`,
        `board-${createHash('sha1').update(root).digest('hex').slice(0, 8)}.html`,
      );
  // Never write over anything but an earlier board, and never through a
  // link: lstat sees a dangling symlink that existsSync would miss.
  if (!out.endsWith('.html')) throw new Error('--out must name an .html file');
  let there = null;
  try {
    there = lstatSync(out);
  } catch {
    /* nothing there: a new file */
  }
  if (there && !(there.isFile() && read(out).slice(0, 600).includes(GENERATOR)))
    throw new Error(`${out} exists and is not a board page; not overwriting it`);
  const folder = dirname(out);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  if (!opts.out) {
    // The default folder must be this user's alone, whoever made it.
    const mine = lstatSync(folder);
    const uid = process.getuid ? process.getuid() : mine.uid;
    if (!mine.isDirectory() || mine.uid !== uid || (mine.mode & 0o077) !== 0)
      throw new Error(`${folder} is not private to this user; pass --out instead`);
  }
  writeFileSync(out, page(model), { mode: 0o600 });
  if (!opts.out) chmodSync(out, 0o600);
  console.log(out);
  if (opts.open) show(out);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(String(error.message || error));
    process.exitCode = 1;
  });
}
