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
