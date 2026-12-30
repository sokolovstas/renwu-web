import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RwDataService, RwUserService, User } from '@renwu/core';
import { EMPTY, of } from 'rxjs';
import { SettingsComponent } from './settings.component';

describe('SettingsComponent', () => {
  let component: SettingsComponent;
  let fixture: ComponentFixture<SettingsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SettingsComponent],
    })
      .overrideComponent(SettingsComponent, {
        set: { template: '', imports: [] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(SettingsComponent);
    component = fixture.componentInstance;
  });

  it('keeps unrelated preferences and sends each option independently', async () => {
    const data = TestBed.inject(RwDataService);
    const users = TestBed.inject(RwUserService);
    const user = {
      id: 'u',
      full_name: 'Test User',
      settings: {
        profile: {
          relative_dates: true,
          send_with_modifier_key: false,
          timeline: { grouping: 'team' },
        },
        notifications: { channels: { messages: ['email'] } },
      },
    } as User;
    users.currentUser.next(user);
    component.userService.currentUserKey.next('me');
    const sub = component.currentUser.subscribe();
    const fresh = {
      ...user,
      avatar_id: 'new',
      settings: {
        ...user.settings,
        profile: {
          ...user.settings.profile,
          labs: { global_milestones: true },
        },
      },
    };
    data.getCurrentUser = jest.fn().mockReturnValue(of({ user: fresh }));
    users.saveUser = jest.fn().mockReturnValue(EMPTY);
    component.userForm.controls.settings.controls.profile.controls.send_with_modifier_key.setValue(
      true,
    );
    component.userForm.markAsDirty();
    await component.saveUser();
    expect(users.saveUser).toHaveBeenCalledWith(
      'u',
      expect.objectContaining({
        avatar_id: 'new',
        settings: expect.objectContaining({
          notifications: user.settings.notifications,
          profile: expect.objectContaining({
            ...fresh.settings.profile,
            send_with_modifier_key: true,
            relative_dates: true,
          }),
        }),
      }),
    );
    expect(component.saving()).toBe(false);
    expect(component.error()).toBe(true);
    expect(component.userForm.dirty).toBe(true);
    sub.unsubscribe();
  });
});
