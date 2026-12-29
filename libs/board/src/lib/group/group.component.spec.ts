import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Issue, RwSettingsService } from '@renwu/core';
import {
  BoardGroup,
  BoardGroupConfig,
  BoardGroupsConfig,
  BoardSettings,
} from '../board.model';
import { BoardGroupComponent } from './group.component';

describe('BoardGroupComponent', () => {
  let fixture: ComponentFixture<BoardGroupComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BoardGroupComponent],
      providers: [{ provide: RwSettingsService, useValue: { user: {} } }],
    })
      .overrideComponent(BoardGroupComponent, {
        set: { template: '', imports: [] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(BoardGroupComponent);
  });

  function render(estimates: number[]) {
    const config = new BoardGroupsConfig();
    config.type = BoardSettings.cardType.find(
      (type) => type.id === 'bar-estimate',
    );
    const group = new BoardGroup(new BoardGroupConfig());
    group.uid = 'root';
    group.items = estimates.map(
      (estimated_time, index) =>
        ({ estimated_time, completion: index === 0 ? 100 : 0 }) as Issue,
    );
    fixture.componentRef.setInput('group', group);
    fixture.componentRef.setInput('config', config);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('applies the four hour floor only to displayed bar lengths', () => {
    const component = render([3024000, 0, 900, 14400, 28800]);
    const items = component.group.items;
    expect(items.map((issue) => component.estimateBarDays(issue))).toEqual([
      105, 0.5, 0.5, 0.5, 1,
    ]);
    expect(items.map((issue) => issue.estimated_time)).toEqual([
      3024000, 0, 900, 14400, 28800,
    ]);
  });

  it('selects a narrow bar without needing space for a checkbox', () => {
    const component = render([0, 7200]);
    component.selectedCount = 1;
    const check = jest.fn();
    component.check.subscribe(check);
    const issue = component.group.items[0];
    component.onIssueOpen(issue, new MouseEvent('click'));
    expect(check).toHaveBeenCalledWith({
      issue,
      group: component.group,
      all: false,
    });
  });
});
