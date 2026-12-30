import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { RwToastService } from '@renwu/components';
import {
  CheckUserValidator,
  RW_CORE_SETTINGS,
  RwDataService,
  RwInstanceAccess,
  RwUserService,
  User,
  StateService,
} from '@renwu/core';
import { EMPTY, of } from 'rxjs';
import { UserComponent } from './user.component';

describe('UserComponent', () => {
  let fixture: ComponentFixture<UserComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserComponent],
      providers: [
        provideRouter([]),
        { provide: RW_CORE_SETTINGS, useValue: { siteBillingUrl: '' } },
        { provide: RwToastService, useValue: { error: jest.fn() } },
        { provide: StateService, useValue: {} },
        {
          provide: RwDataService,
          useValue: {
            getUser: jest.fn().mockReturnValue(
              of({
                id: '1',
                username: 'test',
                email: '',
                full_name: '',
              }),
            ),
          },
        },
        {
          provide: RwUserService,
          useValue: { saveUser: jest.fn().mockReturnValue(of({})) },
        },
        {
          provide: CheckUserValidator,
          useValue: { validate: () => Promise.resolve(null) },
        },
        {
          provide: TranslocoService,
          useValue: { translate: (k: string) => k },
        },
      ],
    })
      .overrideComponent(UserComponent, {
        set: { template: '', imports: [] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(UserComponent);
  });

  it('does not request profile links without Jira access', async () => {
    const data = TestBed.inject(RwDataService);
    data.jiraGetUserEmail = jest.fn();
    await fixture.componentInstance.loadJiraEmail('u2');
    expect(data.jiraGetUserEmail).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    'only updates Jira when the field was edited: %s',
    async (edit) => {
      const view = fixture.componentInstance;
      const data = TestBed.inject(RwDataService);
      const u = {
        id: 'u2',
        username: 'test',
        settings: {
          profile: { language: 'en', timeline: { grouping: 'team' } },
          notifications: { channels: { messages: ['push'] } },
        },
      } as User;
      data.getUser = jest.fn().mockReturnValue(of(u));
      data.jiraGetUserEmail = jest
        .fn()
        .mockReturnValue(edit ? of({ jira_email: 'old' }) : EMPTY);
      data.jiraSaveUserEmail = jest.fn().mockReturnValue(of({}));
      view.userService.saveUser = jest.fn().mockReturnValue(of(u));
      view.userService.getId = jest.fn().mockReturnValue('u1');
      view.toastService.success = jest.fn();
      view.currentUser = u;
      view.userForm.patchValue({
        id: u.id,
        username: u.username,
        settings: u.settings,
      });
      TestBed.inject(RwInstanceAccess).setCurrent({
        user: { id: 'admin' }, instance_id: 'a', features: { jira: true },
      });
      await view.loadJiraEmail('u2');
      expect(view.jiraFailed()).toBe(!edit);
      if (edit) {
        view.userForm.controls.jira_email.setValue(' changed ');
        view.userForm.controls.jira_email.markAsDirty();
      }
      view.toggleWorkHour('10');
      await view.saveUser();
      expect(view.userService.saveUser).toHaveBeenCalledWith(
        'u2',
        expect.objectContaining({
          work_hours: { '10': {} },
          settings: expect.objectContaining({
            profile: u.settings.profile,
            notifications: u.settings.notifications,
          }),
        }),
      );
      expect(data.jiraSaveUserEmail).toHaveBeenCalledTimes(edit ? 1 : 0);
      if (edit)
        expect(data.jiraSaveUserEmail).toHaveBeenCalledWith('u2', {
          jira_email: 'changed',
        });
      expect(view.error()).toBe('');
    },
  );
});
