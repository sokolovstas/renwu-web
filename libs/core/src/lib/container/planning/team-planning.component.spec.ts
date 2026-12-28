import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, EMPTY, of } from 'rxjs';
import { RwDataService } from '../../data/data.service';
import { RwPolicyService } from '../../policy/policy.service';
import { RwContainerService } from '../container.service';
import type { TeamBalanceEntry } from '../team-balance.model';
import { TeamPlanningComponent } from './team-planning.component';

describe('team planning editor', () => {
  const membership = (id: string): TeamBalanceEntry => ({
    container: { id, key: id, title: id },
    periods: [],
    is_worker: true,
    reserve_shared: false,
    default_occupation: 40,
  });
  const rows = [membership('a'), membership('b')];
  const api = { getTeamBalance: jest.fn(), saveTeamBalance: jest.fn() };
  const permissions = { canEditUser: jest.fn(), canEditContainer: jest.fn() };
  const containers = {
    containersIDMap: new BehaviorSubject(
      new Map([
        [
          'a',
          {
            id: 'a',
            team: [{ user: { id: 'u' }, assignee_rules: { skills: ['go'] } }],
          },
        ],
      ]),
    ),
    updateContainers: jest.fn(),
  };
  beforeEach(() => {
    jest.resetAllMocks();
    api.getTeamBalance.mockReturnValue(of(rows));
    api.saveTeamBalance.mockReturnValue(of({ result: 'OK' }));
    permissions.canEditUser.mockReturnValue(of(true));
    permissions.canEditContainer.mockReturnValue(of(false));
    TestBed.configureTestingModule({
      imports: [TeamPlanningComponent],
      providers: [
        { provide: RwDataService, useValue: api },
        { provide: RwContainerService, useValue: containers },
        { provide: RwPolicyService, useValue: permissions },
      ],
    });
  });
  async function open() {
    const fixture = TestBed.createComponent(TeamPlanningComponent);
    fixture.componentRef.setInput('userId', 'u');
    fixture.componentRef.setInput('projectId', 'a');
    fixture.detectChanges();
    const editor = fixture.componentInstance;
    editor.expanded.set(true);
    await editor.load();
    fixture.detectChanges();
    return { editor, fixture };
  }
  it('saves all memberships, preserving the other project and assignment rules', async () => {
    const { editor, fixture } = await open();
    expect(
      fixture.nativeElement.querySelectorAll('input[type=number]'),
    ).toHaveLength(2);
    editor.rows[0].default_occupation = 30;
    await editor.save();
    expect(api.saveTeamBalance).toHaveBeenCalledWith('u', [
      { ...rows[0], default_occupation: 30 },
      rows[1],
    ]);
    expect(
      containers.updateContainers.mock.calls[0][0][0].team[0].assignee_rules
        .skills,
    ).toEqual(['go']);
    expect(editor.changed()).toBe(false);
  });
  it('can save a week twice after the server round-trips a zero override', async () => {
    const { editor } = await open();
    const week = '2027-01-04T00:00:00.000Z';
    editor.setPeriod(editor.rows[0], week, 0);
    await editor.save();
    expect(editor.state()).toBe('saved');
    api.getTeamBalance.mockReturnValue(
      of([
        {
          ...rows[0],
          periods: [
            {
              period_start: '2027-01-04T00:00:00Z',
              occupation: 0,
              title: '',
            },
          ],
        },
        rows[1],
      ]),
    );
    editor.setPeriod(editor.rows[0], week, 20);
    await editor.save();
    expect(editor.state()).toBe('saved');
    expect(api.saveTeamBalance).toHaveBeenCalledTimes(2);
  });

  it('does not drop a project added while editing', async () => {
    const { editor } = await open();
    editor.rows[0].default_occupation = 35;
    api.getTeamBalance.mockReturnValue(of([...rows, membership('c')]));
    await editor.save();
    expect(editor.state()).toBe('stale');
    expect(api.saveTeamBalance).not.toHaveBeenCalled();
  });
  it('prevents overbooking and keeps the draft after a failed request', async () => {
    const { editor } = await open();
    editor.rows[0].default_occupation = 65;
    await editor.save();
    expect(api.saveTeamBalance).not.toHaveBeenCalled();
    editor.rows[0].default_occupation = 55;
    api.saveTeamBalance.mockReturnValue(EMPTY);
    await editor.save();
    expect(editor.state()).toBe('failed');
    expect(editor.changed()).toBe(true);
  });
  it('checks edit rights before loading the balance', async () => {
    permissions.canEditUser.mockReturnValue(of(false));
    const { editor } = await open();
    expect(editor.state()).toBe('denied');
    expect(api.getTeamBalance).not.toHaveBeenCalled();
  });
});
