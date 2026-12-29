import { TestBed } from '@angular/core/testing';
import { RW_SELECT_MODELS } from '@renwu/components';
import { RwPolicyService } from '@renwu/core';
import { of } from 'rxjs';
import { TeamComponent } from './team.component';

describe('TeamComponent', () => {
  function setup() {
    TestBed.configureTestingModule({
      imports: [TeamComponent],
      providers: [
        { provide: RW_SELECT_MODELS, useValue: {} },
        {
          provide: RwPolicyService,
          useValue: {
            canEditUser: () => of(false),
            canEditContainer: () => of(false),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(TeamComponent);
    const component = fixture.componentInstance;
    const user = { id: 'a', username: 'ada', full_name: 'Ada' };
    component.currentProject.next({
      id: 'project',
      key: 'P',
      title: 'Project',
      team: [{ user }],
      admins: [],
      managers: [],
    });
    const remove = jest.spyOn(component, 'confirmRemove').mockResolvedValue();
    fixture.detectChanges();

    const page = fixture.nativeElement as HTMLElement;
    return { fixture, page, remove, user };
  }

  it('keeps the open member editor while switching to allocations and back', () => {
    const { fixture, page } = setup();
    const members = page.querySelector<HTMLButtonElement>('#members-tab');
    const allocations =
      page.querySelector<HTMLButtonElement>('#allocations-tab');
    const list = page.querySelector<HTMLElement>('#members-panel');
    const chart = page.querySelector<HTMLElement>('#allocations-panel');
    expect(members.getAttribute('aria-selected')).toBe('true');
    expect(list.hidden).toBe(false);
    expect(chart.hidden).toBe(true);
    expect(list.querySelector('renwu-projects-participation')).toBeNull();
    page.querySelector<HTMLButtonElement>('.member-toggle').click();
    fixture.detectChanges();
    const editor = list.querySelector('renwu-team-planning section');
    expect(editor).toBeTruthy();
    allocations.click();
    fixture.detectChanges();
    expect(allocations.getAttribute('aria-selected')).toBe('true');
    expect(list.hidden).toBe(true);
    expect(chart.hidden).toBe(false);
    expect(chart.querySelector('renwu-projects-participation')).toBeTruthy();
    allocations.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }),
    );
    fixture.detectChanges();
    expect(list.hidden).toBe(false);
    expect(chart.hidden).toBe(true);
    expect(list.querySelector('renwu-team-planning section')).toBe(editor);
  });

  it('opens planning from a member row and keeps removal separate', () => {
    const { fixture, page, remove, user } = setup();
    const row = page.querySelector<HTMLButtonElement>('.member-toggle');
    expect(page.querySelector('renwu-team-planning .trigger')).toBeNull();
    expect(row.getAttribute('aria-expanded')).toBe('false');
    row
      .querySelector('renwu-avatar')
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect(page.querySelector('renwu-team-planning section')).toBeTruthy();
    row.click();
    fixture.detectChanges();
    expect(page.querySelector('renwu-team-planning section')).toBeNull();
    expect(remove).not.toHaveBeenCalled();
    page.querySelector<HTMLButtonElement>('.remove').click();
    fixture.detectChanges();
    expect(remove).toHaveBeenCalledWith(user);
    expect(row.getAttribute('aria-expanded')).toBe('false');
  });
});
