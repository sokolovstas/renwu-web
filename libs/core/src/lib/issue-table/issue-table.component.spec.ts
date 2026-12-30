import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RwIssueTableComponent } from './issue-table.component';

describe('RwIssueTableComponent', () => {
  let component: RwIssueTableComponent;
  let fixture: ComponentFixture<RwIssueTableComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RwIssueTableComponent],
    })
      .overrideComponent(RwIssueTableComponent, {
        set: {
          template: '',
          imports: [],
        },
      })
      .compileComponents();

    fixture = TestBed.createComponent(RwIssueTableComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
  it('limits rendered rows without dropping tasks from export or pointing beyond the last page', () => {
    component.issues = Array.from({ length: 108 }, (_, i) => ({
      key: String(i),
    }));
    component.showExport = true;
    expect(component.visibleIssues.length).toBe(50);
    component.page = 2;
    expect(component.visibleIssues[0].key).toBe('100');
    expect(component.issues.length).toBe(108);
    component.issues = component.issues.slice(0, 6);
    expect(component.page).toBe(0);
    expect(component.visibleIssues.length).toBe(6);
  });
  it('does not mutate grouping or intercept keys inside a nested control', () => {
    const output = jest.fn();
    component.listOptionsChange.subscribe(output);
    component.groupBy('type');
    expect(output).toHaveBeenCalledWith(
      expect.objectContaining({ group: { field: 'type' } }),
    );
    expect(component.listOptions.group.field).toBe('status');
    const clicked = jest.fn();
    component.clicked.subscribe(clicked);
    component.openFromKey({ key: 'A' }, {
      key: 'Enter',
      target: {},
      currentTarget: {},
    } as KeyboardEvent);
    expect(clicked).not.toHaveBeenCalled();
    component.openFromKey(
      { key: 'A' },
      new KeyboardEvent('keydown', { key: 'Enter' }),
    );
    expect(clicked).toHaveBeenCalledWith({ key: 'A' });
  });
});
