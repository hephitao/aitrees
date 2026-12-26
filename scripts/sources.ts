import type { Lifecycle } from '../src/lib/types.ts';
import {
  parseAnthropic, parseBedrock, parseByteDance, parseCohere, parseDeepSeek, parseGoogle, parseMiniMax,
  parseMistral, parseMoonshot, parseOpenAI, parseQwen, parseStepFun, parseTencent, parseTinker,
  parseXai, parseXiaomi, parseZai,
} from './parsers.ts';

type Get = (url: string) => Promise<string>;

export type Source = {
  read: (get: Get) => Promise<string>;
  parse: (text: string, today: string) => Map<string, Lifecycle>;
  /** Fewer models than this means the page changed shape. */
  atLeast: number;
};

const page = (url: string) => (get: Get) => get(url);

/** xAI publishes a new page for each wave; its index lists them. */
const readXai = async (get: Get): Promise<string> => {
  const index = await get('https://docs.x.ai/llms.txt');
  const paths = new Set([...index.matchAll(/\/developers\/migration\/[\w-]+\.md/g)].map((match) => match[0]));
  if (!paths.size) throw new Error('xAI index lists no retirement pages');
  return (await Promise.all([...paths, '/developers/release-notes.md'].map((path) => get(`https://docs.x.ai${path}`)))).join('\n');
};

/** Labs without an entry have no status page; the catalogue decides. */
export const SOURCES: Record<string, Source> = {
  anthropic: { read: page('https://platform.claude.com/docs/en/about-claude/model-deprecations.md'), parse: parseAnthropic, atLeast: 25 },
  openai: { read: page('https://developers.openai.com/api/docs/deprecations.md'), parse: parseOpenAI, atLeast: 80 },
  google: { read: page('https://ai.google.dev/gemini-api/docs/deprecations.md.txt'), parse: parseGoogle, atLeast: 30 },
  mistral: { read: page('https://docs.mistral.ai/models.md'), parse: parseMistral, atLeast: 40 },
  xai: { read: readXai, parse: parseXai, atLeast: 7 },
  qwen: { read: page('https://www.alibabacloud.com/help/en/model-studio/model-depreciation'), parse: parseQwen, atLeast: 80 },
  moonshot: { read: page('https://platform.kimi.ai/docs/models.md'), parse: parseMoonshot, atLeast: 10 },
  zai: { read: page('https://docs.z.ai/guides/overview/pricing.md'), parse: parseZai, atLeast: 10 },
  minimax: { read: page('https://platform.minimax.io/docs/faq/models.md'), parse: parseMiniMax, atLeast: 8 },
  cohere: { read: page('https://docs.cohere.com/docs/deprecations.md'), parse: parseCohere, atLeast: 8 },
  deepseek: { read: page('https://api-docs.deepseek.com/updates.md'), parse: parseDeepSeek, atLeast: 3 },
  amazon: { read: page('https://docs.aws.amazon.com/bedrock/latest/userguide/model-lifecycle-legacy.md'), parse: parseBedrock, atLeast: 4 },
  tencent: { read: page('https://docs.cloudbase.net/en/ai/deprecated-models.md'), parse: parseTencent, atLeast: 25 },
  bytedance: { read: page('https://docs.volcengine.com/docs/zh/ark/model-deprecation-notice.md'), parse: parseByteDance, atLeast: 25 },
  xiaomi: { read: page('https://mimo.mi.com/docs/en-US/updates/deprecate.md'), parse: parseXiaomi, atLeast: 5 },
  stepfun: { read: page('https://platform.stepfun.ai/docs/en/guides/model-migration.md'), parse: parseStepFun, atLeast: 9 },
  thinkingmachines: { read: page('https://tinker-docs.thinkingmachines.ai/tinker/model-deprecations/index.md'), parse: parseTinker, atLeast: 20 },
};
