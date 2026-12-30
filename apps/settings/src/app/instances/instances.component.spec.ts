import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RwSidebarService } from '@renwu/app-ui';
import { RwToastService } from '@renwu/components';
import { InstanceSettings, RwDataService, RwInstanceAccess } from '@renwu/core';
import { of, Subject, throwError } from 'rxjs';
import { InstancesComponent } from './instances.component';

const own: InstanceSettings = {
  id: 'home',
  company: 'Home',
  status: 'active',
  features: { ai: false, jira: true },
  revision: 1,
  created: '2026-01-01T00:00:00Z',
};
const other: InstanceSettings = {
  ...own,
  id: 'test',
  company: 'Another',
  revision: 0,
};

describe('InstancesComponent', () => {
  let fixture: ComponentFixture<InstancesComponent>;
  let view: InstancesComponent;
  let access: RwInstanceAccess;
  const data = { getInstances: jest.fn(), updateInstance: jest.fn() };
  const toast = { success: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    await TestBed.configureTestingModule({
      imports: [InstancesComponent],
      providers: [
        provideRouter([]),
        { provide: RwDataService, useValue: data },
        { provide: RwToastService, useValue: toast },
        { provide: RwSidebarService, useValue: { scrollToSidebar: jest.fn() } },
      ],
    }).compileComponents();
    access = TestBed.inject(RwInstanceAccess);
    data.getInstances.mockReturnValue(of([other, own]));
  });

  async function render(globalAdmin: boolean, instanceAdmin = false) {
    access.setCurrent({
      user: { id: 'u' },
      instance_id: 'home',
      is_instance_admin: instanceAdmin,
      is_global_admin: globalAdmin,
    });
    fixture = TestBed.createComponent(InstancesComponent);
    view = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('never loads data for an ordinary member', async () => {
    const el = await render(false);
    expect(data.getInstances).not.toHaveBeenCalled();
    expect(el.querySelector('article')).toBeNull();
  });

  it('renders only the current instance and no editor for the instance admin', async () => {
    const el = await render(false, true);
    expect(el.querySelectorAll('article')).toHaveLength(1);
    expect(el.querySelector('article h2').textContent).toBe('Home');
    expect(el.querySelector('.edit')).toBeNull();
    expect(el.querySelector('.toolbar')).toBeNull();
    view.edit(own);
    await view.save();
    expect(view.editing()).toBeNull();
    expect(data.updateInstance).not.toHaveBeenCalled();
  });

  it('pins the current instance and searches by ID or name', async () => {
    await render(true);
    expect(view.visible().map((item) => item.id)).toEqual(['home', 'test']);
    view.query.set('TEST');
    expect(view.visible()).toEqual([other]);
    view.query.set(' hom ');
    expect(view.visible()).toEqual([own]);
  });

  it('edits each switch independently and cancels without modifying a row', async () => {
    const el = await render(true);
    (el.querySelector('rw-button.edit') as HTMLElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelectorAll('.editor rw-checkbox')).toHaveLength(2);
    (el.querySelector('.editor rw-checkbox') as HTMLElement).click();
    expect(view.draft().features).toEqual({ ai: true, jira: true });
    view.cancel();
    fixture.detectChanges();
    expect(view.rows().find((row) => row.id === 'home').features.ai).toBe(
      false,
    );
    expect(el.querySelector('.editor')).toBeNull();
    expect(data.updateInstance).not.toHaveBeenCalled();
  });

  it('trims the name, validates the edit, and submits one request with the original revision', async () => {
    await render(true);
    view.edit(own);
    await view.save();
    view.patch({ company: ' я ' });
    await view.save();
    expect(data.updateInstance).not.toHaveBeenCalled();
    const response = new Subject<InstanceSettings>();
    data.updateInstance.mockReturnValue(response);
    view.patch({ company: ' Дома ', status: 'pending' });
    view.setFeature('jira', false);
    const first = view.save();
    await view.save();
    expect(data.updateInstance).toHaveBeenCalledTimes(1);
    expect(data.updateInstance).toHaveBeenCalledWith('home', {
      company: 'Дома',
      status: 'pending',
      revision: 1,
      features: { ai: false, jira: false },
    });
    response.next({
      ...own,
      company: 'Дома',
      revision: 2,
      status: 'pending',
      features: { ai: false, jira: false },
    });
    await first;
    expect(view.visible()[0].company).toBe('Дома');
    expect(view.visible()[0].revision).toBe(2);
    expect(view.editing()).toBeNull();
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it.each([409, 500])(
    'keeps the draft on failure %s and protects against stale writes',
    async (status) => {
      await render(true);
      data.updateInstance.mockReturnValue(throwError(() => ({ status })));
      view.edit(other);
      view.setFeature('ai', true);
      await view.save();
      expect(view.saveError()).toBeTruthy();
      expect(view.draft().features.ai).toBe(true);
      expect(view.visible()[1].features.ai).toBe(false);
      expect(toast.success).not.toHaveBeenCalled();
      if (status === 409) {
        await view.save();
        expect(data.updateInstance).toHaveBeenCalledTimes(1);
        await view.load();
        expect(view.draft()).toBeNull();
        expect(view.saveError()).toBe('');
      }
    },
  );

  it('drops the list and editor when instance access is revoked', async () => {
    const el = await render(true, true);
    data.getInstances.mockReturnValue(throwError(() => ({ status: 403 })));
    await view.load();
    fixture.detectChanges();
    expect(access.instances()).toBe(false);
    expect(el.querySelector('article')).toBeNull();
    expect(el.querySelector('.role')).toBeNull();
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('drops global data on 403 without losing the instance admin role or feature flags', async () => {
    const el = await render(true, true);
    access.applySettings(own);
    view.query.set('Another');
    view.edit(other);
    view.setFeature('ai', true);
    data.updateInstance.mockReturnValue(throwError(() => ({ status: 403 })));
    await view.save();
    fixture.detectChanges();
    expect(access.globalAdmin()).toBe(false);
    expect(access.instanceAdmin()).toBe(true);
    expect(access.jira()).toBe(true);
    expect(view.rows()).toEqual([own]);
    expect(view.draft()).toBeNull();
    expect(view.visible()).toEqual([own]);
    expect(el.querySelector('.edit')).toBeNull();
    expect(el.querySelector('article h2').textContent).toBe('Home');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('does not submit a draft or retain the list after losing global privileges', async () => {
    const el = await render(true);
    view.edit(other);
    view.setFeature('ai', true);
    access.setCurrent({
      user: { id: 'u' },
      instance_id: 'home',
      is_instance_admin: true,
    });
    await view.save();
    expect(data.updateInstance).not.toHaveBeenCalled();
    fixture.detectChanges();
    expect(view.draft()).toBeNull();
    expect(view.rows()).toEqual([own]);
    access.setCurrent({ user: { id: 'u' }, instance_id: 'home' });
    fixture.detectChanges();
    expect(view.visible()).toEqual([]);
    expect(view.rows()).toEqual([]);
    expect(el.querySelector('article')).toBeNull();
  });
});
