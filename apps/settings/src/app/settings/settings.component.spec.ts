import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RW_CORE_SETTINGS, RwInstanceAccess } from '@renwu/core';
import { SettingsComponent } from './settings.component';

describe('SettingsComponent', () => {
  let fixture: ComponentFixture<SettingsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SettingsComponent],
      providers: [
        provideRouter([]),
        { provide: RW_CORE_SETTINGS, useValue: { siteBillingUrl: '' } },
      ],
    })
      .overrideComponent(SettingsComponent, {
        set: { template: '', imports: [] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(SettingsComponent);
  });

  it.each([[false, false], [true, false], [false, true], [true, true]])(
    'shows only enabled integrations when AI=%s and Jira=%s',
    (ai, jira) => {
      const access = TestBed.inject(RwInstanceAccess);
      access.setCurrent({ user: { id: 'me' }, instance_id: 'a', features: { ai, jira } });
      const links = fixture.componentInstance.links().map((item) => item.route);
      expect(links.includes('ai')).toBe(ai);
      expect(links.includes('jira')).toBe(jira);
    },
  );

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });
});
