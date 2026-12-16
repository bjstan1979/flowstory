import { detectSpecLang } from './language';
import type { ExplainerBundle } from '../schema/explainer';
export const DATA_SCRIPT_PLACEHOLDER =
  '<script id="flowstory-data" type="application/json">__FLOWSTORY_DATA__</script>';

export function escapeJsonForHtml(value: unknown) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
export function playerHtml(template: string, bundle: ExplainerBundle) {
  if (!template.includes(DATA_SCRIPT_PLACEHOLDER)) throw new Error('播放器模板缺少数据入口');
  return template
    .replace(
      '<html lang="zh-CN">',
      detectSpecLang(bundle.spec) === 'en' ? '<html lang="en">' : '<html lang="zh-CN">',
    )
    .replace(
      DATA_SCRIPT_PLACEHOLDER,
      () =>
        '<script id="flowstory-data" type="application/json">' +
        escapeJsonForHtml(bundle) +
        '</script>',
    );
}
