import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import type { ExplainerSpec } from '../schema/explainer';
import { audit } from './audit';
import { chromeLaunchOptions, findChromeBin, parseBundleFromHtml, scrubValue } from './video';

type Audit = Awaited<ReturnType<typeof audit>>;
const digest = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const screens = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
const moments = [25, 55, 85];

function checks(spec: ExplainerSpec, report: Audit) {
  return [
    'reader: identify the rule without referring to modules or file names',
    'quiz: identify the evidence available before reveal and why the other choice fails',
    'overview: what can a newcomer infer from the illustrations?',
    'desktop: text, icons, arrows, language, controls',
    'mobile: text, icons, arrows, language, controls',
    'grounding: coverage, missing branches, accuracy and X-Ray',
    ...spec.guide!.steps.map((_, i) => 'guide ' + (i + 1) + ': visible change and reason'),
    ...spec.acts.flatMap((act, i) => [
      'act ' + (i + 1) + ': compare scene and flowchart',
      ...act.stations.map(
        (st) => act.id + '/' + st.id + ': icon ' + st.icon + ', role and distinction',
      ),
      ...act.steps.map((step) => act.id + '/' + step.id + ': muted change and narration'),
    ]),

    ...report.presentationRisks.map((r) => r.path + ': ' + r.reason),
    ...report.warnings.map((w) => 'warning: ' + w),
  ];
}

export function reviewTemplate(html: string, spec: ExplainerSpec, report: Audit) {
  return {
    htmlSha256: digest(html),
    verdict: 'PENDING',
    reviewer: '',
    firstLook: {
      guessed: null,
      ruleStep: null,
      problem: '',
      changeAndCause: '',
      result: '',
      prediction: null,
      reasonBeforeReveal: '',
      newCondition: '',
      predictedEffect: '',
    },
    checks: checks(spec, report).map((check) => ({ check, evidence: '' })),
    blockers: [] as string[],
  };
}
const evidence = z
  .string()
  .trim()
  .min(1)
  .refine(
    (s) => !/^(pass|ok|yes|no|none|n\/a|todo|通过|无|正常|没问题|[.\-…]+)$/i.test(s),
    'Describe what was seen',
  );
const approval = z.object({
  htmlSha256: z.string(),
  verdict: z.literal('PASS'),
  reviewer: evidence,
  firstLook: z.object({
    guessed: z.literal(false),
    ruleStep: z.number().int().positive(),
    problem: evidence,
    changeAndCause: evidence,
    result: evidence,
    prediction: z.union([z.literal(0), z.literal(1)]),
    reasonBeforeReveal: evidence,
    newCondition: evidence,
    predictedEffect: evidence,
  }),
  checks: z.array(z.object({ check: z.string(), evidence })),
  blockers: z.array(z.string()).length(0),
});

export function verifyVerdict(html: string, spec: ExplainerSpec, report: Audit, input: unknown) {
  const result = approval.safeParse(input);
  if (!result.success)
    throw Error(
      'Incomplete review: ' +
        result.error.issues
          .slice(0, 5)
          .map((i) => i.path.join('.'))
          .join(', '),
    );
  const data = result.data;
  if (data.htmlSha256 !== digest(html)) throw Error('HTML changed. Repeat the blind review.');
  if (data.firstLook.ruleStep > spec.guide!.steps.length)
    throw Error('The cited guide step does not exist.');
  if (data.firstLook.prediction !== spec.guide!.quiz.correct)
    throw Error('Blind prediction failed. Teach the rule before the quiz.');
  const expected = checks(spec, report);
  if (
    expected.length !== data.checks.length ||
    expected.some((key, i) => key !== data.checks[i].check)
  )
    throw Error('Review does not cover the current audit.');
  const answers = [...Object.values(data.firstLook), ...data.checks.map((c) => c.evidence)].filter(
    (v): v is string => typeof v === 'string',
  );
  if (new Set(answers).size !== answers.length)
    throw Error('Repeated review evidence. Record a separate observation for each check.');
}

function views(spec: ExplainerSpec) {
  return [
    ...spec.guide!.steps.map((_, i) => 'guide-' + (i + 1)),
    'quiz',
    'answer',
    'overview',
    ...spec.acts.flatMap((act, i) => {
      const prefix = 'act-' + (i + 1);
      return [
        prefix + '-structure',
        prefix + '-scene',
        prefix + '-flow',
        ...act.steps.flatMap((_, j) => moments.map((t) => prefix + '-shot-' + (j + 1) + '-' + t)),
      ];
    }),
  ];
}

