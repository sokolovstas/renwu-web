import { TestBed } from '@angular/core/testing';
import { EMPTY, of } from 'rxjs';
import { RwDataService } from '../data/data.service';
import { initSelectorModels } from '../providers';

describe('Task option scopes', () => {
  const data = {
    getMilestones: jest.fn(),
    getIssueTransitions: jest.fn(),
    getUsers: jest.fn(),
    getDictionaryOptions: jest.fn(),
  };
  beforeEach(() => {
    jest.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [{ provide: RwDataService, useValue: data }],
    });
  });
  it('fetches transitions only for a saved issue and filters malformed or unrelated options', async () => {
    const model = TestBed.runInInjectionContext(
      initSelectorModels()['Transition'],
    );
    model.setScope('new');
    expect(await model.loadPage(0)).toEqual([]);
    expect(data.getIssueTransitions).not.toHaveBeenCalled();
    model.setScope('id');
    data.getIssueTransitions.mockReturnValue(
      of([
        { to: null },
        { to: { id: 'a', label: 'Resolved' }, label: 'Done' },
        { to: { id: 'b', label: 'Closed' } },
      ]),
    );
    model.search('DONE');
    await model.loadPage(0);
    expect(data.getIssueTransitions).toHaveBeenCalledWith('id');
    expect(data.getIssueTransitions).toHaveBeenCalledTimes(1);
    expect(model.list.value[0].optionText).toBe('Done → Resolved');
    model.select(0);
    expect(model.getData()).toMatchObject({ label: 'Resolved' });
    expect(model.list.value.map((option) => option.id)).toEqual(['a']);
  });
  it('retries an unavailable transition list in the same open picker', async () => {
    const model = TestBed.runInInjectionContext(
      initSelectorModels()['Transition'],
    );
    model.setScope('id');
    data.getIssueTransitions
      .mockReturnValueOnce(EMPTY)
      .mockReturnValueOnce(of([{ to: { id: 'done', label: 'Done' } }]));
    await model.loadPage(0);
    expect(model.failed.value).toBe(true);
    expect(await model.loadPage(0)).toMatchObject([{ id: 'done' }]);
    expect(model.failed.value).toBe(false);
    expect(data.getIssueTransitions).toHaveBeenCalledTimes(2);
  });
  it('refreshes the directory on reopen and searches it case insensitively', async () => {
    const model = TestBed.runInInjectionContext(
      initSelectorModels()['Assignee'],
    );
    data.getUsers
      .mockReturnValueOnce(of([{ id: 'a', full_name: 'Анна Петрова' }]))
      .mockReturnValueOnce(of([{ id: 'b', full_name: 'Ольга' }]));
    model.show();
    model.search('ПЕТР');
    expect(await model.loadPage(0)).toMatchObject([{ id: 'a' }]);
    expect(data.getUsers).toHaveBeenCalledTimes(1);
    model.show();
    expect(await model.loadPage(0)).toMatchObject([{ id: 'b' }]);
    expect(data.getUsers).toHaveBeenCalledTimes(2);
  });
  it('loads recent issues for an empty query, then requests the next page', async () => {
    const model = TestBed.runInInjectionContext(initSelectorModels()['Issue']);
    data.getDictionaryOptions
      .mockReturnValueOnce(
        of({ results: [{ id: 'one', key: 'P-1' }], next: true }),
      )
      .mockReturnValueOnce(of({ results: [{ id: 'two', key: 'P-2' }] }));
    await model.loadPage(0);
    expect(model.haveNext.value).toBe(true);
    await model.loadPage(1);
    expect(data.getDictionaryOptions).toHaveBeenLastCalledWith(
      'issue/options',
      '',
      { q: '' },
      1,
    );
    expect(model.haveNext.value).toBe(false);
    expect(model.list.value.map((i) => i.id)).toEqual(['one', 'two']);
  });

  it('scopes milestones to the project without losing short milestone references', async () => {
    const model = TestBed.runInInjectionContext(
      initSelectorModels()['Milestone'],
    );
    data.getMilestones.mockReturnValue(
      of([
        { id: 'a', title: 'A' },
        { id: 'b', title: 'B', container: { id: 'p2' } },
        { id: 'c', title: 'C', container: { id: 'p' } },
      ]),
    );
    model.setScope('p');
    expect((await model.loadPage(0)).map((option) => option.label)).toEqual([
      'A',
      'C',
    ]);
    expect(data.getMilestones).toHaveBeenCalledWith('p');
  });
});
