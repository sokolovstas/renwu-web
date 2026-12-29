import { InjectionToken, Type } from '@angular/core';
import { Issue } from '@renwu/core';
import type { BoardGroup, BoardGroupConfig } from './board.model';

export interface BoardHeaderContext {
  group: BoardGroup;
  config: BoardGroupConfig;
  axis: 'rows' | 'columns';
}

export interface BoardHeaderRenderer {
  label: string;
  /** A standalone component declaring an Angular input named context. */
  component: Type<unknown>;
}

export interface ITaskCard {
  issue: Issue;
}
export class RwBoardsSettings {
  headers?: Record<string, BoardHeaderRenderer> = {};
  components: Record<string, Type<ITaskCard>> = {};
}

export const RW_BOARD_SETTINGS = new InjectionToken<RwBoardsSettings>(
  'RW_BOARD_SETTINGS',
  {
    providedIn: 'root',
    factory: () => {
      const settings = new RwBoardsSettings();
      return settings;
    },
  },
);
