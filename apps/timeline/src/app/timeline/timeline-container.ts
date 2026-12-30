import { Container, OQLParseListener } from '@renwu/core';

// Only narrow the requests when equality is required by the entire expression.
// Core evaluates the original OQL, including lists, exclusions and OR branches.
function requiredProject(query: string): string {
  const listener = new OQLParseListener(query);
  if (listener.errors.length || /\b(?:OR|NOR)\b/i.test(query)) return '';
  for (const name of ['project', 'container']) {
    const atoms = listener.findAtomByName(name, 2);
    if (atoms.length !== 1) continue;
    const { start, stop } = atoms[0];
    const atom = query.slice(start, stop + 1);
    if (/^(?:project|container)\s*=\s*(?:"[^"]+"|[\w-]+)$/.test(atom)) {
      return listener.getValueInAtom(name, 2);
    }
  }
  return '';
}

export function resolveTimelineContainer(
  containers: Container[],
  routeContainerKey: string,
  query: string,
): Container | null {
  const key = requiredProject(query) || routeContainerKey;
  return containers.find((c) => c.key === key) || containers[0] || null;
}

export function resolveTimelineContainers(
  containers: Container[],
  routeContainerKey: string,
  query: string,
): Container[] {
  if (!query.trim()) {
    const current = resolveTimelineContainer(containers, routeContainerKey, '');
    return current ? [current] : [];
  }
  const key = requiredProject(query);
  const project = key && containers.find((c) => c.key === key);
  return project ? [project] : containers;
}
