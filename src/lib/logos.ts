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
import github from '@lobehub/icons-static-svg/icons/github.svg?raw';

const LOGOS: Record<string, string> = {
  anthropic, openai, google, meta, deepseek, mistral, xai, qwen, moonshot, zai, minimax, cohere, nvidia, microsoft, aws, github,
};

export const logoFor = (key: string): string => {
  const svg = LOGOS[key];
  if (!svg) throw new Error(`No logo for ${key}`);
  // The lab's name is always written next to the mark.
  return svg.replace(/<title>.*?<\/title>/, '').replace('<svg ', '<svg aria-hidden="true" focusable="false" ');
};
