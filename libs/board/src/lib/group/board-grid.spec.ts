import { TestBed } from '@angular/core/testing';
import { Component, Input } from '@angular/core';
import { RwContainerService, RwDataService } from '@renwu/core';
import { firstValueFrom } from 'rxjs';
import {
  BoardGroupsConfig,
  BoardGroupConfig,
  BoardSettings,
} from '../board.model';
import { BoardHeaderContext, RW_BOARD_SETTINGS } from '../board.settings';
import { RwGroupService } from './group.service';
import { BoardHeaderComponent } from './board-header.component';
import { buildGrid } from './board-grid';

@Component({
  standalone: true,
  template: '{{context.axis}} / {{context.group.label}}',
})
class TestHeader {
  @Input() context: BoardHeaderContext;
}

describe('configurable board axes', () => {
  function setup(fields: string[], views: string[]) {
    TestBed.configureTestingModule({
      imports: [BoardHeaderComponent],
      providers: [
        RwGroupService,
        { provide: RwContainerService, useValue: {} },
        { provide: RwDataService, useValue: {} },
        {
          provide: RW_BOARD_SETTINGS,
          useValue: {
            headers: { test: { label: 'Test', component: TestHeader } },
          },
        },
      ],
    });
    const config = new BoardGroupsConfig();
    config.groups = fields.map((id, index) => {
      const g = new BoardGroupConfig();
      g.field = BoardSettings.groupFields.find((f) => f.id === id);
      g.view = BoardSettings.groupViews.find((v) => v.id === views[index]);
      g.showEmpty = false;
      return g;
    });
    const issues = [
      { id: '1', labels: ['a', 'b'], skill: 'Go', key: 'V-1' },
      { id: '2', labels: ['b'], skill: 'PHP', key: 'V-2' },
    ];
    return {
      config,
      load: () =>
        firstValueFrom(TestBed.inject(RwGroupService).group(issues, config)),
    };
  }

  it.each([
    ['rows', 'columns'],
    ['columns', 'rows'],
  ])('joins sparse %s and %s by identity', async (first, second) => {
    const { load } = setup(['skill', 'label', 'key'], [first, second, 'rows']);
    const grid = buildGrid(await load(), (a) => a.groups);
    const go = first === 'rows' ? grid.rows : grid.columns;
    const labels = first === 'rows' ? grid.columns : grid.rows;
    expect(labels.groups.map((g) => g.label)).toEqual(['a', 'b']);
    expect(labels.groups[1].items).toHaveLength(2);
    expect(go.groups[0].label).toBe('Go');
    const cells = [...grid.cells.values()].flat();
    expect(cells.find((c) => !c.items.length).issue).toEqual({
      skill: 'PHP',
      labels: ['a'],
    });
    expect(cells.filter((c) => c.groups.length)).toHaveLength(3);
  });
  it('preserves single-axis and hidden-header layouts', async () => {
    const { config, load } = setup(['skill', 'label'], ['rows', 'rows']);
    expect(buildGrid(await load(), (a) => a.groups)).toBeNull();
    config.groups[1].view = BoardSettings.groupViews[0];
    config.groups[1].groupOnly = true;
    expect(buildGrid(await load(), (a) => a.groups)).toBeNull();
    config.groups = [];
    expect(buildGrid(await load(), (a) => a.groups)).toBeNull();
  });
  it('round-trips a registered renderer and falls back for unavailable keys', async () => {
    const { config, load } = setup(['skill'], ['rows']);
    expect(config.toServer().groups[0].header_renderer).toBeUndefined();
    config.groups[0].headerRenderer = 'test';
    const fixture = TestBed.createComponent(BoardHeaderComponent);
    fixture.componentRef.setInput('group', (await load()).groups[0]);
    fixture.componentRef.setInput('config', config.clone().groups[0]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('rows / Go');
    config.groups[0].headerRenderer = 'missing';
    fixture.componentRef.setInput('config', config.clone().groups[0]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Go');
    expect(fixture.nativeElement.textContent).not.toContain('rows /');
  });
});
