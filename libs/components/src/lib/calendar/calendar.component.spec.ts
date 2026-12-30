import { TestBed } from '@angular/core/testing';
import { RwCalendarComponent } from './calendar.component';
describe('RwCalendarComponent', () => {
  it('marks holidays, weekends across month boundaries and a selectable date range', () => {
    const calendar =
      TestBed.createComponent(RwCalendarComponent).componentInstance;
    calendar.currentDate = new Date(2028, 1, 1);
    calendar.holidays = [new Date(2028, 1, 29, 8)];
    calendar.selectionStart = new Date(2028, 1, 27, 18);
    calendar.selectionEnd = new Date(2028, 1, 29);
    calendar.render();
    expect(calendar.dateCells[0].isoweekday).toBe(1);
    expect(calendar.dateCells.at(-1).isoweekday).toBe(7);
    expect(
      calendar.dateCells.filter((d) => d.holiday).map((d) => d.label),
    ).toEqual(['29']);
    expect(
      calendar.dateCells.filter((d) => d.selected).map((d) => d.label),
    ).toEqual(['27', '29']);
    expect(
      calendar.dateCells.filter((d) => d.period).map((d) => d.label),
    ).toEqual(['28']);
  });
  it('prevents disabled dates from escaping through a click, but allows the entire minimum day', () => {
    const calendar =
      TestBed.createComponent(RwCalendarComponent).componentInstance;
    calendar.currentDate = new Date(2027, 0, 1);
    calendar.minDate = new Date(2027, 0, 6, 18);
    calendar.maxDate = new Date(2027, 0, 6, 20);
    calendar.render();
    const changed = jest.fn();
    calendar.changed.subscribe(changed);
    calendar.dateCells.forEach((day) => calendar.onClick(day));
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledWith(new Date(2027, 0, 6));
  });
  it('keeps one keyboard stop and crosses a month with the arrow keys', () => {
    const fixture = TestBed.createComponent(RwCalendarComponent);
    fixture.componentRef.setInput('currentDate', new Date(2026, 11, 31));
    fixture.detectChanges();
    const active = () =>
      fixture.nativeElement.querySelectorAll('.rw-calendar-date[tabindex="0"]');
    expect(active().length).toBe(1);
    active()[0].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
    );
    expect(fixture.componentInstance.currentDate).toEqual(new Date(2027, 0, 1));
    expect(active().length).toBe(1);
    expect(document.activeElement).toBe(active()[0]);
  });
});
