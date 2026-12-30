import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RwToastService } from '@renwu/components';

import { RwLoaderService } from '../loader/loader.service';
import { RW_CORE_SETTINGS, RwCoreSettings } from '../settings-token';
import { RwDataService } from './data.service';

describe('RwDataService', () => {
  let service: RwDataService;
  let http: HttpTestingController;
  let toastError: jest.Mock;

  beforeEach(() => {
    toastError = jest.fn();
    const settings = new RwCoreSettings();
    settings.root = 'localhost';

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        RwDataService,
        { provide: RwToastService, useValue: { error: toastError } },
        {
          provide: RwLoaderService,
          useValue: {
            setLoader: () => ({ setProgress: (): void => undefined }),
          },
        },
        { provide: RW_CORE_SETTINGS, useValue: settings },
      ],
    });

    service = TestBed.inject(RwDataService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  function notFound(url: string): void {
    const req = http.expectOne(url);
    req.flush(
      { message: 'Not Found' },
      { status: 404, statusText: 'Not Found' },
    );
  }

  it('finishes empty buffered lookups and starts a new batch for later requests', () => {
    jest.useFakeTimers();
    try {
      const url = 'http://localhost/api/core/v1/issues';
      const next = jest.fn();
      const complete = jest.fn();
      service
        .getIssuesByIDBackgroundBuffered('old')
        .subscribe({ next, complete });
      service
        .getIssuesByIDBackgroundBuffered('old')
        .subscribe({ next, complete });
      service
        .getIssuesByKeyBackgroundBuffered('P-1')
        .subscribe({ next, complete });
      jest.advanceTimersByTime(151);
      const pending = http.match(url);
      expect(pending).toHaveLength(2);
      expect(pending[0].request.body).toEqual({ ids: ['old'] });
      pending[0].flush({});
      pending[1].flush(null);
      expect(next.mock.calls).toEqual([[null], [null], [null]]);
      expect(complete).toHaveBeenCalledTimes(3);
      service
        .getIssuesByIDBackgroundBuffered('new')
        .subscribe({ next, complete });
      jest.advanceTimersByTime(151);
      http.expectOne(url).flush({ result: [{ id: 'new' }] });
      expect(next).toHaveBeenLastCalledWith({ id: 'new' });
      expect(complete).toHaveBeenCalledTimes(4);
    } finally {
      jest.useRealTimers();
    }
  });

  it('encodes quick search and matches ranks by issue ID even when a hit is missing', () => {
    const query = 'C++ #1 & #2';
    const result = jest.fn();
    service.quickSearch(query).subscribe(result);
    const request = http.expectOne(
      'http://localhost/api/core/v1/search/quick?q=' +
        encodeURIComponent(query),
    );
    request.flush({
      issues: [{ id: 'c' }, { id: 'a' }, { id: 'b' }],
      hits: [
        { id: 'b', score: 8 },
        { id: 'a', score: 2 },
      ],
    });
    expect(result.mock.calls[0][0].issues).toEqual([
      { id: 'b', __score: 8 },
      { id: 'a', __score: 2 },
      { id: 'c', __score: 0 },
    ]);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('does not toast when an optional jira link 404s', () => {
    let settled = 'pending';
    service.jiraGetIssueLink('issue-1').subscribe({
      next: () => {
        settled = 'value';
      },
      complete: () => {
        if (settled === 'pending') {
          settled = 'empty';
        }
      },
    });

    notFound('http://localhost/api/jira/v1/issue/issue-1/link');

    expect(toastError).not.toHaveBeenCalled();
    expect(settled).toBe('empty');
  });

  it('does not toast when the optional documents list 404s', () => {
    let settled = 'pending';
    service.docsListDocuments('issue-1').subscribe({
      next: () => {
        settled = 'value';
      },
      complete: () => {
        if (settled === 'pending') {
          settled = 'empty';
        }
      },
    });

    const req = http.expectOne(
      (request) =>
        request.url === 'http://localhost/api/documents/v1/documents',
    );
    expect(req.request.params.get('issue_id')).toBe('issue-1');
    req.flush(
      { message: 'Not Found' },
      { status: 404, statusText: 'Not Found' },
    );

    expect(toastError).not.toHaveBeenCalled();
    expect(settled).toBe('empty');
  });

  it('still toasts Not Found when the issue itself is missing', () => {
    service.getIssue('missing').subscribe();
    notFound('http://localhost/api/core/v1/issue/missing');
    expect(toastError).toHaveBeenCalledWith('Not Found');
  });

  it('emits an empty filter list when saved queries fail to load', () => {
    let list: unknown = 'pending';
    service.getSearchQueries().subscribe((value) => {
      list = value;
    });

    const req = http.expectOne('http://localhost/api/core/v1/search/query');
    req.flush(
      {
        message: 'Internal Server Error',
        error:
          'error decoding key update: cannot decode embedded document into a time.Time',
      },
      { status: 500, statusText: 'Internal Server Error' },
    );

    expect(list).toEqual([]);
    expect(toastError).not.toHaveBeenCalled();
  });
});
