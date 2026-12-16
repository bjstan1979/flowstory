import { expect, it } from 'vitest';
import { storyboard } from '../src/shared/storyboard';
import { importStory } from '../src/studio/project';

it('extracts functions, not source literals, comments or calls inside nested declarations', () => {
  const spec = storyboard([
    {
      name: 'reader.ts',
      source: `// function pretend() {}
export async function read(file:string){
  function ignored(){ writeFile("private") }
  const data=await readFile(file)
  return JSON.parse(data)
}
const shift=(x:number)=>x+1`,
    },
  ]);
  expect(spec.acts[0].stations.map((s) => s.metaphorTitle)).toEqual(['read', 'shift']);
  const a = spec.acts[0].steps[0].animation!;
  expect(a.beats.map((b) => b.action)).toEqual(['receive', 'retrieve', 'transform']);
  expect(a.beats[1].items).toContain('reader.ts · L4');
  expect(JSON.stringify(spec)).not.toContain('private');
  expect(importStory(JSON.stringify(spec)).spec).toEqual(spec);
  a.direction!.actors[0].x = -100;
  expect(() => importStory(JSON.stringify(spec))).toThrow();
});
it('samples multiple files and supports TSX, even without calls', () => {
  const spec = storyboard([
    { name: 'a.ts', source: Array.from({ length: 8 }, (_, i) => 'function f' + i + '(){}').join('\n') },
    { name: 'b.tsx', source: 'export const Card=()=> <div />' },
  ]);
  expect(spec.overview!.stages).toHaveLength(5);
  expect(spec.acts[0].stations[1].metaphorTitle).toBe('Card');
  expect(() => storyboard([{ name: 'a.js', source: 'const text="function fake() {}"' }])).toThrow();
});
