import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RwInstanceAccess, requireInstanceAccess } from './instance-access';

const session = { user: { id: 'me', is_admin: true }, instance_id: 'home' };
const active = {
  id: 'home',
  status: 'active' as const,
  features: { ai: true, jira: true },
  revision: 1,
  company: 'Home',
  created: '',
};

describe('Instance access', () => {
  let access: RwInstanceAccess;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    access = TestBed.inject(RwInstanceAccess);
  });

  it.each([
    [false, false],
    [true, false],
    [false, true],
    [true, true],
  ])('keeps AI=%s and Jira=%s independent', (ai, jira) => {
    access.setCurrent({ ...session, features: { ai, jira } });
    expect(access.ai()).toBe(ai);
    expect(access.jira()).toBe(jira);
    expect(access.instances()).toBe(false);
    expect(access.globalAdmin()).toBe(false);
    access.setCurrent({ user: session.user });
    expect(access.ai() || access.jira()).toBe(false);
  });

  it('separates instance and global administration independently of the user form', () => {
    access.setCurrent({ ...session, is_instance_admin: true });
    expect(access.instances()).toBe(true);
    expect(access.globalAdmin()).toBe(false);
    access.setCurrent({
      ...session,
      user: { id: 'me' },
      is_global_admin: true,
    });
    expect(access.instanceAdmin()).toBe(false);
    expect(access.globalAdmin()).toBe(true);
    expect(access.instances()).toBe(true);
    expect(access.ai() || access.jira()).toBe(false);
  });

  it('only applies effective switches for the current instance', () => {
    access.setCurrent(session);
    access.applySettings({ ...active, id: 'other' });
    expect(access.ai() || access.jira()).toBe(false);
    access.applySettings(active);
    expect(access.ai() && access.jira()).toBe(true);
    access.disable('jira');
    expect(access.jira()).toBe(false);
    expect(access.ai()).toBe(true);
    access.applySettings({ ...active, status: 'pending' });
    expect(access.ai() || access.jira()).toBe(false);
  });

  it.each(['ai', 'jira', 'instances'] as const)(
    'protects direct navigation to %s',
    (permission) => {
      const guard = requireInstanceAccess(permission, '/fallback');
      const canOpen = () =>
        TestBed.runInInjectionContext(() => guard(null, null));
      expect(canOpen()).toEqual(TestBed.inject(Router).parseUrl('/fallback'));
      access.setCurrent({
        ...session,
        features: active.features,
        is_instance_admin: true,
      });
      expect(canOpen()).toBe(true);
    },
  );
});
