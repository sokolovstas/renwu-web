import { provideLocationMocks } from '@angular/common/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { RwDataService } from '../data/data.service';
import { RwQueryBuilderService } from '../search/query-builder.service';
import { SearchHint, SearchHintType } from '../search/search.model';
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
});
