import anthropic from '@lobehub/icons-static-svg/icons/anthropic.svg?raw';
import openai from '@lobehub/icons-static-svg/icons/openai.svg?raw';
import google from '@lobehub/icons-static-svg/icons/google.svg?raw';
import meta from '@lobehub/icons-static-svg/icons/meta.svg?raw';
import deepseek from '@lobehub/icons-static-svg/icons/deepseek.svg?raw';
import mistral from '@lobehub/icons-static-svg/icons/mistral.svg?raw';
import xai from '@lobehub/icons-static-svg/icons/xai.svg?raw';
import qwen from '@lobehub/icons-static-svg/icons/qwen.svg?raw';
import moonshot from '@lobehub/icons-static-svg/icons/moonshot.svg?raw';
import zai from '@lobehub/icons-static-svg/icons/zai.svg?raw';
import minimax from '@lobehub/icons-static-svg/icons/minimax.svg?raw';
import cohere from '@lobehub/icons-static-svg/icons/cohere.svg?raw';
import nvidia from '@lobehub/icons-static-svg/icons/nvidia.svg?raw';
import microsoft from '@lobehub/icons-static-svg/icons/microsoft.svg?raw';
import aws from '@lobehub/icons-static-svg/icons/aws.svg?raw';
import tencent from '@lobehub/icons-static-svg/icons/tencent.svg?raw';
import bytedance from '@lobehub/icons-static-svg/icons/bytedance.svg?raw';
import xiaomimimo from '@lobehub/icons-static-svg/icons/xiaomimimo.svg?raw';
import stepfun from '@lobehub/icons-static-svg/icons/stepfun.svg?raw';
import github from '@lobehub/icons-static-svg/icons/github.svg?raw';

/** Lobe Icons has no logo for this lab, so its pot carries a plain sprout, not an invented logo. */
const sprout = '<svg fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" height="1em" viewBox="0 0 24 24" width="1em" xmlns="http://www.w3.org/2000/svg"><path d="M12 21v-9M12 14c0-4-3-6.500-8-6.500 0 4.500 3 6.500 8 6.500ZM12 11c0-4 3-7 8-7 0 5-3 7-8 7Z"/></svg>';

const LOGOS: Record<string, string> = {
  anthropic, openai, google, meta, deepseek, mistral, xai, qwen, moonshot, zai, minimax, cohere, nvidia, microsoft, aws, github,
  tencent, bytedance, xiaomimimo, stepfun, thinkingmachines: sprout,
};

export const logoFor = (key: string): string => {
  const svg = LOGOS[key];
  if (!svg) throw new Error(`No logo for ${key}`);
  // The lab's name is always written next to the mark.
  return svg.replace(/<title>.*?<\/title>/, '').replace('<svg ', '<svg aria-hidden="true" focusable="false" ');
};
