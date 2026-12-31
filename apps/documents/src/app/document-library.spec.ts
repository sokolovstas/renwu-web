import { TestBed } from '@angular/core/testing';
import { RwDataService, RwWebsocketService } from '@renwu/core';
import { of, Subject } from 'rxjs';
import { DocumentLibrary } from './document-library';

describe('document issue references', () => {
  it('refreshes one shared title, forgets inaccessible data and recovers on reconnect', () => {
    jest.useFakeTimers();
    try {
      const changed = new Subject<void>();
      const load = jest
        .fn()
        .mockReturnValueOnce(of({ id: 't', title: 'Initial' }))
        .mockReturnValueOnce(of({ id: 't', title: 'Renamed' }))
        .mockReturnValueOnce(of(null))
        .mockReturnValueOnce(of({ id: 't', title: 'Restored' }));
      const watchIssues = jest.fn(() => changed);
      const list = jest
        .fn()
        .mockReturnValueOnce(
          of([
            { id: 'd1', issue_id: 't' },
            { id: 'd2', issue_id: 't' },
          ]),
        )
        .mockReturnValueOnce(of([]));
      TestBed.configureTestingModule({
        providers: [
          DocumentLibrary,
          {
            provide: RwDataService,
            useValue: {
              docsListDocuments: list,
              getIssuesByIDBackgroundBuffered: load,
            },
          },
          { provide: RwWebsocketService, useValue: { watchIssues } },
        ],
      });
      const library = TestBed.inject(DocumentLibrary);
      library.load();
      expect(watchIssues).toHaveBeenCalledTimes(1);
      expect(watchIssues).toHaveBeenCalledWith(['t']);
      expect(library.issues().get('t')?.title).toBe('Initial');
      changed.next();
      changed.next();
      jest.advanceTimersByTime(260);
      expect(library.issues().get('t')?.title).toBe('Renamed');
      changed.next();
      jest.advanceTimersByTime(260);
      expect(library.issues().has('t')).toBe(false);
      expect(library.unavailable().has('t')).toBe(true);
      changed.next();
      jest.advanceTimersByTime(260);
      expect(library.issues().get('t')?.title).toBe('Restored');
      expect(library.unavailable().has('t')).toBe(false);
      expect(list).toHaveBeenCalledTimes(1);
      library.load();
      expect(changed.observed).toBe(false);
    } finally {
      jest.useRealTimers();
    }
  });
});
