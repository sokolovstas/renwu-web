import { inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { RW_SELECT_MODELS, SelectModelBase } from '@renwu/components';
import { RW_BOARD_SETTINGS, RwBoardsSettings } from '../board.settings';

export class SelectModelBoardHeader extends SelectModelBase<string> {
  constructor(settings: RwBoardsSettings, i18n: TranslocoService) {
    super();
    const builtins = ['auto', 'plain', 'estimate'];
    this.staticData = [
      ...builtins.map((id) => ({
        id,
        label: i18n.translate('boards.settings.renderers.' + id),
      })),
      ...Object.entries(settings.headers ?? {})
        .filter(([id]) => !builtins.includes(id))
        .map(([id, header]) => ({ id, label: header.label })),
    ];
    this.convertDataToItemHandler = (id) =>
      this.staticData.find((item) => item.id === id) ?? {
        id,
        label: id + ' (' + this.staticData[0].label + ')',
      };
  }
}

// Extend the core registry here so the board's own renderer provider is visible.
export function boardSelectModels() {
  const settings = inject(RW_BOARD_SETTINGS);
  const i18n = inject(TranslocoService);
  return {
    ...inject(RW_SELECT_MODELS, { skipSelf: true }),
    BoardHeader: () => new SelectModelBoardHeader(settings, i18n),
  };
}
