import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RwPagerComponent } from './pager.component';

describe('RwPagerComponent', () => {
  let component: RwPagerComponent;
  let fixture: ComponentFixture<RwPagerComponent>;

  beforeEach(waitForAsync(() => {
    return TestBed.configureTestingModule({
      imports: [FormsModule, RwPagerComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(RwPagerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
  it('lets the second page go back, disables boundary arrows and emits once per action', () => {
    const changed = jest.fn();
    const event = jest.fn();
    const touched = jest.fn();
    component.registerOnChange(changed);
    component.registerOnTouched(touched);
    component.pageChanged.subscribe(event);
    component.writeValue(1);
    component.rowsCount = 24;
    component.pageSize = 10;
    component.showPages = true;
    fixture.detectChanges();
    expect(component.currentPage).toBe(1);
    expect(changed).not.toHaveBeenCalled();
    const buttons = fixture.nativeElement.querySelectorAll('rw-button');
    expect(buttons[0].getAttribute('aria-disabled')).toBe('false');
    buttons[0].click();
    fixture.detectChanges();
    expect(buttons[0].getAttribute('aria-disabled')).toBe('true');
    expect(changed.mock.calls).toEqual([[0]]);
    expect(event.mock.calls).toEqual([[0]]);
    expect(touched).toHaveBeenCalledTimes(1);
    component.onClickLast();
    fixture.detectChanges();
    expect(buttons[buttons.length - 1].getAttribute('aria-disabled')).toBe(
      'true',
    );
    expect(component.currentPage).toBe(2);
  });

  it('follows the active page in long lists and treats invalid or disabled input as a no-op', () => {
    component.currentPage = 7;
    component.rowsCount = 123;
    component.pageSize = 10;
    component.pagesCountLimit = 3;
    expect(component.pages.map((p) => p.label)).toEqual([
      '1',
      '…',
      '8',
      '…',
      '13',
    ]);
    component.gotoPage(null);
    component.gotoPage(-1);
    component.gotoPage(13);
    component.setDisabledState(true);
    component.onClickPrev();
    expect(component.currentPage).toEqual(7);
    component.rowsCount = -1;
    expect(component.pages).toHaveLength(0);
    expect(component.currentPage).toBe(0);
    component.rowsCount = 11;
    expect(component.currentPage).toBe(1);
  });
});
