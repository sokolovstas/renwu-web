import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { RwDataService } from '../data/data.service';
import { initSelectorModels } from '../providers';

describe('Task option scopes', () => {
  const data = { getMilestones: jest.fn(), getIssueTransitions: jest.fn() };
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: RwDataService, useValue: data }],
    });
  });
  it('fetches transitions only for a saved issue and filters malformed or unrelated options', async () => {
    const model = TestBed.runInInjectionContext(
      initSelectorModels().Transition,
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
  it('scopes milestones to the project without losing short milestone references', async () => {
    const model = TestBed.runInInjectionContext(initSelectorModels().Milestone);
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
