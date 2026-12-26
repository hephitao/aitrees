import { describe, expect, it } from 'vitest';
import {
  parseBedrock, parseCohere, parseDeepSeek, parseGoogle, parseMiniMax, parseMistral, parseMoonshot, parseQwen, parseXai, parseZai,
} from '../../scripts/parsers.ts';

// Excerpts copied from the official pages in December 2026.
const TODAY = '2026-12-25';
const row = (...cells: string[]) => `<tr>${cells.map((cell) => `<td>\n\n${cell}\n\n</td>`).join('\n')}</tr>`;

it('Google: dates, open-ended models and names that now reroute', () => {
  const models = parseGoogle(`<table><thead><tr><th>\n\nModel\n\n</th><th>Release date</th><th>Shutdown date</th><th>Recommended replacement</th></tr></thead><tbody>
${row('`gemini-3.1-flash-lite`', 'May 7, 2026', 'May 7, 2027', '`gemini-3.5-flash-lite`')}
${row('`gemini-2.5-pro`', 'June 17, 2025', 'December 1, 2026', '`gemini-3.8-flash`')}
${row('`gemini-3.8-flash`', 'October 1, 2026', 'No shutdown date announced', '')}
${row('`gemini-3.7-flash`', 'August 1, 2026', 'N/A', 'No longer available in AI Studio. Routes API requests to `gemini-3.8-flash`')}
</tbody></table>`, TODAY);
  expect(models.get('gemini-3.1-flash-lite')).toEqual({ status: 'retiring', shutdownDate: '2027-05-07', replacement: 'gemini-3.5-flash-lite' });
  expect(models.get('gemini-2.5-pro')?.status).toBe('retired');
  expect(models.get('gemini-3.8-flash')).toEqual({ status: 'active' });
  expect(models.get('gemini-3.7-flash')).toEqual({ status: 'retired', replacement: 'gemini-3.8-flash' });
});

it('Mistral: resolves the alternative by link, because names repeat', () => {
  const models = parseMistral(`
- [Mistral Large 4](/models/mistral-large-4-0.md) (v26.10 · \`mistral-large-4\`, \`mistral-large-latest\` · 1M context): Our most capable model.
| Model | Version | API | Deprecation | Retirement | Alternative |
| --- | --- | --- | --- | --- | --- |
| [Codestral](/models/codestral-25-08.md) | \`25.08\` | \`codestral-2508\`, \`codestral-latest\` | 2026-11-30 | 2026-12-31 | - |
| [Mistral Large 3](/models/mistral-large-3-25-12.md) | \`25.12\` | \`mistral-large-2512\` | 2026-10-31 | 2027-04-30 | [Mistral Large 4](/models/mistral-large-4-0.md) |
| [Codestral 25.01](/models/codestral-25-01.md) | \`25.01\` | \`codestral-2501\` | 2025-11-06 | 2025-11-30 | [Codestral](/models/codestral-25-08.md) |
`, TODAY);
  expect(models.get('mistral-large-4')).toEqual({ status: 'active' });
  expect(models.get('mistral-large-2512')).toEqual({ status: 'retiring', noticeDate: '2026-10-31', shutdownDate: '2027-04-30', replacement: 'mistral-large-4' });
  expect(models.get('codestral-2501')?.replacement).toBe('codestral-2508');
});

it('xAI: retirement waves and single notices', () => {
  const models = parseXai(`
# Grok model retirement on May 15, 2026

| Model being retired | Redirect target after May 15 |
|---|---|
| \`grok-3\` | \`grok-4.3\` with \`none\` reasoning effort |

# Release notes

\`grok-build-0.1\` reached end of life on November 19, 2026 and is no longer served on the API.
`, TODAY);
  expect(models.get('grok-3')).toEqual({ status: 'retired', shutdownDate: '2026-05-15', replacement: 'grok-4.3' });
  expect(models.get('grok-build-0.1')).toEqual({ status: 'retired', shutdownDate: '2026-11-19' });
});

it('Qwen: id lists, and ignores closures in a single region', () => {
  const models = parseQwen(`<table><tr><th>Date</th><th>Model ID</th><th>Announcement</th></tr>
<tr><td>March 1, 2027 (UTC+8) (subject to the actual change time)</td><td>qwen-plus, qwen3.6-flash (US deployment mode in US East (Virginia) only)</td><td>Notice</td></tr>
<tr><td>May 13, 2026</td><td>qwen2.5-72b-instruct (Beijing and Singapore only), qwen3-4b</td><td>Notice</td></tr></table>`, TODAY);
  expect(models.get('qwen-plus')).toEqual({ status: 'retiring', shutdownDate: '2027-03-01' });
  expect(models.get('qwen2.5-72b-instruct')?.status).toBe('retired');
  expect(models.get('qwen3-4b')?.status).toBe('retired');
  expect(models.has('qwen3.6-flash')).toBe(false);
});

