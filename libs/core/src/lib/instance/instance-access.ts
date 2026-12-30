import { Injectable, computed, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import type { Instance } from '../data/site.model';
import type { CurrentUser } from '../user/user.model';

export interface InstanceFeatures {
  ai: boolean;
  jira: boolean;
}

export interface InstanceSettings extends Instance {
  status: 'active' | 'pending';
  features: InstanceFeatures;
  revision: number;
  created: string;
}

export type InstanceEdit = Pick<
  InstanceSettings,
  'company' | 'status' | 'features' | 'revision'
>;

type Permission = keyof InstanceFeatures | 'instances';

function features(flags?: Partial<InstanceFeatures>): InstanceFeatures {
  return { ai: flags?.ai === true, jira: flags?.jira === true };
}

/** Keep capabilities separate from editable profiles and cached user lists. */
@Injectable({ providedIn: 'root' })
export class RwInstanceAccess {
  private readonly session = signal({
    id: '',
    globalAdmin: false,
    instanceAdmin: false,
    flags: features(),
  });
  readonly instanceId = computed(() => this.session().id);
  readonly globalAdmin = computed(() => this.session().globalAdmin);
  readonly instanceAdmin = computed(() => this.session().instanceAdmin);
  readonly instances = computed(
    () => this.globalAdmin() || this.instanceAdmin(),
  );
  readonly ai = computed(() => this.session().flags.ai);
  readonly jira = computed(() => this.session().flags.jira);

  setCurrent(current: CurrentUser): void {
    const id = current?.user?.id ? current.instance_id || '' : '';
    this.session.set({
      id,
      globalAdmin: !!id && current.is_global_admin === true,
      instanceAdmin: !!id && current.is_instance_admin === true,
      flags: features(id ? current.features : undefined),
    });
  }

  applySettings(record: InstanceSettings | undefined): void {
    if (!record?.id || record.id !== this.instanceId()) return;
    this.session.update((s) => ({
      ...s,
      flags: features(record.status === 'active' ? record.features : undefined),
    }));
  }

  // A denied write only invalidates the global role. A denied list request
  // means the current session can no longer inspect even its own instance.
  denyAdministration(action: 'list' | 'edit'): void {
    this.session.update((s) => ({
      ...s,
      globalAdmin: false,
      instanceAdmin: action === 'edit' && s.instanceAdmin,
    }));
  }

  disable(feature: keyof InstanceFeatures): void {
    this.session.update((s) => ({
      ...s,
      flags: { ...s.flags, [feature]: false },
    }));
  }
}

export function requireInstanceAccess(
  permission: Permission,
  fallback = '/',
): CanActivateFn {
  return () =>
    inject(RwInstanceAccess)[permission]() || inject(Router).parseUrl(fallback);
}
