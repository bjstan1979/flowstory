import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

// Run after compiling examples/nanogpt.json to dist/nanogpt-with-source.html.
const filename = resolve(process.argv[2] ?? 'dist/nanogpt-with-source.html');
const raw = readFileSync(filename, 'utf8');
const { spec } = JSON.parse(
  raw.match(/<script id="flowstory-data" type="application\/json">([\s\S]*?)<\/script>/)[1],
);
const station = spec.acts.flatMap((act) => act.stations).find((item) => item.id === 'creativity_dial');
const ref = station.sourceRefs[0];
const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
try {
  for (const width of [1280, 390]) {
    const context = await browser.newContext({ offline: true, viewport: { width, height: 820 } });
    const p = await context.newPage();
    const errors = [];
    p.on('pageerror', (error) => errors.push(error.message));
    await p.goto(pathToFileURL(filename).href + '?lang=en');
    await p.getByRole('button', { name: 'Set the odds', exact: true }).click();
    await p.getByRole('button', { name: 'Inspect "Creativity dial" internals', exact: true }).click();
    const detail = p.getByRole('complementary', { name: /Creativity dial/ });
    assert.equal(await detail.getByRole('heading', { name: 'Creativity dial' }).count(), 1);
    assert.equal(await detail.getByLabel('Source excerpt: model.py').count(), 0);
    await detail.getByRole('button', { name: 'View Source References' }).click();
    assert.equal(await detail.getByRole('button', { name: 'Hide Source References' }).count(), 1);
    const code = detail.getByLabel('Source excerpt: model.py');
    assert.equal(await code.textContent(), ref.excerpt.code);
    assert.ok(await code.isVisible());
    assert.ok((await detail.innerText()).includes(ref.excerpt.revision));
    assert.match(await detail.innerText(), /higher chance is not a guarantee/);
    await detail.getByText('Attribution and license', { exact: true }).click();
    assert.match(await detail.innerText(), /Copyright \(c\) 2022 Andrej Karpathy/);
    await detail.getByRole('button', { name: 'Close station detail', exact: true }).click();

    // A pre-existing reference-only station still opens and doesn't imply inclusion.
    await p.getByRole('button', { name: 'Overview', exact: true }).click();
    await p.getByRole('button', { name: 'Label the text', exact: true }).click();
    await p.getByRole('button', { name: 'Inspect "Text labels" internals', exact: true }).click();
    const legacy = p.getByRole('complementary', { name: /Text labels/ });
    await legacy.getByRole('button', { name: 'View Source References' }).click();
    assert.match(await legacy.innerText(), /Reference only/);
    assert.equal(await legacy.locator('.fs-source-excerpt').count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({ width, lang: 'en', offline: true, revision: ref.excerpt.revision, legacyReferenceOnly: true }),
    );
    await context.close();
  }

  // Verify Chinese UI labels for excerpts and reference-only fallback.
  const zhContext = await browser.newContext({ offline: true, viewport: { width: 1280, height: 820 } });
  const zhPage = await zhContext.newPage();
  const zhErrors = [];
  zhPage.on('pageerror', (error) => zhErrors.push(error.message));
  await zhPage.goto(pathToFileURL(filename).href + '?lang=zh');
  await zhPage.getByRole('button', { name: 'Set the odds', exact: true }).click();
  await zhPage.getByRole('button', { name: '看「Creativity dial」的内部原理', exact: true }).click();
  const zhDetail = zhPage.getByRole('complementary', { name: /Creativity dial/ });
  await zhDetail.getByRole('button', { name: '查看源码出处' }).click();
  assert.equal(await zhDetail.getByRole('button', { name: '收起源码出处' }).count(), 1);
  const zhCode = zhDetail.getByLabel('源码摘录：model.py');
  assert.equal(await zhCode.textContent(), ref.excerpt.code);
  assert.ok(await zhCode.isVisible());
  await zhDetail.getByText('署名与许可', { exact: true }).click();
  assert.match(await zhDetail.innerText(), /Copyright \(c\) 2022 Andrej Karpathy/);
  await zhDetail.getByRole('button', { name: '关闭站点详情', exact: true }).click();

  await zhPage.getByRole('button', { name: '首页概览', exact: true }).click();
  await zhPage.getByRole('button', { name: 'Label the text', exact: true }).click();
  await zhPage.getByRole('button', { name: '看「Text labels」的内部原理', exact: true }).click();
  const zhLegacy = zhPage.getByRole('complementary', { name: /Text labels/ });
  await zhLegacy.getByRole('button', { name: '查看源码出处' }).click();
  assert.match(await zhLegacy.innerText(), /此条只有定位信息，未随故事附上源码。/);
  assert.equal(await zhLegacy.locator('.fs-source-excerpt').count(), 0);
  assert.deepEqual(zhErrors, []);
  console.log(
    JSON.stringify({ width: 1280, lang: 'zh', offline: true, revision: ref.excerpt.revision, legacyReferenceOnly: true }),
  );
  await zhContext.close();
} finally {
  await browser.close();
}
