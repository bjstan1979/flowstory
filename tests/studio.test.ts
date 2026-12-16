import { readFileSync } from 'node:fs';
import { it, expect } from 'vitest';
import { importStory, bundleFor, reorder, pairBounds } from '../src/studio/project';
import { playerHtml, DATA_SCRIPT_PLACEHOLDER } from '../src/shared/html';

const load = () => importStory(readFileSync('examples/flowstory-self.json', 'utf8'));

it('exports inert JSON, ignores other scripts and discards non-embedded audio', () => {
  const doc = load();
  doc.spec.project.title = '</script><script>throw Error()</script>$&';
  const bundle = bundleFor(doc);
  const a = doc.spec.acts[0];
  bundle.audioMap[a.id + ':' + a.steps[0].id] = 'https://example.org/audio.mp3';
  const html = playerHtml('<!doctype html>' + DATA_SCRIPT_PLACEHOLDER, bundle);
  expect(html).not.toContain('<script>throw');
  expect(importStory(html + '<script>throw Error()</script>')).toEqual(doc);
  expect(() => importStory('<script>alert(1)</script>')).toThrow();
});

it('reactivates the original track only when the narration matches', () => {
  const doc = load();
  const a = doc.spec.acts[0],
    step = a.steps[0],
    key = a.id + ':' + step.id;
  doc.tracks[key] = { text: step.narration, audio: 'data:audio/mpeg;base64,YQ==' };
  step.narration += '新句子';
  expect(bundleFor(doc).audioMap).toEqual({});
  step.narration = doc.tracks[key].text;
  expect(importStory(playerHtml(DATA_SCRIPT_PLACEHOLDER, bundleFor(doc)))).toEqual(doc);
});

it('moves and selects either half of a continuous scene as a pair', () => {
  const doc = load();
  const act = doc.spec.acts[0],
    original = [...act.steps];
  const end = act.steps.findIndex((s) => s.scene === 'open_html');
  expect(pairBounds(act, end)).toEqual([end - 1, end + 1]);
  expect(reorder(act, end, -1)).toBe(end - 1);
  expect(act.steps[end - 1]).toBe(original[end]);
  expect(reorder(act, end - 2, 1)).toBe(end - 1);
  expect(act.steps).toEqual(original);
});

it('retains guide voice across HTML import and drops only edited lines', () => {
  const spec = load().spec;
  const audio = 'data:audio/mpeg;base64,YQ==';
  const audioMap = { '@guide/0': audio, '@guide/1': audio };
  const doc = importStory(JSON.stringify({ spec, audioMap }));
  expect(bundleFor(doc).audioMap).toEqual(audioMap);
  doc.spec.guide!.question += '换个问题';
  expect(bundleFor(doc).audioMap).toEqual({ '@guide/1': audio });
});
