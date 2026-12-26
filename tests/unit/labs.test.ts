import { describe, expect, it } from 'vitest';
import {
  parseBedrock, parseByteDance, parseCohere, parseDeepSeek, parseGoogle, parseMiniMax, parseMistral, parseMoonshot, parseQwen, parseStepFun,
  parseTencent, parseTinker, parseXai, parseXiaomi, parseZai,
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

it('Tencent: several ids in a row, and skips struck-through targets', () => {
  const models = parseTencent(`
| Deprecation Date | Deprecated Model | Auto-Switch Model at Expiry |
| ---------------- | ---------------- | --------------------------- |
| 2026-12-30 | \`hy3\` | \`hy4-flash\` |
| 2026-12-30 | \`hunyuan-t1-vision-20250916\`<br/>\`hy-role\` | No automatic switch |
| 2026-05-31 | \`hunyuan-turbos-latest\`<br/>\`hunyuan-t1-latest\` | ~~\`hy3-preview\`~~<br/>\`hy3\` |`, TODAY);
  expect(models.get('hy3')).toEqual({ status: 'retiring', shutdownDate: '2026-12-30', replacement: 'hy4-flash' });
  expect(models.get('hunyuan-t1-vision-20250916')).toEqual({ status: 'retiring', shutdownDate: '2026-12-30', replacement: undefined });
  expect(models.get('hunyuan-t1-latest')).toEqual({ status: 'retired', shutdownDate: '2026-05-31', replacement: 'hy3' });
});

it('ByteDance: one date per batch, with exceptions beside the id', () => {
  const models = parseByteDance(String.raw`
## 第十批模型下线说明
|节点 |时间 |动作&影响 |
|---|---|---|
|**启动&通知** |2026\-9\-22 10:00:00（UTC+8） |方舟逐步下调模型配额。 |
|**EOS**<br><br>模型服务下线 |**2026\-11\-24 14:00**（UTC+8）<br><br>> **doubao\-seed\-2\-0\-pro\-260215** 模型的 EOS 时间：**2027\-01\-22 14:00**（UTC+8） |模型正式下线 |
|**模型 ID** |建议迁移模型 |**到期未迁移，系统替换模型** |
|---|---|---|
|doubao\-seed\-2\-0\-pro\-260215 ${'`EOS 时间：2027-01-22 14:00（UTC+8）`'} |doubao\-seed\-2\-1\-lite\-260915 |具体替换模型在服务下线前确定并更新 |
|doubao\-embedding\-vision\-250615 |doubao\-embedding\-vision\-251215 |不强制切换 |
|doubao\-seed\-2\-0\-code\-preview\-260215 |doubao\-seed\-evolving |doubao\-seed\-evolving |
|glm\-5\-1\-260428 |doubao\-seed\-evolving |doubao\-seed\-evolving |
## 第九批模型下线说明
|**启动&通知** |2026\-7\-3 10:00:00（UTC+8） |方舟逐步下调模型配额。 |
|**EOS**<br><br>模型服务下线 |**2026\-09\-21 14:00**（UTC+8） |模型正式下线 |
|doubao\-seed\-1\-8\-251228 |doubao\-seed\-2\-0\-lite\-260428 [LTS](https://example.com) |关停 |`, TODAY);
  expect(models.get('doubao-seed-2-0-pro-260215')).toEqual({ status: 'retiring', noticeDate: '2026-09-22', shutdownDate: '2027-01-22', replacement: 'doubao-seed-2-1-lite-260915' });
  expect(models.get('doubao-seed-2-0-code-preview-260215')?.shutdownDate).toBe('2026-11-24');
  expect(models.get('doubao-seed-1-8-251228')).toEqual({ status: 'retired', noticeDate: '2026-07-03', shutdownDate: '2026-09-21', replacement: 'doubao-seed-2-0-lite-260428' });
  expect([...models.keys()]).toHaveLength(3);
});

it('Xiaomi: both ways it writes dates', () => {
  const table = (...rows: string[]) => `<table><thead><tr><th><span>Deprecated Model</span></th><th>Deprecated Time</th><th>System replacement time</th><th>System Replacement Model</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
  const models = parseXiaomi(
    table(row('mimo-v2.5-pro', '10:00, October 21,2026 (UTC+8)', '10:00, October 14,2026 (UTC+8)', 'mimo-v2.6-pro'))
    + table(row('mimo-v2-omni', '2026.6.30 00:00 (UTC+8)', '2026.6.1 00:00 (UTC+8)', 'mimo-v2.5')), TODAY);
  expect(models.get('mimo-v2.5-pro')).toEqual({ status: 'retired', shutdownDate: '2026-10-21', replacement: 'mimo-v2.6-pro' });
  expect(models.get('mimo-v2-omni')).toEqual({ status: 'retired', shutdownDate: '2026-06-30', replacement: 'mimo-v2.5' });
});

it('StepFun: takes the date from the text above each table', () => {
  const models = parseStepFun(`
The preview IDs below retire on December 31, 2026 (UTC+8). Both IDs are currently valid.

| Retiring ID | Replacement ID | Field to update |
| - | - | - |
| \`stepaudio-3-chat-preview\` | \`stepaudio-3-chat\` | \`model\` |

The following models were retired on **July 8, 2026** and no longer serve requests.

> If you still call any retired model after October 10, 2026, replace it.

| Model being retired | Recommended replacement |
| - | - |
| \`step-3\` | [\`step-3.7-flash\`](https://example.com) |`, TODAY);
  expect(models.get('stepaudio-3-chat-preview')).toEqual({ status: 'retiring', shutdownDate: '2026-12-31', replacement: 'stepaudio-3-chat' });
  expect(models.get('step-3')).toEqual({ status: 'retired', shutdownDate: '2026-07-08', replacement: 'step-3.7-flash' });
});

it('Thinking Machines: models with and without a replacement', () => {
  const models = parseTinker(`
| Retirement date   | Deprecated model             | Recommended replacement |
| ----------------- | ---------------------------- | ----------------------- |
| December 14, 2026 | \`Inkling\` (first generation) | None. Email us.         |
| October 23, 2026  | \`Qwen3.6-27B\`                | \`Qwen3.8-27B\`           |`, TODAY);
  expect(models.get('Inkling')).toEqual({ status: 'retired', shutdownDate: '2026-12-14', replacement: undefined });
  expect(models.get('Qwen3.6-27B')?.replacement).toBe('Qwen3.8-27B');
});
