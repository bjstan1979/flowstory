// Graph helpers without a parser, so the player can use them without carrying one.

/** Tarjan's strongly connected components, iterative so deep graphs cannot overflow the stack. */
export function findCycles(nodes: string[], links: { from: string; to: string }[]): string[][] {
  const out = new Map<string, string[]>(nodes.map((n) => [n, []]));
  for (const l of links) if (l.from !== l.to) out.get(l.from)?.push(l.to);
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const onStack = new Set<string>();
  const result: string[][] = [];
  for (const root of nodes) {
    if (index.has(root)) continue;
    const work: { node: string; next: number }[] = [{ node: root, next: 0 }];
    while (work.length) {
      const frame = work[work.length - 1];
      const { node } = frame;
      if (!frame.next) {
        index.set(node, index.size);
        low.set(node, index.get(node)!);
        stack.push(node);
        onStack.add(node);
      }
      const child = out.get(node)![frame.next++];
      if (child !== undefined) {
        if (!index.has(child)) work.push({ node: child, next: 0 });
        else if (onStack.has(child)) low.set(node, Math.min(low.get(node)!, index.get(child)!));
        continue;
      }
      work.pop();
      const parent = work[work.length - 1]?.node;
      if (parent) low.set(parent, Math.min(low.get(parent)!, low.get(node)!));
      if (low.get(node) === index.get(node)) {
        const group: string[] = [];
        for (let n = ''; n !== node; ) {
          n = stack.pop()!;
          onStack.delete(n);
          group.push(n);
        }
        if (group.length > 1) result.push(group.reverse());
      }
    }
  }
  return result.sort((a, b) => b.length - a.length);
}

/** Every node reachable from `start`, with its distance in hops. */
export function reach(
  start: string,
  links: { from: string; to: string }[],
  direction: 'up' | 'down',
): Map<string, number> {
  const next = new Map<string, string[]>();
  for (const l of links) {
    const [a, b] = direction === 'down' ? [l.from, l.to] : [l.to, l.from];
    const neighbors = next.get(a);
    if (neighbors) neighbors.push(b);
    else next.set(a, [b]);
  }
  const seen = new Map<string, number>([[start, 0]]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++)
    for (const n of next.get(queue[i]) ?? [])
      if (!seen.has(n)) {
        seen.set(n, seen.get(queue[i])! + 1);
        queue.push(n);
      }
  seen.delete(start);
  return seen;
}
