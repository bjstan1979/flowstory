import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  formatPrecheckReport,
  precheckSpec,
  type SystemOneCaller,
} from '../src/cli/precheck';
import { loadAndValidateSpec } from '../src/cli/compiler';

describe('precheckSpec (TypeSafe Jev semantic precheck)', () => {
  it('passes when blind quiz and act clarity succeed', async () => {
    const spec = await loadAndValidateSpec(path.resolve('examples/flowstory-self.json'));
    const mockCall: SystemOneCaller = async (_state, questions) => {
      const answers: Record<string, any> = {};
      for (const [id, q] of Object.entries(questions)) {
        if (q.type === 'choice') {
          const expected = `option_${spec.guide!.quiz.correct}`;
          answers[id] = {
            type: 'choice',
            choice: expected,
            confidence: 0.92,
            probabilities: { option_0: expected === 'option_0' ? 0.95 : 0.03, option_1: expected === 'option_1' ? 0.95 : 0.03, cannot_tell: 0.02 },
          };
        } else if (q.type === 'score') {
          answers[id] = { type: 'score', score: 1.8, confidence: 0.85, probabilities: { '0': 0.05, '1': 0.15, '2': 0.8 } };
        } else {
          const isBadFlag = id.includes('jargon') || id.includes('give') || id.includes('wording');
          answers[id] = { type: 'noul', noul: isBadFlag ? 0.1 : 0.9 };
        }
      }
      return { model: 'jev-test', answers, usage: { input_tokens: 100, output_tokens: 20 } };
    };

    const report = await precheckSpec(spec, { call: mockCall });
    expect(report.passed).toBe(true);
    expect(report.blindQuiz?.passed).toBe(true);
    expect(report.acts.length).toBe(spec.acts.length);
    expect(report.findings).toEqual([]);
    expect(formatPrecheckReport(report)).toContain('Blind quiz: PASS');
  });

  it('flags a blocker when blind quiz fails or cannot tell', async () => {
    const raw = JSON.parse(await fs.readFile(path.resolve('examples/flowstory-self.json'), 'utf8'));
    const spec = await loadAndValidateSpec(path.resolve('examples/flowstory-self.json'));
    expect(raw.guide).toBeTruthy();

    const mockCall: SystemOneCaller = async (_state, questions) => {
      const answers: Record<string, any> = {};
      for (const [id, q] of Object.entries(questions)) {
        if (q.type === 'choice') {
          answers[id] = {
            type: 'choice',
            choice: 'cannot_tell',
            confidence: 0.7,
            probabilities: { option_0: 0.15, option_1: 0.15, cannot_tell: 0.7 },
          };
        } else if (q.type === 'score') {
          answers[id] = { type: 'score', score: 1.0, confidence: 0.5, probabilities: { '0': 0.2, '1': 0.6, '2': 0.2 } };
        } else {
          answers[id] = { type: 'noul', noul: id === 'causal_rule_clear' ? 0.4 : 0.8 };
        }
      }
      return { model: 'jev-test', answers, usage: { input_tokens: 50, output_tokens: 10 } };
    };

    const report = await precheckSpec(spec, { call: mockCall });
    expect(report.passed).toBe(false);
    expect(report.findings.some((f) => f.severity === 'blocker' && f.area === 'guide.quiz')).toBe(true);
    expect(report.findings.some((f) => f.severity === 'blocker' && f.area === 'guide.steps')).toBe(true);
  });
});
