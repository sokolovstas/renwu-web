import { of } from 'rxjs';
import { SelectModelFilter } from './filters.select';
import { MilestoneFormatter } from './format.service';

describe('Saved filters', () => {
  it('loads the blank option and saved queries through the select model', async () => {
    const item = { id: 'a', title: 'Mine', query_string: 'owner=me' };
    const unnamed = { hash: 'b', query_string: 'priority < 2' };
    const model = new SelectModelFilter({
      getSearchQueries: () => of([item, unnamed]),
    });
    await model.loadPage(0);
    expect(model.list.value.map((option) => option.label)).toEqual([
      '---',
      'Mine',
      'priority &lt; 2',
    ]);
    model.select(1);
    expect(model.getData()).toEqual(item);
    model.select(0);
    expect(model.getData()).toBeNull();
    model.searchString = 'PRIORITY';
    expect(await model.loadPage(0)).toMatchObject([{ id: null }, { id: 'b' }]);
    await model.setData(unnamed);
    expect(model.selected.value[0].id).toBe('b');
  });
});

describe('MilestoneFormatter', () => {
  it('groups the selected project first and accepts milestones without a project', () => {
    const formatter = new MilestoneFormatter();
    const list = [
      { id: 'a', title: 'First', key: 'A' },
      { id: 'b', title: 'Second', key: 'B', container: { id: 'x', key: 'X' } },
      { id: 'c', title: 'Third', key: 'C', container: { id: 'y', key: 'Y' } },
    ];
    const options = formatter.convertOption(list, { container: { id: 'x' } });
    expect(options.map((o) => o.label)).toEqual([
      'Second (X)',
      'First',
      'Third (Y)',
    ]);
    expect(formatter.convertOption(list).map((o) => o.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
    expect(formatter.getDataForSearch(options[1])).toBe('First First');
  });
});