// Called only on the file just compiled by this process, never on uploaded HTML.
export async function captureReview(file: string, report: Audit) {
  const html = await fs.readFile(file, 'utf8');
  const { spec } = parseBundleFromHtml(html);
  const dir = await fs.mkdtemp(file.slice(0, -5) + '.review-');
  const { chromium } = await import('playwright-core');
  let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
  let completed = false;
  const hashes: Record<string, string> = {};
  try {
    browser = await chromium.launch(chromeLaunchOptions(findChromeBin()));
    for (const [device, viewport] of Object.entries(screens)) {
      const page = await browser.newPage({ viewport, offline: true });
      page.setDefaultTimeout(6000);
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(err.message));
      await page.goto(pathToFileURL(path.resolve(file)).href);
      const shot = async (name: string) => {
        // The previous Next click can otherwise highlight a quiz option.
        await page.mouse.move(0, 0);
        const filename = device + '-' + name + '.png';
        const img = await page.screenshot({
          path: path.join(dir, filename),
          fullPage: true,
          animations: 'disabled',
        });
        hashes[filename] = digest(img);
      };
      for (const [i] of spec.guide!.steps.entries()) {
        await page.locator('.walk nav button').nth(i).click();
        await shot('guide-' + (i + 1));
      }
      await page.locator('.walk-buttons .begin').click();
      await page.locator('.answers').waitFor();
      await shot('quiz');
      await page.locator('.answers button').nth(spec.guide!.quiz.correct).click();
      await shot('answer');
      await page.locator('.walk-tabs button').nth(2).click();
      // The cards show every station's text at once, which is what the reviewer has to read.
      await page.locator('.atlas-view button').nth(1).click();
      for (const [i] of spec.acts.entries()) {
        if (spec.acts.length > 1) await page.locator('.atlas-tabs button').nth(i).click();
        await shot('act-' + (i + 1) + '-structure');
      }
      await page.locator('.walk-tabs button').nth(1).click();
      await shot('overview');
      const volume = page.locator('button.ov-volume[aria-pressed=true]');
      if (await volume.count()) await volume.click();
      await page.locator('.fs-primary-cta').click();
      await page.locator('.fs-app:not(.is-paused) .fs-play-btn').click();
      await page.locator('.fs-app.is-paused').waitFor();
      async function seek(value: number) {
        await page.locator('#fs-scrub').evaluate((el, v) => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v);
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }, value);
        await page.waitForFunction(
          (v) => Number(document.querySelector<HTMLInputElement>('#fs-scrub')?.value) === v,
          value,
        );
      }
      for (const [i, act] of spec.acts.entries()) {
        const prefix = 'act-' + (i + 1);
        await page.locator('.fs-act-tab').nth(i).click();
        await seek(0);
        const controls = page.locator('.fs-view-tools button');
        await controls.nth(0).click();
        await shot(prefix + '-scene');
        await controls.nth(1).click();
        await shot(prefix + '-flow');
        await controls.nth(0).click();
        for (const [j, step] of act.steps.entries()) {
          const button = page.locator('.fs-progress-segment').nth(j);
          await button.evaluate((el: HTMLElement) => el.click());
          await page.waitForFunction(
            (n) =>
              document
                .querySelectorAll('.fs-progress-segment')
                [n]?.classList.contains('is-current'),
            j,
          );
          for (const t of moments) {
            await seek(scrubValue(step.scene, t, 100));
            await shot(prefix + '-shot-' + (j + 1) + '-' + t);
          }
        }
      }
      if (errors.length) throw Error(errors.join('\n'));
      await page.close();
    }
    await fs.writeFile(
      path.join(dir, 'screens.json'),
      JSON.stringify({ htmlSha256: digest(html), hashes }, null, 2),
    );
    const output = path.join(dir, 'review.json');
    await fs.writeFile(output, JSON.stringify(reviewTemplate(html, spec, report), null, 2));
    completed = true;
    return output;
  } finally {
    await browser?.close().catch(() => {});
    if (!completed) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function checkReview(root: string, file: string, feedback: string) {
  const html = await fs.readFile(file, 'utf8');
  const { spec } = parseBundleFromHtml(html);
  const report = await audit(spec, root);
  const read = async (name: string) => JSON.parse(await fs.readFile(name, 'utf8'));
  verifyVerdict(html, spec, report, await read(feedback));
  const dir = path.dirname(feedback);
  const manifest = await read(path.join(dir, 'screens.json'));
  if (manifest.htmlSha256 !== digest(html)) throw Error('Stale screenshots');
  for (const device of Object.keys(screens)) {
    for (const view of views(spec)) {
      const name = device + '-' + view + '.png';
      const bytes = await fs.readFile(path.join(dir, name));
      if (manifest.hashes[name] !== digest(bytes)) throw Error('Screenshot changed: ' + name);
    }
  }
  console.log('PASS · Review evidence verified for ' + file);
}
