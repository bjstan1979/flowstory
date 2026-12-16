import { describe, expect, it } from 'vitest';
import { loadAndValidateSpec } from '../src/cli/compiler';
import { storyVoice } from '../src/cli/tts';
import { scrubValue, videoSettings } from '../src/cli/video';
import { narrationJobs } from '../src/shared/narration';
import { findJargonHits } from '../src/cli/audit';

describe('Video export', () => {
  it('stays within the correct half of the paired transport', () => {
    for (const scene of ['pack_html', 'open_html', undefined]) {
      const values = Array.from({ length: 1200 }, (_, i) => scrubValue(scene, i, 1200));
      expect(values[0]).toBe(scene === 'open_html' ? 500 : 0);
      expect(values.at(-1)).toBe(scene === 'pack_html' ? 499 : scene === 'open_html' ? 1000 : 999);
      expect(values).toEqual([...values].sort((a, b) => a - b));
    }
  });
  it('rejects invalid arguments before launching a browser or creating files', () => {
    const input = { inputPath: 'story.json', outputPath: 'story.mp4' };
    expect(videoSettings(input)).toEqual({ width: 1280, height: 720, fps: 24 });
    for (const invalid of [
      { fps: NaN },
      { fps: 0 },
      { width: 451 },
      { height: -1 },
      { actIndex: 0.2 },
      { outputPath: 'story.json' },
    ]) {
      expect(() => videoSettings({ ...input, ...invalid })).toThrow();
    }
  });
});
it('keeps the English quiz and its default narration voice in English', async () => {
  const spec = await loadAndValidateSpec('examples/nanogpt.json');
  delete spec.project.voice;
  expect(storyVoice(spec)).toMatch(/^en-/);
  const clips = narrationJobs(spec).filter((job) => job.key.startsWith('@guide/'));
  expect(clips.at(-2)!.text).toContain('Option two, ');
  expect(clips.map((c) => c.text).join('')).not.toMatch(/[。选项]/);
  spec.project.lang = 'zh';
  expect(storyVoice(spec)).toMatch(/^zh-/);
  expect(narrationJobs(spec).at(-2)!.text).toContain('选项二，');
  spec.project.voice = 'custom';
  expect(storyVoice(spec)).toBe('custom');
});
it('audits audience, lane and packet text but leaves source references alone', async () => {
  const spec = await loadAndValidateSpec('examples/nanogpt.json');
  spec.project.audience = 'PyTorch';
  spec.acts[0].lanes = [{ id: 'lane', label: 'softmax', color: 'teal' }];
  spec.acts[0].steps[0].packetText = '反向传播';
  expect(findJargonHits(spec).map((h) => h.term)).toEqual(['PyTorch', 'softmax', '反向传播']);
});
