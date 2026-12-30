import { AppDateFormat, RwDatePipe } from '@renwu/components';
import { JSONUtils } from '@renwu/utils';
import { Subject } from 'rxjs';
import { AppLangs, AppThemes, ProfileSettingsModel } from './settings.model';
import type { TaskDetailLayoutFieldKey } from './task-detail-layout.model';
import type { RwSettingsService } from './settings.service';

export class UserSettings {
  settings: ProfileSettingsModel = {
    language: AppLangs.EN,
    formats: AppDateFormat.EN_US,
    open_index_group: {},
    send_with_modifier_key: false,
    theme: AppThemes.AUTO,
    labs: {
      global_milestones: false,
    },
    tasks_view: 'recent',
    relative_dates: true,
    task_detail_hidden_by_container: {},
  };
  time_zone_name: string = globalThis.Intl
    ? Intl.DateTimeFormat().resolvedOptions().timeZone
    : '';
  updated = new Subject<void>();

  static load(main: RwSettingsService): UserSettings {
    const result: UserSettings = new UserSettings(main);
    result.updateProfileSettings(
      JSONUtils.parseLocalStorage<ProfileSettingsModel>(
        `renwu_user_settings_${main.userID}`,
        result.settings,
      ),
    );
    return result;
  }

  constructor(readonly main: RwSettingsService) {}

  set language(value: ProfileSettingsModel['language']) {
    this.settings.language = value;
    this.save();
  }
  get language(): ProfileSettingsModel['language'] {
    return this.settings.language;
  }
  ////////////////////////////////////////////
  set formats(value: ProfileSettingsModel['formats']) {
    this.settings.formats = value;
    this.save();
  }
  get formats(): ProfileSettingsModel['formats'] {
    return this.settings.formats || AppDateFormat.EN_US;
  }
  ////////////////////////////////////////////
  set send_with_modifier_key(value: boolean) {
    this.settings.send_with_modifier_key = value;
    this.save();
  }
  get send_with_modifier_key(): boolean {
    return this.settings.send_with_modifier_key;
  }
  ////////////////////////////////////////////
  set theme(value: ProfileSettingsModel['theme']) {
    this.settings.theme = value;
    this.save();
  }
  get theme(): ProfileSettingsModel['theme'] {
    return this.settings.theme;
  }
  ////////////////////////////////////////////
  set labs(value: ProfileSettingsModel['labs']) {
    this.settings.labs = value;
    this.save();
  }
  get labs(): ProfileSettingsModel['labs'] {
    return this.settings.labs;
  }
  ////////////////////////////////////////////
  set tasks_view(value: string) {
    this.settings.tasks_view = value;
    this.save();
  }
  get tasks_view(): string {
    return this.settings.tasks_view;
  }
  ////////////////////////////////////////////
  set relative_dates(value: boolean) {
    this.settings.relative_dates = value;
    this.save();
  }
  get relative_dates(): boolean {
    return this.settings.relative_dates;
  }

  set last_used_container(
    value: ProfileSettingsModel['last_used_container'] | null | undefined,
  ) {
    if (!value?.id) {
      delete this.settings.last_used_container;
    } else {
      this.settings.last_used_container = {
        id: value.id,
        key: value.key,
        title: value.title,
      };
    }
    this.save();
  }
  get last_used_container(): ProfileSettingsModel['last_used_container'] {
    return this.settings.last_used_container;
  }

  get relativeDateFormat(): string {
    return this.settings.relative_dates ? 'fromNow' : 'LLL';
  }
  ////////////////////////////////////////////
  set labs_global_milestones(value: boolean) {
    this.settings.labs.global_milestones = value;
    this.save();
  }
  get labs_global_milestones(): boolean {
    return this.settings.labs.global_milestones;
  }

  isTaskDetailFieldVisible(
    containerId: string | null | undefined,
    field: TaskDetailLayoutFieldKey,
  ): boolean {
    if (!containerId) {
      return true;
    }
    const hidden =
      this.settings.task_detail_hidden_by_container?.[containerId] ?? [];
    return !hidden.includes(field);
  }

  setTaskDetailFieldVisible(
    containerId: string | null | undefined,
    field: TaskDetailLayoutFieldKey,
    visible: boolean,
  ): void {
    if (!containerId) {
      return;
    }
    if (!this.settings.task_detail_hidden_by_container) {
      this.settings.task_detail_hidden_by_container = {};
    }
    const prev =
      this.settings.task_detail_hidden_by_container[containerId] ?? [];
    const set = new Set(prev);
    if (visible) {
      set.delete(field);
    } else {
      set.add(field);
    }
    const next = [...set];
    if (next.length === 0) {
      delete this.settings.task_detail_hidden_by_container[containerId];
      if (
        Object.keys(this.settings.task_detail_hidden_by_container).length === 0
      ) {
        delete this.settings.task_detail_hidden_by_container;
      }
    } else {
      this.settings.task_detail_hidden_by_container[containerId] = next;
    }
    this.save();
  }

  clearTaskDetailLayoutForContainer(
    containerId: string | null | undefined,
  ): void {
    if (!containerId || !this.settings.task_detail_hidden_by_container) {
      return;
    }
    delete this.settings.task_detail_hidden_by_container[containerId];
    if (
      Object.keys(this.settings.task_detail_hidden_by_container).length === 0
    ) {
      delete this.settings.task_detail_hidden_by_container;
    }
    this.save();
  }

  updateProfileSettings(settings: Partial<ProfileSettingsModel>): void {
    if (!settings) return;
    // Keep local-only preferences when the server sends an older profile schema.
    this.settings = {
      ...this.settings,
      ...settings,
      labs: { ...this.settings.labs, ...settings.labs },
    };
    void RwDatePipe.setLocale(this.formats);
    this.saveInlocalStorage();
    this.updated.next();
  }

  saveInlocalStorage(): void {
    JSONUtils.setLocalStorage(
      `renwu_user_settings_${this.main.userID}`,
      this.settings,
    );
  }

  save() {
    this.saveInlocalStorage();
    this.updated.next();
  }
}
