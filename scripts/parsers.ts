import type { Lifecycle } from '../src/lib/types.ts';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Finds the first "January 22, 2027" / "Jan 6, 2027" in a cell. */
export const parseDate = (text: string): string | undefined => {
  const iso = text.match(/\b\d{4}-\d{2}-\d{2}\b/);
  if (iso) return iso[0];
  const match = text.match(/\b([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}), (\d{4})\b/);
  if (!match) return undefined;
  const month = MONTHS.indexOf(match[1].toLowerCase());
  if (month < 0) return undefined;
  return `${match[3]}-${String(month + 1).padStart(2, '0')}-${match[2].padStart(2, '0')}`;
};

const cells = (line: string): string[] => line.split('|').slice(1, -1).map((cell) => cell.trim());
const codeIds = (cell: string): string[] => [...cell.matchAll(/`([^`\s]+)`/g)].map((m) => m[1]);
const isRule = (row: string[]): boolean => row.every((cell) => /^:?-+:?$/.test(cell));

const statusFor = (shutdownDate: string | undefined, today: string): Lifecycle['status'] =>
  shutdownDate && shutdownDate <= today ? 'retired' : 'retiring';

export const parseOpenAI = (markdown: string, today: string): Map<string, Lifecycle> => {
  const result = new Map<string, Lifecycle>();
  let columns: { ids: number; shutdown: number; replacement: number; notice: number } | undefined;

  for (const line of markdown.split('\n')) {
    if (!line.startsWith('|')) {
      columns = undefined;
      continue;
    }
    const row = cells(line);
    if (isRule(row)) continue;
    if (/^shutdown date/i.test(row[0])) {
      const find = (pattern: RegExp) => row.findIndex((cell) => pattern.test(cell));
      columns = { ids: find(/affected model/i), shutdown: 0, replacement: find(/replacement/i), notice: find(/notice date/i) };
      continue;
    }
    if (!columns || columns.ids < 0 || columns.notice < 0) continue;

    const affected = row[columns.ids] ?? '';
    // Rows about endpoints or fine-tuning name a model without retiring it.
    if (/fine-tuning (on|training)/i.test(affected)) continue;
    const shutdownDate = parseDate(row[columns.shutdown]);
    if (!shutdownDate) continue;

    for (const id of codeIds(affected)) {
      if (id.startsWith('/')) continue;
      // The page lists newest rows first; keep the most recent decision.
      if (result.has(id)) continue;
      result.set(id, {
        status: statusFor(shutdownDate, today),
        shutdownDate,
        noticeDate: parseDate(row[columns.notice] ?? ''),
        replacement: codeIds(row[columns.replacement] ?? '')[0],
      });
    }
  }
  return result;
};

export const parseAnthropic = (markdown: string, today: string): Map<string, Lifecycle> => {
  const result = new Map<string, Lifecycle>();
  let table: 'status' | 'history' | undefined;
  let noticeDate: string | undefined;

  for (const line of markdown.split('\n')) {
    const heading = line.match(/^### (\d{4}-\d{2}-\d{2})/);
    if (heading) noticeDate = heading[1];
    if (!line.startsWith('|')) {
      table = undefined;
      continue;
    }
    const row = cells(line);
    if (isRule(row)) continue;
    if (/^api model name/i.test(row[0])) { table = 'status'; continue; }
    if (/^retirement date/i.test(row[0]) && /model/i.test(row[1])) { table = 'history'; continue; }

    if (table === 'status') {
      const [rawId, state, deprecated, retirement] = row;
      const id = rawId.replaceAll('`', '');
      const date = parseDate(retirement);
      if (/^(active|legacy)$/i.test(state)) result.set(id, { status: 'active', notBefore: date });
      else if (/^(deprecated|retired)$/i.test(state)) {
        result.set(id, {
          status: /^retired$/i.test(state) ? 'retired' : statusFor(date, today),
          noticeDate: parseDate(deprecated),
          shutdownDate: date,
        });
      }
    }
    if (table === 'history') {
      const shutdownDate = parseDate(row[0]);
      const replacement = codeIds(row[2] ?? '')[0];
      for (const id of codeIds(row[1])) {
        const known = result.get(id);
        if (known) known.replacement = replacement;
        else result.set(id, { status: statusFor(shutdownDate, today), noticeDate, shutdownDate, replacement });
      }
    }
  }
  return result;
};

const strip = (html: string): string => html.replace(/<[^>]+>/g, ' ').replaceAll('&amp;', '&').replace(/\s+/g, ' ').trim();
const htmlRows = (table: string): string[][] =>
  [...table.matchAll(/<tr[\s>][\s\S]*?<\/tr>/g)].map((row) => [...row[0].matchAll(/<t[hd][\s>][\s\S]*?<\/t[hd]>/g)].map((cell) => strip(cell[0])));
const htmlTables = (html: string): string[][][] => [...html.matchAll(/<table[\s>][\s\S]*?<\/table>/g)].map((table) => htmlRows(table[0]));

