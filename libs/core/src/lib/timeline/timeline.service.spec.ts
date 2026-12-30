import { TimelineService } from './timeline.service';
import { Issue } from '../issue/issue.model';

function issue(id: string, links?: Issue['links']): Issue {
  return { id, key: id, links } as Issue;
}

describe('TimelineService.parseLinks', () => {
  const service = new TimelineService();

  it('dedupes the same prev/next edge when an issue appears twice in the tree', () => {
    const a = issue('a', {
      parent: [],
      related: [],
      prev_issue: [],
      next_issue: [
        { id: 'b', key: 'b', title: 'B', have_childs: false } as never,
      ],
    });
    const b = issue('b');
    const map = { a, b };

    const links = service.parseLinks(
      [
        { ...a, childs: [] },
        { ...a, childs: [] },
      ],
      map,
    );

    const keys = links.map((l) => `${l.issue.id}-${l.link.id}-${l.type}`);
    expect(keys).toEqual(['a-b-before']);
  });
  it('combines inverse references but keeps distinct directed edges and visits children', () => {
    const a = issue('a'),
      b = issue('b'),
      c = issue('c');
    const nodeA = {
      ...a,
      links: { next_issue: [b] },
      childs: [{ ...c, links: { prev_issue: [b] } }],
    } as Issue;
    const nodeB = {
      ...b,
      links: { prev_issue: [a], next_issue: [a, c, issue('missing')] },
    } as Issue;
    const links = service.parseLinks([nodeA, nodeB], { a, b, c });
    expect(links.map((l) => [l.issue.id, l.link.id, l.type])).toEqual([
      ['a', 'b', 'before'],
      ['c', 'b', 'after'],
      ['b', 'a', 'before'],
    ]);
  });
});
