import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HeaderColumnComponent } from './header-column.component';

describe('HeaderColumnComponent', () => {
  let component: HeaderColumnComponent;
  let fixture: ComponentFixture<HeaderColumnComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HeaderColumnComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(HeaderColumnComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
  it('keeps grouping on its own button without triggering a sort', () => {
    const change = jest.fn();
    const sort = jest.fn();
    component.groupChange.subscribe(change);
    component.listOptionsChange.subscribe(sort);
    expect(fixture.nativeElement.querySelector('.group-switch')).toBeNull();
    fixture.componentRef.setInput('key', 'priority');
    fixture.componentRef.setInput('label', 'Priority');
    fixture.componentRef.setInput('groupable', true);
    fixture.componentRef.setInput('sortable', true);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('.group-switch');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    button.click();
    expect(change).toHaveBeenCalledWith('priority');
    expect(sort).not.toHaveBeenCalled();
    fixture.componentRef.setInput('listOptions', {
      ...component.listOptions,
      group: { field: 'priority' },
    });
    fixture.detectChanges();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    fixture.nativeElement.querySelector('rw-button.quiet').click();
    expect(sort).toHaveBeenCalledWith(
      expect.objectContaining({
        sort: { field: 'priority', direction: 'up' },
        group: { field: 'priority' },
      }),
    );
    expect(change).toHaveBeenCalledTimes(1);
  });
  it('cycles sorting without mutating inputs and starts a new column ascending', () => {
    component.key = 'status';
    component.sortable = true;
    const before = component.listOptions;
    component.listOptionsChange.subscribe(
      (value) => (component.listOptions = value),
    );
    component.sortColumn();
    expect(before.sort).toEqual({});
    expect(component.listOptions.sort).toEqual({
      field: 'status',
      direction: 'up',
    });
    component.sortColumn();
    expect(component.listOptions.sort.direction).toBe('down');
    component.sortColumn();
    expect(component.listOptions.sort).toEqual({});
    component.sortColumn();
    component.key = 'type';
    component.sortColumn();
    expect(component.listOptions.sort).toEqual({
      field: 'type',
      direction: 'up',
    });
  });
});
