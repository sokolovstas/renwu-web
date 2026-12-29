import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { RwAlertService } from '@renwu/components';
import { RwUserService } from '@renwu/core';
import { of } from 'rxjs';
import {
  BoardGroupConfig,
  BoardGroupsConfig,
  BoardSettings,
} from '../board.model';
import { RwBoardService } from '../board.service';
import { RwGroupService } from '../group/group.service';
import { BoardSettingsComponent } from './board-settings.component';

describe('Board settings draft', () => {
  function setup() {
    const saveBoard = jest.fn(() => of({}));
    TestBed.configureTestingModule({
      imports: [BoardSettingsComponent],
      providers: [
        { provide: RwUserService, useValue: { getId: () => 'owner' } },
        { provide: RwAlertService, useValue: {} },
        { provide: TranslocoService, useValue: {} },
        { provide: RwBoardService, useValue: { saveBoard } },
        { provide: RwGroupService, useValue: {} },
      ],
    });
    const config = new BoardGroupsConfig();
    config.authorId = 'owner';
    const second = new BoardGroupConfig();
    second.view = BoardSettings.groupViews[1];
    second.field = BoardSettings.groupFields.find((f) => f.id === 'assignee');
    second.fixed = ['u1'];
    config.groups.push(second);
    const editor = TestBed.createComponent(
      BoardSettingsComponent,
    ).componentInstance;
    editor.groupsConfig = config;
    return { editor, config, saveBoard };
  }

  it('keeps previews independent and restores the whole saved layout', () => {
    const { editor, config } = setup();
    const previews: BoardGroupsConfig[] = [];
    editor.updateGrouping.subscribe((draft) => previews.push(draft));
    editor.groupsConfig.groups[1].headerRenderer = 'release';
    editor.moveGroup(1, -1);
    editor.swapAxes();
    expect(previews[0].groups[0].view.id).toBe('rows');
    expect(previews[1].groups[0].view.id).toBe('columns');
    expect(previews[1].groups[0].fixed).toEqual(['u1']);
    expect(previews[1].toServer().groups[0].header_renderer).toBe('release');
    editor.discard();
    expect(previews[2].toServer()).toEqual(config.toServer());
    expect(editor.haveChanges).toBe(false);
  });

  it('closes the panel after saving without triggering deletion navigation', () => {
    const { editor, saveBoard } = setup();
    const closed = jest.fn();
    const reload = jest.fn();
    editor.closed.subscribe(closed);
    editor.reloadBoards.subscribe(reload);
    editor.swapAxes();
    editor.save();
    expect(saveBoard).toHaveBeenCalledWith(editor.groupsConfig);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
  });
});
