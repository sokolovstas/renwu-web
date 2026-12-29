import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RwDataService, RwDocument } from '@renwu/core';
import { EMPTY, of, throwError } from 'rxjs';

import { RwSidebarService } from '@renwu/app-ui';
import { MainComponent } from './main.component';

const sampleDocs: RwDocument[] = [
  {
    id: 'doc-1',
    title: 'Grooming',
    doc: { type: 'doc', content: [] },
    version: 1,
    created_at: '',
    updated_at: '',
  },
  {
    id: 'doc-2',
    title: '',
    doc: { type: 'doc', content: [] },
    version: 1,
    created_at: '',
    updated_at: '',
  },
];

describe('MainComponent', () => {
  let fixture: ComponentFixture<MainComponent>;
  let docsListDocuments: jest.Mock;

  function setup(list$ = of(sampleDocs)): void {
    docsListDocuments = jest.fn().mockReturnValue(list$);
    TestBed.configureTestingModule({
      imports: [MainComponent],
      providers: [
        provideRouter([]),
        { provide: RwSidebarService, useValue: { scrollToMain: jest.fn() } },
        { provide: RwDataService, useValue: { docsListDocuments } },
      ],
    });
    fixture = TestBed.createComponent(MainComponent);
    fixture.detectChanges();
  }

  it('keeps repeated documents together by ID and searches task metadata', () => {
    setup();
    const main = fixture.componentInstance;
    const doc = { ...sampleDocs[0], issue_id: 'a', title: 'Review (VO-7)' };
    main.library.docs.set([
      doc,
      sampleDocs[1],
      { ...doc, id: 'again' },
      { ...doc, id: 'another', issue_id: 'b' },
    ]);
    main.library.issues.set(
      new Map([['a', { key: 'VO-7', title: 'Player migration' }]]),
    );
    expect(main.groups().map((g) => g.items.length)).toEqual([2, 1, 1]);
    expect(main.groups()[0].items[0].label).toBe('Review');
    expect(main.groups()[2].items[0].label).toBe('Review (VO-7)');
    main.query.set('PLAYER vo-7');
    expect(main.groups()).toHaveLength(1);
    main.toggle('a');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('nav a')).toHaveLength(0);
    main.grouped.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('nav a')).toHaveLength(2);
  });
  it('handles an empty HTTP stream as an error', () => {
    setup(EMPTY);
    expect(fixture.componentInstance.library.state()).toBe('error');
  });
  it('renders document titles from the API in the sidebar', () => {
    setup();
    expect(docsListDocuments).toHaveBeenCalledWith();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Grooming');
    const hrefs = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('a'),
    ).map((anchor) => anchor.getAttribute('href') ?? '');
    expect(hrefs.some((href) => href.includes('doc-1'))).toBe(true);
  });

  it('shows an empty state when the API returns no documents', () => {
    setup(of([]));
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('documents.empty');
  });

  it('shows an error state when the list request fails', () => {
    setup(throwError(() => new Error('boom')));
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('documents.list-error');
  });
});
