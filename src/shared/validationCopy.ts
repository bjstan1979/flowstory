import type { Lang } from './language';

// Keep field paths, IDs and author-provided values intact.
const messages: [string, string][] = [
  ['关键帧时间必须递增', 'Keyframe times must increase'],
  [
    '自定义舞台不能同时指定 visual 或 direction',
    'A custom stage cannot also use visual or direction',
  ],
  ['仅 polygon 需要提供归一化顶点', 'Only polygons require normalized points'],
  ['对象名称重复 ', 'Duplicate object ID '],
  ['未找到对象 ', 'Unknown object '],
  ['找不到站点 ', 'Unknown station '],
  [
    '路径需连接两个不同对象且开始时间早于结束时间',
    'Connect two different objects and start before the end time',
  ],
  ['必填项', 'Required'],

  ['请填写有效内容', 'Invalid input'],
  [
    '动画和 sequence 场景必须同时提供',
    'A sequence scene and its animation must be provided together.',
  ],
  ['请为动画指定站点或连线', 'A sequence needs a station or edge target.'],
  [
    '请将 pack_html 站点特写与从该站出发的 open_html 连线配对',
    'Pair a pack_html zoom_station with an open_html edge from that station.',
  ],
  ['源码摘录不能为空', 'Excerpt must contain code'],
];
export function validationCopy(message: string, lang: Lang) {
  for (const [zh, en] of messages) {
    const [from, to] = lang === 'en' ? [zh, en] : [en, zh];
    if (message.startsWith(from)) return to + message.slice(from.length);
  }
  if (lang === 'en') return message;
  return message
    .replace(
      /^Invalid enum value[.] Expected (.*), received (.*)/,
      '请选择 $1 中的一项，当前值为 $2',
    )
    .replace(/^Invalid literal value, expected /, '需要填写 ')
    .replace(/^Unrecognized key\(s\) in object: /, '无法识别的字段 ')
    .replace(/^Array must contain exactly (\d+) element\(s\)/, '需要 $1 项')
    .replace(/^Array must contain at least (\d+) element\(s\)/, '至少 $1 项')
    .replace(/^Array must contain at most (\d+) element\(s\)/, '最多 $1 项')
    .replace(/^String must contain at least (\d+) character\(s\)/, '至少输入 $1 个字符')
    .replace(/^String must contain at most (\d+) character\(s\)/, '最多输入 $1 个字符')
    .replace(/^Number must be greater than or equal to /, '数值不能小于 ')
    .replace(/^Number must be less than or equal to /, '数值不能大于 ')
    .replace(/^Expected (.*), received (.*)/, '需要 $1，实际为 $2')
    .replace(/^Duplicate (.*) id /, '重复的 $1 编号 ')
    .replace(/^Unknown overview target /, '找不到概览目标 ')
    .replace(/^(\w+) requires (\w+) focus/, '$1 需要 $2 焦点')
    .replace(/^(Step|Edge|Station) (.*) references unknown (.*)/, '$2 引用了不存在的 $3')
    .replace(/^Step (.*) with focus (.*) requires (.*)/, '步骤 $1 的焦点 $2 需要 $3');
}
