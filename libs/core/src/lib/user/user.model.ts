import type { InstanceFeatures } from '../instance/instance-access';
import { Issue } from '../issue/issue.model';
import { HolidayCalendar } from '../settings/dictionary.model';
import { UserSettingsServer } from '../settings/settings.model';

export interface CurrentUser {
  user: User;
  instance_id?: string;
  is_instance_admin?: boolean;
  is_global_admin?: boolean;
  features?: Partial<InstanceFeatures>;
}
export enum UserType {
  INTERNAL = 'internal',
  DUMMY = 'dummy',
  EXTERNAL = 'external',
}
export enum UserStatus {
  ACTIVE = 'active',
  PENDING = 'pending',
  DELETED = 'deleted',
}
export interface User {
  id?: string;
  global_user_id?: string;
  username?: string;
  external_id?: string;
  full_name?: string;
  birthday?: number;
  holidays?: HolidayCalendar;
  email?: string;
  phone?: string;
  work_hours?: { [key: string]: Record<string, never> };
  days_holiday?: string[];
  days_working?: string[];
  status?: UserStatus;
  is_admin?: boolean;
  views?: any[];
  online?: boolean;
  avatar_id?: string;
  initials_text?: string;
  initials_color?: string;
  type?: UserType;
  settings?: UserSettingsServer;
}

export class UserStatic {
  static compareForSearch(
    userA: User,
    userB: User,
    search: string,
  ): 0 | 1 | -1 {
    const weightA = UserStatic.getWeight(userA, search);
    const weightB = UserStatic.getWeight(userB, search);
    if (weightA > weightB) {
      return -1;
    }
    if (weightA < weightB) {
      return 1;
    }
    const label = (user: User) =>
      (weightA === 0.6 || weightA === 0.2
        ? user.username || user.full_name
        : user.full_name || user.username
      )?.toLocaleLowerCase() ?? '';
    const a = label(userA);
    const b = label(userB);
    return a < b ? -1 : a > b ? 1 : 0;
  }

  static getWeight(user: User, search: string) {
    const term = search.toLocaleLowerCase();
    const initials = UserStatic.getShortFullname(user).toLocaleLowerCase();
    const username = user.username?.toLocaleLowerCase();
    const name = user.full_name?.toLocaleLowerCase();
    if (initials.startsWith(term)) return 1;
    if (initials.includes(term)) return 0.8;
    if (username?.startsWith(term)) return 0.6;
    if (name?.startsWith(term)) return 0.4;
    if (name?.includes(term)) return 0.2;
    return 0;
  }

  static getShortFullname(user: User): string {
    return (user.full_name ?? '')
      .trim()
      .split(/\s+/)
      .map((part) => part.charAt(0))
      .join('');
  }
  static getSearchString(user: User): string {
    let ret = '';
    if (user.full_name) {
      ret +=
        user.full_name.toLowerCase() +
        ' ' +
        this.getShortFullname(user).toLowerCase();
    }
    if (user.username) {
      if (ret) {
        ret += ' ';
      }
      ret += `${user.username.toLowerCase()}`;
    }
    return ret;
  }
  static getSortValue(user: User): string {
    if (user && user.full_name && user.full_name.trim()) {
      return user.full_name;
    }
    if (user && user.username && user.username.trim()) {
      return user.username;
    }
    return '';
  }

  static getStringValue(user: User): string {
    if (user && user.full_name && user.full_name.trim()) {
      return user.full_name;
    }
    if (user && user.username && user.username.trim()) {
      return user.username;
    }
    return '';
  }

  static filter(user: User, search: string) {
    return this.getSearchString(user).indexOf(search.toLocaleLowerCase()) > -1;
  }

  static filterAndSort(users: User[], search: string) {
    users = users.filter((item) => UserStatic.filter(item, search));
    if (search) {
      users = users.sort((itemA: User, itemB: User) => {
        return UserStatic.compareForSearch(itemA, itemB, search);
      });
    }
    return users;
  }
}

export interface UserD {
  id?: string;
  username?: string;
  full_name?: string;
  avatar_id?: string;
}
export interface UserWorkloadItem {
  month: number;
  quarter: number;
  time_to_now: number;
  total: number;
  value_from_now: number;
  value_to_now: number;
  week: number;
  year: number;
}
export interface UserWorkload {
  workload: {
    months: UserWorkloadItem[];
    quarters: UserWorkloadItem[];
    weeks: UserWorkloadItem[];
  };
}
export interface UserWorkloadIssues {
  issues: Issue[];
}