it('Moonshot: announced but undated is retiring, bare "Deprecated" is retired', () => {
  const models = parseMoonshot(`
## Multi-modal Model
| Model Name | Description |
| - | - |
| \`kimi-k3\` | Previous-generation flagship |
## Deprecated Models
| Model Name | Description |
| - | - |
| \`kimi-k2.6\` | No longer available to newly registered users; users registered before November 1 can continue using it. Deprecation expected in late December 2026 |
| \`kimi-k2.5\` | Deprecated |
`);
  expect([...models].map(([id, m]) => [id, m.status])).toEqual([['kimi-k3', 'active'], ['kimi-k2.6', 'retiring'], ['kimi-k2.5', 'retired']]);
});

it('MiniMax: joins the table with the dated notice', () => {
  const models = parseMiniMax(`
> [accordion] MiniMax M2.5 and M2.7 Model Retirement Notice
>
> * **October 19, 2026:** These models will no longer be available to new users.
> * **November 18, 2026:** These models will be retired.

## Available Models
| Model | Description |
| :- | :- |
| [MiniMax-M4](https://platform.minimax.io/docs/guides/text-generation.md) | Flagship |
## Retired & Closed-Enrollment Models
| Model | Type | Status |
| :- | :- | :- |
| MiniMax-M2.5 | LLM | Retired |
| MiniMax-M2 | LLM | Retired |
`, TODAY);
  expect(models.get('MiniMax-M4')).toEqual({ status: 'active' });
  expect(models.get('MiniMax-M2.5')).toEqual({ status: 'retired', shutdownDate: '2026-11-18', noticeDate: '2026-10-19' });
  expect(models.get('MiniMax-M2')).toEqual({ status: 'retired' });
});

it('Cohere: tables and lists, but not the suggested alternatives', () => {
  const models = parseCohere(`
### 2026-12-16: Parse 5.0
| Deprecation Date  | Deprecated Model | Deprecated Model Price | Recommended Replacement |
| --- | --- | --- | --- |
| February 15, 2027 | \`parse-v5.0\`     | \\$1.50 / 1K pages      | \`parse-v5.1\`            |

### 2026-04-04: Embed v2.0, Aya Expanse 8B
Effective April 4th, 2026, the following models will be retired:

* \`c4ai-aya-expanse-8b\`

We encourage you to migrate to our latest models:

* Chat tasks alternatives:
  * \`command-a-03-2025\`
`, TODAY);
  expect(models.get('parse-v5.0')).toEqual({ status: 'retiring', shutdownDate: '2027-02-15', noticeDate: '2026-12-16', replacement: 'parse-v5.1' });
  expect(models.get('c4ai-aya-expanse-8b')).toEqual({ status: 'retired', shutdownDate: '2026-04-04' });
  expect(models.has('command-a-03-2025')).toBe(false);
});

it('DeepSeek: retirements written as sentences', () => {
  const models = parseDeepSeek(`
## Date: 2026-09-10
The previous-generation models V4 Flash and V4 Flash Vision Exp have been retired; for compatibility, the model names \`deepseek-v4-flash\` and \`deepseek-v4-flash-vision-exp\` are temporarily routed to V4.1 Flash.
## Date: 2026-04-24
The two legacy API model names, \`deepseek-chat\` and \`deepseek-reasoner\`, will be discontinued in three months (2026-07-24). During the current period, these point to \`deepseek-v4-flash\`.
`, TODAY);
  expect(models.get('deepseek-v4-flash')).toEqual({ status: 'retired', shutdownDate: '2026-09-10' });
  expect(models.get('deepseek-chat')).toEqual({ status: 'retired', noticeDate: '2026-04-24', shutdownDate: '2026-07-24' });
});

it('Z.ai and Bedrock', () => {
  expect(parseZai('| GLM-5.4 | \\$1.4 |\n> | GLM-4.5-Air | \\$0.2 |').get('glm-4.5-air')).toEqual({ status: 'active' });
  expect(parseBedrock(`- **Amazon**
  - **Model name:** Nova Reel
  - **Model ID:** amazon.nova-reel-v1:0
  - **Legacy date:** January 7, 2026
  - **EOL date:** July 7, 2026
`, TODAY).get('amazon.nova-reel-v1:0')).toEqual({ status: 'retired', noticeDate: '2026-01-07', shutdownDate: '2026-07-07' });
});

describe('a page that changed shape', () => {
  it.each([parseGoogle, parseMistral, parseXai, parseQwen, parseMoonshot, parseMiniMax, parseCohere, parseDeepSeek, parseZai, parseBedrock])(
    '%o reads nothing rather than something wrong',
    (parse) => expect(parse('<html><body><h1>We moved</h1><p>Soon.</p></body></html>', TODAY).size).toBe(0),
  );
});