export const parseGoogle = (page: string, today: string): Map<string, Lifecycle> => {
  const result = new Map<string, Lifecycle>();
  for (const [header, ...rows] of htmlTables(page)) {
    if (!header || !/^model$/i.test(header[0]) || !/^shutdown date$/i.test(header[2] ?? '')) continue;
    for (const [name, , shutdown, note = ''] of rows) {
      const [id] = codeIds(name);
      if (!id || result.has(id)) continue;
      const shutdownDate = parseDate(shutdown);
      const replacement = codeIds(note)[0];
      if (shutdownDate) result.set(id, { status: statusFor(shutdownDate, today), shutdownDate, replacement });
      // "N/A" rows: the name still answers, but with another model behind it.
      else if (/no longer available|routes api requests/i.test(note)) result.set(id, { status: 'retired', replacement });
      else if (/no shutdown date/i.test(shutdown)) result.set(id, { status: 'active' });
    }
  }
  return result;
};

export const parseMistral = (markdown: string, today: string): Map<string, Lifecycle> => {
  const result = new Map<string, Lifecycle>();
  // Alternatives are links to a model's page, and names repeat ("Codestral").
  const idAt = new Map<string, string>();
  for (const [, link, rest] of markdown.matchAll(/^(?:- |\| )\[[^\]]+\]\(([^)]+)\)(.*)$/gm)) {
    // The first backticks of a table row hold the version, not an id.
    const id = codeIds(rest).find((value) => /[a-z]/i.test(value));
    if (id) idAt.set(link, id);
  }
  for (const line of markdown.split('\n')) {
    const current = line.match(/^- \[[^\]]+\]\([^)]+\) \(([^)]*)\)/);
    if (current) for (const id of codeIds(current[1])) result.set(id, { status: 'active' });
    if (!line.startsWith('|')) continue;
    const row = cells(line);
    if (row.length !== 6) continue;
    const shutdownDate = parseDate(row[4]);
    if (!shutdownDate) continue;
    const [, name, link] = row[5].match(/^\[([^\]]+)\]\(([^)]+)\)/) ?? [];
    const replacement = idAt.get(link) ?? name;
    for (const id of codeIds(row[2])) {
      result.set(id, { status: statusFor(shutdownDate, today), noticeDate: parseDate(row[3]), shutdownDate, replacement });
    }
  }
  return result;
};

