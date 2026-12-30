import { provideLocationMocks } from '@angular/common/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { EMPTY, of, Subject } from 'rxjs';
import { RwDataService } from '../data/data.service';
import { RwQueryBuilderService } from '../search/query-builder.service';
import {
  SearchHint,
  SearchHintType,
  SearchHistory,
} from '../search/search.model';
import { QueryBuilderComponent } from './query-builder.component';

describe('Query builder focus', () => {
  let fixture: ComponentFixture<QueryBuilderComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [QueryBuilderComponent],
      providers: [
        provideRouter([]),
        provideLocationMocks(),
        { provide: RwQueryBuilderService, useValue: {} },
        { provide: RwDataService, useValue: {} },
      ],
    });
    fixture = TestBed.createComponent(QueryBuilderComponent);
    fixture.detectChanges();
  });

  it('dismisses suggestions on blur and ignores late results after refocus', () => {
    const input: HTMLInputElement =
      fixture.nativeElement.querySelector('input');
    const pending = new Subject<SearchHint[]>();
    const hints = [{ label: 'true', data: 'true', type: SearchHintType.RAW }];
    TestBed.inject(RwQueryBuilderService).getHints = () => pending;
    input.focus();
    input.click();
    pending.next(hints);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.hints-container'),
    ).toBeTruthy();
    input.blur();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.hints-container')).toBeNull();
    input.focus();
    pending.next(hints);
    fixture.detectChanges();
    expect(fixture.componentInstance.hints()).toEqual([]);
    expect(fixture.nativeElement.querySelector('.hints-container')).toBeNull();
  });

  it('applies a pointer selection before focus can leave the input', () => {
    const input: HTMLInputElement =
      fixture.nativeElement.querySelector('input');
    const service = TestBed.inject(RwQueryBuilderService);
    service.getHints = () =>
      of([{ label: 'true', data: 'true', type: SearchHintType.RAW }]);
    service.setHint = () => ({ query: 'closed="true"', position: 14 });
    input.focus();
    input.click();
    fixture.detectChanges();
    const event = new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
    });
    fixture.nativeElement.querySelector('.hint').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(input.value).toBe('closed="true"');
    input.blur();
    expect(fixture.componentInstance.showHintsContainer()).toBe(false);
  });

  it('lets Tab leave the input when no suggestion is active', () => {
    const input: HTMLInputElement =
      fixture.nativeElement.querySelector('input');
    input.focus();
    const event = new KeyboardEvent('keydown', {
      key: 'Tab',
      cancelable: true,
      bubbles: true,
    });
    input.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
  it('makes clear available from the keyboard and respects disabled filters', () => {
    const component = fixture.componentInstance;
    const emit = jest.fn();
    component.queryChange.subscribe(emit);
    component.query = 'project = A';
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    const clear = fixture.nativeElement.querySelector(
      '.icon-clear',
    ) as HTMLElement;
    clear.dispatchEvent(new MouseEvent('mousedown'));
    clear.click();
    expect(emit).not.toHaveBeenCalled();
    fixture.componentRef.setInput('disabled', false);
    fixture.detectChanges();
    clear.focus();
    clear.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(emit).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith('');
    expect(document.activeElement).toBe(
      fixture.nativeElement.querySelector('input'),
    );
  });

  it('keeps saved filters when history completes empty, cancels a stale fetch and skips headers', () => {
    const component = fixture.componentInstance;
    const data = TestBed.inject(RwDataService);
    const late = new Subject<SearchHistory[]>();
    data.getSearchQueries = () =>
      of([{ id: '1', query_string: 'project = A' }]);
    data.searchHistory = () => late;
    component.onQueriesDisplayed();
    expect(late.observed).toBe(true);
    data.searchHistory = () => EMPTY;
    component.onQueriesDisplayed();
    expect(late.observed).toBe(false);
    expect(component.queryListLoading()).toBe(false);
    expect(component.queryListItems()).toHaveLength(2);
    data.searchHistory = () => of([{ query_string: 'project = B' }]);
    component.onQueriesDisplayed();
    const press = (key: string) =>
      component.onListKey(new KeyboardEvent('keydown', { key }));
    expect(component.queryListHovered()).toBe(1);
    press('ArrowDown');
    expect(component.queryListHovered()).toBe(3);
    press('ArrowUp');
    expect(component.queryListHovered()).toBe(1);
    press('End');
    press('Enter');
    expect(component.queryString()).toBe('project = B');
    expect(component.listOpen()).toBe(false);
    expect(document.activeElement).toBe(
      fixture.nativeElement.querySelector('.icon-arrow'),
    );
  });

  it('ties each active hint to its input and dismisses it on Escape', () => {
    const input = fixture.nativeElement.querySelector(
      'input',
    ) as HTMLInputElement;
    TestBed.inject(RwQueryBuilderService).getHints = () =>
      of(
        ['one', 'two'].map((label) => ({
          label,
          data: label,
          type: SearchHintType.RAW,
        })),
      );
    input.focus();
    input.click();
    fixture.detectChanges();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    fixture.detectChanges();
    expect(
      document
        .getElementById(input.getAttribute('aria-activedescendant'))
        ?.textContent.trim(),
    ).toBe('two');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.hasAttribute('aria-activedescendant')).toBe(false);
    expect(document.activeElement).toBe(input);
  });
});
