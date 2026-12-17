import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { ExplainerSpec } from '../schema/explainer';

export interface TypeSafeNoulQuestion {
  type: 'noul';
  instructions: string;
  criteria?: { true: string; false: string };
}

export interface TypeSafeChoiceQuestion {
  type: 'choice';
  instructions: string;
  criteria: Record<string, string>;
}

export interface TypeSafeScoreQuestion {
  type: 'score';
  instructions: string;
  criteria: string[];
}

export type TypeSafeQuestion =
  | TypeSafeNoulQuestion
  | TypeSafeChoiceQuestion
  | TypeSafeScoreQuestion;

export interface TypeSafeNoulAnswer {
  type: 'noul';
  noul: number;
}

export interface TypeSafeChoiceAnswer {
  type: 'choice';
  choice: string;
  confidence: number;
  probabilities: Record<string, number>;
}

export interface TypeSafeScoreAnswer {
  type: 'score';
  score: number;
  confidence: number;
  probabilities: Record<string, number>;
}

export type TypeSafeAnswer = TypeSafeNoulAnswer | TypeSafeChoiceAnswer | TypeSafeScoreAnswer;

export interface SystemOneResponse {
  model: string;
  answers: Record<string, TypeSafeAnswer>;
  usage?: { input_tokens?: number; output_tokens?: number };
}

export type SystemOneCaller = (
  state: unknown,
  questions: Record<string, TypeSafeQuestion>,
) => Promise<SystemOneResponse>;

