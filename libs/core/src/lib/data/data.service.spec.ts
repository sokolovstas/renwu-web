import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RwToastService } from '@renwu/components';

import { RwInstanceAccess } from '../instance/instance-access';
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

  it('does not contact disabled integrations and updates access on a live denial', () => {
    service.aiLoadSettings().subscribe();
    service.jiraLoadSettings().subscribe();
    http.expectNone(() => true);
    service.getCurrentUser().subscribe();
    http.expectOne('http://localhost/api/core/v1/user/current').flush({
      user: { id: 'u' },
      instance_id: 'a',
      features: { ai: true, jira: true },
    });
    service.aiLoadSettings().subscribe();
    http
      .expectOne('http://localhost/api/ai/v1/settings')
      .flush(
        { message: 'instance_feature_disabled' },
        { status: 403, statusText: 'Forbidden' },
      );
    service.aiLoadSettings().subscribe();
    http.expectNone(() => true);
    expect(TestBed.inject(RwInstanceAccess).jira()).toBe(true);
    expect(toastError).not.toHaveBeenCalled();
  });

  it('only sends editable instance fields and preserves 409 for the editor', () => {
    const record = {
      id: 'other',
      company: 'Other',
      status: 'active' as const,
      revision: 3,
      features: { ai: true, jira: false },
      created: 'today',
      owner: 'hidden',
    };
    const error = jest.fn();
    service.updateInstance(record.id, record).subscribe({ error });
    const req = http.expectOne('http://localhost/api/core/v1/instances/other');
    expect(req.request.method).toBe('PUT');
    expect(req.request.withCredentials).toBe(true);
    expect(req.request.body).toEqual({
      company: 'Other',
      status: 'active',
      revision: 3,
      features: { ai: true, jira: false },
    });
    req.flush(
      { error: 'instance_changed' },
      { status: 409, statusText: 'Conflict' },
    );
    expect(error.mock.calls[0][0].status).toBe(409);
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
    TestBed.inject(RwInstanceAccess).setCurrent({
      user: { id: 'u' },
      instance_id: 'a',
      features: { jira: true },
    });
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

  it.each([403, 404, 410, 503])(
    'distinguishes removed tasks from temporary failures during a live read (%i)',
    (status) => {
      const result = jest.fn();
      service.getIssueSnapshot('current').subscribe(result);
      const request = http.expectOne(
        'http://localhost/api/core/v1/issue/current',
      );
      expect(request.request.withCredentials).toBe(true);
      request.flush({}, { status, statusText: 'Test response' });
      if (status === 503) expect(result).not.toHaveBeenCalled();
      else expect(result).toHaveBeenCalledWith(null);
      expect(toastError).not.toHaveBeenCalled();
    },
  );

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
