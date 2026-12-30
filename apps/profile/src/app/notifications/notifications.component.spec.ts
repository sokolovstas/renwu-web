import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RwWebPushService } from '@renwu/messaging';
import { RwDataService, RwSettingsService } from '@renwu/core';
import { RwToastService } from '@renwu/components';
import { of, EMPTY } from 'rxjs';
import { NotificationsComponent } from './notifications.component';

describe('NotificationsComponent', () => {
  let component: NotificationsComponent;
  let fixture: ComponentFixture<NotificationsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotificationsComponent],
      providers: [
        { provide: RwWebPushService, useValue: { permission: 'denied' } },
        { provide: RwToastService, useValue: { success: jest.fn() } },
        {
          provide: RwDataService,
          useValue: {
            getUserSettings: () =>
              of({
                profile: { theme: 'dark' },
                notifications: { channels: {} },
              }),
            saveUserSettings: jest.fn((_, value) => of(value)),
          },
        },
      ],
    })
      .overrideComponent(NotificationsComponent, {
        set: { template: '', imports: [] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(NotificationsComponent);
    component = fixture.componentInstance;
  });

  it('tracks partial groups and never duplicates channels', async () => {
    const keys = component.groups[0].keys;
    component.setCheckbox(keys, 'email', false);
    expect(component.groupState(keys, 'email')).toBe('none');
    component.setCheckbox([keys[0]], 'email', true);
    expect(component.groupState(keys, 'email')).toBe('some');
    component.setCheckbox(keys, 'email', true);
    expect(component.groupState(keys, 'email')).toBe('all');
    await component.save();
    const settings = TestBed.inject(RwSettingsService);
    expect(
      settings.notifications.channels[keys[0]].filter((v) => v === 'email'),
    ).toHaveLength(1);
    expect(TestBed.inject(RwDataService).saveUserSettings).toHaveBeenCalledWith(
      '',
      expect.objectContaining({ profile: { theme: 'dark' } }),
    );
    expect(component.dirty()).toBe(false);
  });

  it('retains a failed draft without mutating saved preferences', async () => {
    const data = TestBed.inject(RwDataService);
    jest.spyOn(data, 'saveUserSettings').mockReturnValue(EMPTY);
    component.setCheckbox(['messages'], 'push', false);
    await component.save();
    expect(component.dirty()).toBe(true);
    expect(component.saving()).toBe(false);
    expect(component.error()).toBeTruthy();
    expect(
      TestBed.inject(RwSettingsService).notifications.channels.messages,
    ).toContain('push');
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
