import { describe, expect, it } from 'vitest';
import { directorPrompt } from '../src/shared/director';
import { storyboard } from '../src/shared/storyboard';
import { importStory } from '../src/studio/project';
import { validationCopy } from '../src/shared/validationCopy';
import { UI } from '../src/shared/i18n';

const files = [
  { name: 'cart.ts', source: 'function cart(items) { return items.filter(Boolean).sort() }' },
];
describe('English and Chinese authoring', () => {
  it('keeps interface keys in sync', () => {
    expect(Object.keys(UI.en).sort()).toEqual(Object.keys(UI.zh).sort());
  });
  it('writes story text and director examples in the chosen language', () => {
    for (const lang of ['en', 'zh'] as const) {
      const spec = storyboard(files, lang);
      expect(spec.project.lang).toBe(lang);
      expect(spec.acts[0].stations[0].sourceRefs?.[0].symbol).toBe('cart');
      for (const output of [JSON.stringify(spec), directorPrompt(files, lang)]) {
        expect(/[一-龥]/.test(output)).toBe(lang === 'zh');
      }
    }
  });
  it('keeps user data when importing with a different interface language', () => {
    const story = storyboard(files, 'zh');
    expect(importStory(JSON.stringify(story), 'en').spec).toEqual(story);
    expect(directorPrompt([{ name: 'data.ts', source: "const value='原文'" }], 'en')).toContain(
      '原文',
    );
  });
  it('keeps the source location when localizing parser failures', () => {
    const invalid = [{ name: 'bad.ts', source: 'const x =' }];
    expect(() => storyboard(invalid, 'zh')).toThrow(/bad.ts .*无法解析/);
    expect(() => storyboard(invalid, 'en')).toThrow(/bad.ts .*Could not parse/);
  });
  it('localizes errors without swallowing identifiers', () => {
    expect(validationCopy('对象名称重复 node-4', 'en')).toBe('Duplicate object ID node-4');
    expect(validationCopy('Required', 'zh')).toBe('必填项');
    expect(() => importStory('<html></html>', 'en')).toThrow(/No FlowStory data/);
  });
});
