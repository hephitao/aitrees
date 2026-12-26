import { describe, expect, it } from 'vitest';
import { parseAnthropic, parseCsv, parseDate, parseOpenAI } from '../../scripts/parsers.ts';

const TODAY = '2026-12-25';

const OPENAI = `
| Shutdown date | Affected model | Status | Recommended replacement | Notice date |
| --- | --- | --- | --- | --- |
| **Jan 14, 2027** | <a id="x"></a>\`gpt-4o\`, \`gpt-4o-2024-08-06\` | Deprecated | \`gpt-6-luna\` | Oct 14, 2026 |

| Shutdown date | Affected model or feature | Listed replacement | Notice date |
| --- | --- | --- | --- |
| **Dec 11, 2026** | \`gpt-5\` | \`gpt-6.2-sol\` | Jun 11, 2026 |
| **Mar 26, 2026** | \`gpt-4-0314\` | \`gpt-5\` | Sep 26, 2025 |
| **Oct 28, 2024** | New fine-tuning training on \`babbage-002\` | \`gpt-4o-mini\` | Aug 29, 2024 |
| **Jan 4, 2024** | \`/v1/edits\` | \`/v1/chat/completions\` | Jul 6, 2023 |
| **Jun 13, 2024** Earliest estimate | \`gpt-4-0314\` | \`gpt-4o\` | Jun 13, 2023 |
`;

const ANTHROPIC = `
| API model name | Current state | Deprecated | Tentative retirement date |
| :---- | :---- | :---- | :---- |
| claude-opus-5-6 | Active | N/A | Not sooner than December 21, 2027 |
| claude-mythos-preview | Deprecated | June 9, 2026 | To be announced |
| claude-opus-4-5-20251101 | Deprecated | November 23, 2026 | January 22, 2027 |

### 2026-11-23: Claude Opus 4.5 model
| Retirement date | Deprecated model | Recommended replacement |
| ----- | ----- | ----- |
| January 22, 2027 | \`claude-opus-4-5-20251101\` | \`claude-opus-5-6\` or \`claude-opus-5-5\` |

### 2025-01-21: Claude 2
| Retirement date | Deprecated model | Recommended replacement |
| ----- | ----- | ----- |
| July 21, 2025 | \`claude-2.0\` | \`claude-opus-4-8\` |
`;

describe('parseDate', () => {
  it('reads long and short months', () => {
    expect(parseDate('Not sooner than January 2, 2027')).toBe('2027-01-02');
    expect(parseDate('**Dec 11, 2026**')).toBe('2026-12-11');
    expect(parseDate('To be announced')).toBeUndefined();
  });
});

describe('parseOpenAI', () => {
  const result = parseOpenAI(OPENAI, TODAY);
  it('separates upcoming from past shutdowns', () => {
    expect(result.get('gpt-4o')).toEqual({ status: 'retiring', shutdownDate: '2027-01-14', noticeDate: '2026-10-14', replacement: 'gpt-6-luna' });
    expect(result.get('gpt-5')?.status).toBe('retired');
  });
  it('ignores endpoints and fine-tuning notices', () => {
    expect(result.has('/v1/edits')).toBe(false);
    expect(result.has('babbage-002')).toBe(false);
  });
  it('keeps the newest row when a model is listed twice', () => {
    expect(result.get('gpt-4-0314')?.shutdownDate).toBe('2026-03-26');
  });
});

describe('parseAnthropic', () => {
  const result = parseAnthropic(ANTHROPIC, TODAY);
  it('reads the status table and adds replacements from the history', () => {
    expect(result.get('claude-opus-5-6')).toEqual({ status: 'active', notBefore: '2027-12-21' });
    expect(result.get('claude-opus-4-5-20251101')).toEqual({
      status: 'retiring', noticeDate: '2026-11-23', shutdownDate: '2027-01-22', replacement: 'claude-opus-5-6',
    });
  });
  it('handles a retirement without a date', () => {
    expect(result.get('claude-mythos-preview')).toMatchObject({ status: 'retiring', shutdownDate: undefined });
  });
  it('finds old models that only appear in the history', () => {
    expect(result.get('claude-2.0')).toMatchObject({ status: 'retired', noticeDate: '2025-01-21' });
  });
});

it('parseCsv reads quoted commas, quotes and line breaks', () => {
  expect(parseCsv('a,b\n"x, ""y""\nz",2\n')).toEqual([{ a: 'x, "y"\nz', b: '2' }]);
});