export async function findTypeSafeApiKey(): Promise<string | undefined> {
  const fromEnv = process.env.TYPESAFE_API_KEY?.trim();
  if (fromEnv) return fromEnv;
  const confPath = path.join(os.homedir(), '.config', 'environment.d', 'typesafe.conf');
  try {
    const raw = await fs.readFile(confPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      const idx = trimmed.indexOf('=');
      if (idx > 0 && trimmed.slice(0, idx) === 'TYPESAFE_API_KEY') {
        const val = trimmed
          .slice(idx + 1)
          .trim()
          .replace(/^['"]|['"]$/g, '');
        if (val) return val;
      }
    }
  } catch {
    // ignore missing conf file
  }
  return undefined;
}

export async function resolveTypeSafeApiKey(): Promise<string> {
  const key = await findTypeSafeApiKey();
  if (key) return key;
  throw new Error(
    'Missing TYPESAFE_API_KEY. Export TYPESAFE_API_KEY or configure ~/.config/environment.d/typesafe.conf.',
  );
}

export function createTypeSafeCaller(options?: {
  apiKey?: string;
  model?: string;
  url?: string;
}): SystemOneCaller {
  const model = options?.model ?? process.env.TYPESAFE_MODEL ?? 'jev-latest';
  const url = options?.url ?? process.env.TYPESAFE_API_URL ?? 'https://api.typesafe.ai/v1/systemone';
  let cachedKey = options?.apiKey;

  return async (state, questions) => {
    const key = cachedKey ?? (cachedKey = await resolveTypeSafeApiKey());
    const body = JSON.stringify({ model, state, questions });
    let lastErr: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(url, {
          method: 'POST',
          signal: AbortSignal.timeout(30_000),
          headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
          },
          body,
        });
        if (!response.ok) {
          const detail = await response.text().catch(() => '');
          throw new Error(`TypeSafe API failed (HTTP ${response.status}): ${detail.slice(0, 200)}`);
        }
        return (await response.json()) as SystemOneResponse;
      } catch (err) {
        lastErr = err;
        if (attempt === 0 && !(err instanceof Error && err.message.startsWith('TypeSafe API failed'))) {
          await new Promise((r) => setTimeout(r, 250));
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  };
}

export interface PrecheckFinding {
  severity: 'blocker' | 'warning';
  area: string;
  message: string;
  score?: number;
}

export interface PrecheckReport {
  model: string;
  elapsedMs: number;
  requests: number;
  usage: { inputTokens: number; outputTokens: number };
  blindQuiz?: {
    expected: number;
    predicted: string;
    confidence: number;
    probabilities: Record<string, number>;
    passed: boolean;
  };
  acts: Array<{
    actId: string;
    causalClarity: number;
    unexplainedJargon: number;
    clarityScore: number;
  }>;
  findings: PrecheckFinding[];
  passed: boolean;
}

export function formatPrecheckReport(report: PrecheckReport): string {
  const lines: string[] = [
    `Precheck (${report.model}) finished in ${report.elapsedMs}ms (${report.requests} reqs, ${report.usage.inputTokens} in / ${report.usage.outputTokens} out tokens)`,
  ];
  if (report.blindQuiz) {
    const bq = report.blindQuiz;
    lines.push(
      `  Blind quiz: ${bq.passed ? 'PASS' : 'FAIL'} (predicted=${bq.predicted}, expected=option_${bq.expected}, confidence=${bq.confidence.toFixed(2)})`,
    );
  }
  for (const act of report.acts) {
    lines.push(
      `  Act ${act.actId}: clarity=${act.clarityScore.toFixed(2)}/2.00, causal=${act.causalClarity.toFixed(2)}, jargon=${act.unexplainedJargon.toFixed(2)}`,
    );
  }
  if (!report.findings.length) {
    lines.push('✓ No semantic blockers or warnings found.');
  } else {
    for (const f of report.findings) {
      lines.push(`  [${f.severity.toUpperCase()}] ${f.area}: ${f.message}`);
    }
  }
  return lines.join('\n');
}

export async function precheckSpec(
  spec: ExplainerSpec,
  options?: { call?: SystemOneCaller },
): Promise<PrecheckReport> {
  const t0 = performance.now();
  const call = options?.call ?? createTypeSafeCaller();
  const findings: PrecheckFinding[] = [];
  let model = '';
  let requests = 0;
  let inputTokens = 0;
  let outputTokens = 0;

  const invoke = async (state: unknown, questions: Record<string, TypeSafeQuestion>) => {
    const res = await call(state, questions);
    requests++;
    if (!model && res.model) model = res.model;
    inputTokens += res.usage?.input_tokens ?? 0;
    outputTokens += res.usage?.output_tokens ?? 0;
    return res.answers;
  };

  const tasks: Promise<void>[] = [];
  let blindQuiz: PrecheckReport['blindQuiz'];

  if (spec.guide) {
    const guide = spec.guide;
    tasks.push(
      (async () => {
        const answers = await invoke(
          {
            question: guide.question,
            situation: guide.situation,
            steps: guide.steps.map((s, i) => ({
              step: i + 1,
              title: s.title,
              before: s.before,
              after: s.after,
              why: s.why,
            })),
            quiz_question: guide.quiz.question,
            option_0: guide.quiz.choices[0],
            option_1: guide.quiz.choices[1],
          },
          {
            blind_choice: {
              type: 'choice',
              instructions:
                'As a first-time reader using ONLY `steps` and `situation`, which option answers `quiz_question`?',
              criteria: {
                option_0: 'The steps provide clear evidence that `option_0` is correct',
                option_1: 'The steps provide clear evidence that `option_1` is correct',
                cannot_tell:
                  'The steps do not give enough evidence to choose without guessing or outside knowledge',
              },
            },
            wording_gives_away: {
              type: 'noul',
              instructions:
                'Does the wording of `option_0` or `option_1` itself hint at the right answer (e.g., one sounds obviously absurd or much more detailed)?',
            },
            causal_rule_clear: {
              type: 'noul',
              instructions:
                'Do `steps` explain a concrete trigger condition and cause-and-effect rule rather than generic labels like receive -> process -> output?',
            },
            unexplained_jargon: {
              type: 'noul',
              instructions:
                'Do `question`, `situation`, or `steps` rely on unexplained programming or ML jargon that a high-school reader would not understand?',
            },
          },
        );
        const bc = answers.blind_choice as TypeSafeChoiceAnswer;
        const expectedKey = `option_${guide.quiz.correct}`;
        const expectedProb = bc.probabilities[expectedKey] ?? 0;
        const passed = bc.choice === expectedKey && expectedProb >= 0.65;
        blindQuiz = {
          expected: guide.quiz.correct,
          predicted: bc.choice,
          confidence: bc.confidence,
          probabilities: bc.probabilities,
          passed,
        };
        if (!passed) {
          findings.push({
            severity: 'blocker',
            area: 'guide.quiz',
            message: `Blind reader predicted "${bc.choice}" (expected "${expectedKey}", p=${expectedProb.toFixed(2)}); teach the rule more clearly before the quiz.`,
            score: expectedProb,
          });
        }
        const giveaway = (answers.wording_gives_away as TypeSafeNoulAnswer).noul;
        if (giveaway >= 0.65) {
          findings.push({
            severity: 'warning',
            area: 'guide.quiz.choices',
            message: `Quiz option wording may hint at the answer (p=${giveaway.toFixed(2)}).`,
            score: giveaway,
          });
        }
        const causal = (answers.causal_rule_clear as TypeSafeNoulAnswer).noul;
        if (causal < 0.55) {
          findings.push({
            severity: 'blocker',
            area: 'guide.steps',
            message: `Guide steps lack a clear concrete cause-and-effect rule (p=${causal.toFixed(2)}).`,
            score: causal,
          });
        }
        const jargon = (answers.unexplained_jargon as TypeSafeNoulAnswer).noul;
        if (jargon >= 0.6) {
          findings.push({
            severity: 'warning',
            area: 'guide',
            message: `Guide contains unexplained technical jargon for a high-school reader (p=${jargon.toFixed(2)}).`,
            score: jargon,
          });
        }
      })(),
    );

    tasks.push(
      (async () => {
        const correctIdx = guide.quiz.correct;
        const wrongIdx = correctIdx === 0 ? 1 : 0;
        const answers = await invoke(
          {
            opening_question: guide.question,
            quiz_question: guide.quiz.question,
            correct_option: guide.quiz.choices[correctIdx],
            wrong_option: guide.quiz.choices[wrongIdx],
            explanation: guide.quiz.explanation,
            takeaway: guide.takeaway,
          },
          {
            explains_wrong: {
              type: 'noul',
              instructions:
                'Does `explanation` clearly explain why `wrong_option` is incorrect, rather than only affirming `correct_option`?',
            },
            takeaway_answers_opening: {
              type: 'noul',
              instructions: 'Does `takeaway` directly answer `opening_question`?',
            },
          },
        );
        const ew = (answers.explains_wrong as TypeSafeNoulAnswer).noul;
        if (ew < 0.55) {
          findings.push({
            severity: 'warning',
            area: 'guide.quiz.explanation',
            message: `Quiz explanation may not clearly explain why the wrong choice fails (p=${ew.toFixed(2)}).`,
            score: ew,
          });
        }
        const ta = (answers.takeaway_answers_opening as TypeSafeNoulAnswer).noul;
        if (ta < 0.55) {
          findings.push({
            severity: 'warning',
            area: 'guide.takeaway',
            message: `Guide takeaway may not directly answer the opening question (p=${ta.toFixed(2)}).`,
            score: ta,
          });
        }
      })(),
    );
  }

  const acts: PrecheckReport['acts'] = [];
  for (const act of spec.acts) {
    tasks.push(
      (async () => {
        const answers = await invoke(
          {
            act_title: act.title,
            act_summary: act.summary,
            stations: act.stations.map((st) => ({
              id: st.id,
              title: st.metaphorTitle,
              summary: st.summary,
              analogy: st.detail.analogy,
            })),
            steps: act.steps.map((s) => ({ id: s.id, narration: s.narration })),
          },
          {
            causal_clarity: {
              type: 'noul',
              instructions:
                'If station names were removed, do `steps` still explain concrete conditions and cause-and-effect rather than generic "receive -> process -> output"?',
            },
            unexplained_jargon: {
              type: 'noul',
              instructions:
                'Do `stations` or `steps` contain unexplained engineering/ML jargon or empty metaphors that hide how the system actually works?',
            },
            clarity_score: {
              type: 'score',
              instructions:
                'How clear and self-contained is this act for a non-programmer reading it for the first time?',
              criteria: [
                'Opaque jargon or vague labels without concrete mechanism',
                'Understandable overall but has minor unexplained terms or jumps',
                'Clear concrete story with well-explained cause and effect',
              ],
            },
          },
        );
        const causalClarity = (answers.causal_clarity as TypeSafeNoulAnswer).noul;
        const unexplainedJargon = (answers.unexplained_jargon as TypeSafeNoulAnswer).noul;
        const clarityScore = (answers.clarity_score as TypeSafeScoreAnswer).score;
        acts.push({ actId: act.id, causalClarity, unexplainedJargon, clarityScore });
        if (causalClarity < 0.5) {
          findings.push({
            severity: 'warning',
            area: act.id,
            message: `Act "${act.id}" narration may lack concrete causal conditions when station names are stripped (p=${causalClarity.toFixed(2)}).`,
            score: causalClarity,
          });
        }
        if (unexplainedJargon >= 0.65) {
          findings.push({
            severity: 'warning',
            area: act.id,
            message: `Act "${act.id}" may contain unexplained jargon or empty metaphors (p=${unexplainedJargon.toFixed(2)}).`,
            score: unexplainedJargon,
          });
        }
      })(),
    );
  }

  await Promise.all(tasks);

  return {
    model,
    elapsedMs: Math.round(performance.now() - t0),
    requests,
    usage: { inputTokens, outputTokens },
    blindQuiz,
    acts,
    findings,
    passed: findings.every((f) => f.severity !== 'blocker'),
  };
}
