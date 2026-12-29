import { TestBed } from '@angular/core/testing';
import { RW_SELECT_MODELS } from '@renwu/components';
import { RwPolicyService } from '@renwu/core';
import { of } from 'rxjs';
import { TeamComponent } from './team.component';

describe('TeamComponent', () => {
  it('opens planning from a member row above the chart and keeps removal separate', () => {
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
    const row = page.querySelector<HTMLButtonElement>('.member-toggle');
    expect(page.querySelector('.member, renwu-projects-participation')).toBe(
      row.parentElement,
    );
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
