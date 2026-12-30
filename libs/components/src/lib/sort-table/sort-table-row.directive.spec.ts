import { ElementRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RwSortTableDirective } from './sort-table.directive';
import { RwSortTableRowDirective } from './sort-table-row.directive';
import { RwSortTableService } from './sort-table.service';

describe('RwSortTableRowDirective', () => {
  it.each(['', 'scale(0.9)'])(
    'restores the original transform "%s" after sorting',
    (initial) => {
      const node = document.createElement('div');
      node.style.transform = initial;
      TestBed.configureTestingModule({
        providers: [
          { provide: ElementRef, useValue: new ElementRef(node) },
          {
            provide: RwSortTableDirective,
            useValue: { rwSortTable: 'dictionary' },
          },
          {
            provide: RwSortTableService,
            useValue: { unregisterRow: jest.fn() },
          },
        ],
      });
      const row = TestBed.runInInjectionContext(
        () => new RwSortTableRowDirective(),
      );
      row.startSorting();
      row.offsetDrag(20);
      expect(node.style.transform).toContain('20px');
      row.stopSorting();
      expect(node.style.transform).toBe(initial);
    },
  );
});
