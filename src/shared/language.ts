import type { ExplainerSpec } from '../schema/explainer';

export type Lang = 'en' | 'zh';

const CJK_RE = /[\u4e00-\u9fff]/;

export function detectSpecLang(spec: ExplainerSpec): Lang {
  if (spec.project.lang) return spec.project.lang;
  const sample = `${spec.project.title} ${spec.project.tagline} ${spec.project.summary}`;
  return CJK_RE.test(sample) ? 'zh' : 'en';
}

export type Copy = (zh: string, en: string) => string;
export const copy =
  (lang: Lang): Copy =>
  (zh, en) =>
    lang === 'en' ? en : zh;
