import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { RW_SELECT_MODELS, RwSelectComponent } from '@renwu/components';
import { By } from '@angular/platform-browser';
import { initSelectorModels } from '../../providers';
import { RwDataService } from '../../data/data.service';
import { RwPolicyService } from '../../policy/policy.service';
import { RwContainerService } from '../container.service';
import { WorkbotRulesComponent } from './workbot-rules.component';

describe('Workbot rules', () => {
  const member = {
    user: { id: 'u' },
    worker: true,
    assignee_rules: { skills: ['go'], statuses: null as null },
  };
  const project = { id: 'c', team: [member] };
  const api = { getContainer: jest.fn(), saveContainer: jest.fn() };
  const cache = { updateContainers: jest.fn() };
  beforeEach(() => {
    jest.resetAllMocks();
    api.getContainer.mockReturnValue(of(project));
    api.saveContainer.mockImplementation((_, data) => of(data));
    TestBed.configureTestingModule({
      imports: [WorkbotRulesComponent],
      providers: [
        { provide: RwDataService, useValue: api },
        { provide: RwContainerService, useValue: cache },
        {
          provide: RwPolicyService,
          useValue: { canEditContainer: () => of(true) },
        },
        { provide: RW_SELECT_MODELS, useFactory: initSelectorModels },
      ],
    });
  });
  async function open() {
    const fixture = TestBed.createComponent(WorkbotRulesComponent);
    for (const [key, value] of Object.entries({
      userId: 'u',
      projectId: 'c',
      projectKey: 'VO',
    }))
      fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    const editor = fixture.componentInstance;
    editor.expanded.set(true);
    await editor.load();
    fixture.detectChanges();
    expect(editor.state()).toBe('ready');
    return { editor, fixture };
  }
  it('uses five multi-selects, including a string skill list', async () => {
    const { fixture, editor } = await open();
    const selects = fixture.debugElement
      .queryAll(By.directive(RwSelectComponent))
      .map((d) => d.componentInstance.model);
    expect(selects).toHaveLength(5);
    expect(selects.every((m) => m.many)).toBe(true);
    await selects[0].setData(['go', 'php']);
    expect(selects[0].getData()).toEqual(['go', 'php']);
    expect(editor.draft.statuses).toEqual([]);
  });
  it('merges only the requested rules into the latest project snapshot', async () => {
    const { editor } = await open();
    editor.draft.skills.push('php');
    editor.draft.labels.push('pilot');
    const current = {
      ...project,
      title: 'new',
      team: [{ ...member, reserve_shared: true }, { user: { id: 'other' } }],
    };
    api.getContainer.mockReturnValue(of(current));
    await editor.save();
    expect(editor.state()).toBe('saved');
    expect(api.saveContainer).toHaveBeenCalledWith('c', {
      ...current,
      team: [
        {
          ...current.team[0],
          assignee_rules: {
            skills: ['go', 'php'],
            labels: ['pilot'],
            statuses: [],
            types: [],
            priorities: [],
          },
        },
        current.team[1],
      ],
    });
    expect(member.assignee_rules.skills).toEqual(['go']);
    expect(cache.updateContainers).toHaveBeenCalled();
  });
  it('refuses a stale update when someone else changed this member', async () => {
    const { editor } = await open();
    editor.draft.skills = [];
    api.getContainer.mockReturnValue(
      of({
        ...project,
        team: [{ ...member, assignee_rules: { skills: ['js'] } }],
      }),
    );
    await editor.save();
    expect(api.saveContainer).not.toHaveBeenCalled();
    expect(editor.state()).toBe('stale');
  });
});