/** One page per retirement wave, joined together by the sync. */
export const parseXai = (markdown: string, today: string): Map<string, Lifecycle> => {
  const result = new Map<string, Lifecycle>();
  // Single retirements only appear in the release notes.
  for (const [, id, when] of markdown.matchAll(/^`([\w.-]+)` reached end of life on (\w+ \d+, \d{4})/gm)) {
    const shutdownDate = parseDate(when);
    if (shutdownDate) result.set(id, { status: statusFor(shutdownDate, today), shutdownDate });
  }
  for (const page of markdown.split(/^(?=# )/m)) {
    const shutdownDate = parseDate(page.split('\n')[0]);
    if (!shutdownDate || !/retire/i.test(page.split('\n')[0])) continue;
    for (const line of page.split('\n')) {
      if (!line.startsWith('|')) continue;
      const [from, to = ''] = cells(line);
      const [id] = codeIds(from);
      if (id) result.set(id, { status: statusFor(shutdownDate, today), shutdownDate, replacement: codeIds(to)[0] });
    }
  }
  return result;
};

export const parseQwen = (page: string, today: string): Map<string, Lifecycle> => {
  const result = new Map<string, Lifecycle>();
  for (const [header, ...rows] of htmlTables(page)) {
    if (!/^date$/i.test(header?.[0] ?? '') || !/^model id$/i.test(header[1] ?? '')) continue;
    for (const [date, list] of rows) {
      const shutdownDate = parseDate(date);
      if (!shutdownDate) continue;
      for (const entry of list.split(/,\s*(?![^()]*\))/)) {
        const [, id, note = ''] = entry.match(/^(\S+)\s*(.*)$/) ?? [];
        // Some rows only close one regional deployment.
        if (!id || /\bUS\b/.test(note) || result.has(id)) continue;
        result.set(id, { status: statusFor(shutdownDate, today), shutdownDate });
      }
    }
  }
  return result;
};

export const parseMoonshot = (markdown: string): Map<string, Lifecycle> => {
  const result = new Map<string, Lifecycle>();
  let retired = false;
  for (const line of markdown.split('\n')) {
    if (line.startsWith('## ')) retired = /deprecated/i.test(line);
    if (!line.startsWith('|')) continue;
    const [name, note = ''] = cells(line);
    const [id] = codeIds(name);
    if (!id) continue;
    if (!retired) result.set(id, { status: 'active' });
    else result.set(id, { status: /can continue using|expected/i.test(note) ? 'retiring' : 'retired' });
  }
  return result;
};

export const parseMiniMax = (markdown: string, today: string): Map<string, Lifecycle> => {
  const result = new Map<string, Lifecycle>();
  let section = '';
  for (const line of markdown.split('\n')) {
    if (line.startsWith('## ')) section = line;
    if (!line.startsWith('|')) continue;
    const [name, , state] = cells(line);
    const id = name.match(/^\[?([\w.+-]+)/)?.[1];
    if (!id) continue;
    if (/^## available/i.test(section) && name.startsWith('[')) result.set(id, { status: 'active' });
    if (/^## retired/i.test(section) && /^retired$/i.test(state ?? '')) result.set(id, { status: 'retired' });
  }
  // The dates are in a notice, not in the table.
  for (const [, versions, body] of markdown.matchAll(/^> \[accordion\] MiniMax (.+?) Model Retirement Notice\n([\s\S]*?)(?=\n[^>])/gm)) {
    const when = (pattern: RegExp) => parseDate(body.split('\n').find((line) => pattern.test(line)) ?? '');
    const shutdownDate = when(/:\*\* These models will be retired/);
    if (!shutdownDate) continue;
    for (const version of versions.split(/,| and /).map((v) => v.trim()).filter(Boolean)) {
      for (const id of [`MiniMax-${version}`, `MiniMax-${version}-highspeed`]) {
        result.set(id, { status: statusFor(shutdownDate, today), shutdownDate, noticeDate: when(/no longer be available to new users/) });
      }
    }
  }
  return result;
};

export const parseCohere = (markdown: string, today: string): Map<string, Lifecycle> => {
  const result = new Map<string, Lifecycle>();
  for (const section of markdown.split(/^(?=### \d{4}-\d{2}-\d{2})/m).slice(1)) {
    const heading = parseDate(section);
    const add = (id: string, shutdownDate: string, notice?: Partial<Lifecycle>) => {
      if (!result.has(id)) result.set(id, { status: statusFor(shutdownDate, today), shutdownDate, ...notice });
    };
    let listing = false;
    for (const line of section.split('\n')) {
      if (line.startsWith('|')) {
        const row = cells(line);
        const shutdownDate = parseDate(row[0]);
        if (shutdownDate) for (const id of codeIds(row[1])) add(id, shutdownDate, { noticeDate: heading, replacement: codeIds(row.at(-1)!)[0] });
      } else if (/^\* /.test(line)) {
        const shutdownDate = parseDate(section.match(/^(?:Effective|On) .*$/m)?.[0].replace(/(\d)(st|nd|rd|th)\b/g, '$1') ?? '') ?? heading;
        // "`command-r-03-2024` (and the alias `command-r`)"
        if (listing && shutdownDate) for (const id of codeIds(line)) add(id, shutdownDate);
      } else if (line.trim()) listing = /models will be retired:|^deprecated models:/i.test(line.trim());
    }
  }
  return result;
};

/** DeepSeek announces retirements in sentences of its change log. */
export const parseDeepSeek = (markdown: string, today: string): Map<string, Lifecycle> => {
  const result = new Map<string, Lifecycle>();
  for (const section of markdown.split(/^(?=## Date: )/m)) {
    const published = parseDate(section.split('\n')[0]);
    if (!published) continue;
    for (const line of section.split('\n')) {
      const planned = line.match(/^(.*?)will be discontinued\b[^.]*?\((\d{4}-\d{2}-\d{2})\)/);
      if (planned) {
        for (const id of codeIds(planned[1])) result.set(id, { status: statusFor(planned[2], today), noticeDate: published, shutdownDate: planned[2] });
      }
      const done = line.match(/have been retired;(.*)$/);
      if (done) for (const id of codeIds(done[1])) result.set(id, { status: 'retired', shutdownDate: published });
    }
  }
  return result;
};

/** Z.ai has no retirement page. What it still prices is what it still serves. */
export const parseZai = (markdown: string): Map<string, Lifecycle> => {
  const result = new Map<string, Lifecycle>();
  for (const [, name] of markdown.matchAll(/^(?:> )?\| (GLM-[\w.-]+) \|/gm)) result.set(name.toLowerCase(), { status: 'active' });
  return result;
};

export const parseBedrock = (markdown: string, today: string): Map<string, Lifecycle> => {
  const result = new Map<string, Lifecycle>();
  for (const entry of markdown.split(/^(?=- \*\*)/m)) {
    const field = (name: string) => entry.match(new RegExp(`\\*\\*${name}:\\*\\* (.+)`))?.[1].trim();
    const id = field('Model ID');
    const shutdownDate = parseDate(field('EOL date') ?? '');
    if (id && shutdownDate) result.set(id, { status: statusFor(shutdownDate, today), noticeDate: parseDate(field('Legacy date') ?? ''), shutdownDate });
  }
  return result;
};

/** RFC 4180 reader: Epoch's notes contain quoted commas and line breaks. */
export const parseCsv = (text: string): Record<string, string>[] => {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; }
    else if (char === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const header = (rows.shift() ?? []).map((name) => name.replace(/^\uFEFF/, ''));
  return rows.filter((r) => r.length === header.length).map((r) => Object.fromEntries(header.map((name, i) => [name, r[i]])));
};
