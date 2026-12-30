import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TourService } from 'ngx-ui-tour-core';
import { RwDirectoryComponent, RwDirectoryItem } from './directory.component';

describe('RwDirectoryComponent', () => {
  const entries: RwDirectoryItem[] = [
    {
      id: 'b',
      title: 'Board 10',
      detail: 'Alpha',
      code: 'PROJ',
      tourAnchor: 'projects-container-PROJ',
    },
    { id: 'a', title: 'Board 2', keywords: 'user123' },
    { id: 'z', title: 'Activity', meta: 'Отчёты' },
  ];
  const setup = () => {
    const tour = { register: jest.fn(), unregister: jest.fn() };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: TourService, useValue: tour }],
    });
    const fixture = TestBed.createComponent(RwDirectoryComponent);
    fixture.componentRef.setInput('items', entries);
    fixture.componentRef.setInput('emptyTitle', 'Empty');
    return { fixture, view: fixture.componentInstance, tour };
  };
  it('finds fragments across fields and handles whitespace, case and non-Latin characters', () => {
    const { view } = setup();
    view.query.set('  ALP   proj ');
    expect(view.results()).toEqual([entries[0]]);
    view.query.set('user123');
    expect(view.results()).toEqual([entries[1]]);
    view.query.set('отЧё');
    expect(view.results()).toEqual([entries[2]]);
    view.query.set(' ');
    expect(view.results()).toEqual(entries);
  });
  it('toggles natural sorting and restores the unmodified source', () => {
    const { view } = setup();
    const ids = () => view.results().map((row) => row.id);
    view.cycleOrder();
    expect(ids()).toEqual(['z', 'a', 'b']);
    view.cycleOrder();
    expect(ids()).toEqual(['b', 'a', 'z']);
    view.cycleOrder();
    expect(ids()).toEqual(['b', 'a', 'z']);
    expect(view.results()).toBe(entries);
    expect(entries[0].id).toBe('b');
  });
  it('keeps rows as navigable links and only registers explicit tour anchors', () => {
    const { view, fixture, tour } = setup();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('a[href]')).toHaveLength(3);
    expect(tour.register).toHaveBeenCalledTimes(1);
    view.query.set('zero results');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('a[href]')).toHaveLength(0);
    expect(tour.unregister).toHaveBeenCalledWith('projects-container-PROJ');
    fixture.nativeElement.querySelector('.empty rw-button').click();
    fixture.detectChanges();
    expect(view.results()).toHaveLength(3);
  });
});
