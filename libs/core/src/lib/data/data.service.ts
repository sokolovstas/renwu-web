import {
  HttpClient,
  HttpErrorResponse,
  HttpHeaders,
  HttpParams,
} from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
// import { captureException } from '@sentry/browser';
import { TranslocoService } from '@jsverse/transloco';
import { RwToastService } from '@renwu/components';
import { JSONUtils } from '@renwu/utils';
import { EMPTY, Observable, Observer, Subject, of, throwError } from 'rxjs';
import {
  buffer,
  catchError,
  debounceTime,
  defaultIfEmpty,
  finalize,
  map,
  mergeMap,
  switchMap,
  take,
  tap,
} from 'rxjs/operators';
import { BacklogStat, Container } from '../container/container.model';
import { Milestone } from '../container/milestone.model';
import { TeamBalance, TeamBalanceEntry } from '../container/team-balance.model';
import {
  Attachment,
  Issue,
  IssueChangeEvent,
  IssueChilds,
  IssueElapsedTime,
  IssueExistResponse,
  IssueGroup,
  IssueTodo,
  TimeLog,
} from '../issue/issue.model';
import {
  InstanceEdit,
  InstanceSettings,
  RwInstanceAccess,
} from '../instance/instance-access';
import { Loader, RwLoaderService } from '../loader/loader.service';
import {
  SavedSearchQuery,
  SearchHistory,
  SearchQuery,
  SearchResponse,
} from '../search/search.model';
import { ListOptions, ListOptionsFilters } from '../search/sort.model';
import { RW_CORE_SETTINGS, RwCoreSettings } from '../settings-token';
import {
  DictionariesDestinations,
  DictionariesTypes,
  HolidayCalendar,
  Priority,
  Status,
  Type,
  Workflow,
  WorkflowTransition,
} from '../settings/dictionary.model';
import { UserSettingsServer } from '../settings/settings.model';
import {
  CurrentUser,
  User,
  UserType,
  UserWorkload,
  UserWorkloadIssues,
} from '../user/user.model';
import {
  BoardBucketsRequest,
  BoardBucketsResponse,
  BoardGroupsConfigServer,
} from './board.model';
import { Dashboard } from './dashboard.model';
import {
  OptionsResponse,
  ResponseOk,
  ResultOK,
  SortData,
  StringResult,
  SystemSettings,
} from './common.model';
import {
  AIConfigBundle,
  AICreateRunnerResponse,
  AIJob,
  AIOpenCodeModel,
  AIProviderInfo,
  AIRunner,
  AISessionRefreshResult,
  AISettings,
  AISkill,
  AIWorkflow,
  AIWorkspace,
} from './ai.model';
import {
  RwDocument,
  RwDocumentRevision,
  RwDocumentStepsResponse,
  RwDocumentSubmitStepsRequest,
} from './documents.model';
import {
  JiraConfigBundle,
  JiraDiffRequest,
  JiraImportByKeyResult,
  JiraIssueDiff,
  JiraIssueLink,
  JiraSettings,
  JiraSyncBatchRequest,
  JiraUserCredentials,
  JiraUserEmail,
} from './jira.model';
import { FileUpload, FileWithName } from './upload';

export type DataObject = Record<string, unknown> | Array<unknown> | unknown;
export type ParamsObject = { [param: string]: string | ReadonlyArray<string> };

@Injectable({
  providedIn: 'root',
})
export class RwDataService {
  private http = inject(HttpClient);
  private readonly access = inject(RwInstanceAccess);
  private toastService = inject(RwToastService);
  private loaderService = inject(RwLoaderService);
  private settings = inject<RwCoreSettings>(RW_CORE_SETTINGS);

  transloco = inject(TranslocoService);

  headers: { [name: string]: string | string[] };

  unauthHandler: (err: HttpErrorResponse) => void;

  issuesByKeyBuffer: Subject<string>;
  issuesByKeyBufferResult: Subject<Issue[]>;

  issuesByIdBuffer: Subject<string>;
  issuesByIdBufferResult: Subject<Issue[]>;

  constructor() {
    this.headers = {
      'Content-Type': 'application/json',
    };
  }

  private redirectToLogin(): void {
    const location = globalThis.location;
    if (!location) {
      return;
    }
    if (location.href.startsWith(this.settings.siteLoginUrl)) {
      return;
    }
    const redirect = encodeURIComponent(location.href);
    location.assign(`${this.settings.siteLoginUrl}?redirect=${redirect}`);
  }

  catchHandler(
    err: HttpErrorResponse,
    loader: Loader,
    background: boolean,
  ): Observable<never> {
    if (loader) {
      loader.setProgress(100);
    }
    if (
      err.status === 403 &&
      err.error?.message === 'instance_feature_disabled'
    ) {
      if (err.url?.startsWith(this.settings.jiraApiUrl + '/'))
        this.access.disable('jira');
      if (err.url?.startsWith(this.settings.aiApiUrl + '/'))
        this.access.disable('ai');
      return EMPTY;
    }
    if (err.status === 401) {
      if (this.unauthHandler) {
        this.unauthHandler(err);
      } else {
        this.redirectToLogin();
      }
      return throwError(err);
    } else {
      if (!err.url) {
        this.toastService.error(this.transloco.translate('core.no-connection'));
      } else {
        const error = this.formatHttpErrorMessage(err);
        if (!background) {
          this.toastService.error(error);
        }
      }
      return EMPTY;
    }
    return throwError(err);
  }

  /** Prefer Jira errorMessages/errors or Echo {message}; avoid dumping opaque bodies. */
  formatHttpErrorMessage(err: HttpErrorResponse): string {
    const formatted = this.formatJiraLikeError(err.error);
    if (formatted) {
      return formatted;
    }
    if (err.status) {
      return `${err.status}${err.statusText ? ' ' + err.statusText : ''}`;
    }
    return `${err.status} - ${err.url}`;
  }

  private formatJiraLikeError(raw: unknown): string {
    if (raw == null) {
      return '';
    }
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (!trimmed) {
        return '';
      }
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          return this.formatJiraLikeError(JSON.parse(trimmed));
        } catch {
          return trimmed.length > 400 ? trimmed.slice(0, 400) + '…' : trimmed;
        }
      }
      return trimmed.length > 400 ? trimmed.slice(0, 400) + '…' : trimmed;
    }
    if (typeof raw !== 'object') {
      return String(raw);
    }
    const body = raw as {
      message?: unknown;
      errorMessages?: unknown;
      errors?: Record<string, unknown>;
    };
    const parts: string[] = [];
    if (Array.isArray(body.errorMessages)) {
      for (const m of body.errorMessages) {
        if (typeof m === 'string' && m.trim()) {
          parts.push(m.trim());
        }
      }
    }
    if (body.errors && typeof body.errors === 'object') {
      for (const [field, msg] of Object.entries(body.errors)) {
        if (typeof msg === 'string' && msg.trim()) {
          parts.push(`${field}: ${msg.trim()}`);
        }
      }
    }
    if (parts.length) {
      return parts.join('; ');
    }
    if (typeof body.message === 'string' && body.message.trim()) {
      return this.formatJiraLikeError(body.message);
    }
    return '';
  }

  finallyHandler(loader: Loader): void {
    if (loader) {
      loader.setProgress(100);
    }
  }

  sendToAPI<T>(
    method: string,
    url: string,
    data: DataObject | ParamsObject = null,
    background = false,
  ): Observable<T> {
    let loader: Loader;
    if (!background) {
      loader = this.loaderService.setLoader();
    }
    const options = {
      headers: new HttpHeaders(this.headers),
      withCredentials: true,
      params: new HttpParams(),
    };

    // console.log(this.settings.rootApiUrl + url, data, options);

    switch (method) {
      case 'get':
        options.params = new HttpParams({ fromObject: data as ParamsObject });
        return this.http.get<T>(this.settings.rootApiUrl + url, options).pipe(
          catchError((err: unknown) =>
            this.catchHandler(err as HttpErrorResponse, loader, background),
          ),
          finalize(() => this.finallyHandler(loader)),
        );
      case 'paged':
        options.params = new HttpParams({ fromObject: data as ParamsObject });
        return this.http.get<T>(this.settings.rootApiUrl + url, options).pipe(
          catchError((err: unknown) =>
            this.catchHandler(err as HttpErrorResponse, loader, background),
          ),
          finalize(() => this.finallyHandler(loader)),
        );
      case 'put':
        return this.http
          .put<T>(this.settings.rootApiUrl + url, data, options)
          .pipe(
            catchError((err: unknown) =>
              this.catchHandler(err as HttpErrorResponse, loader, background),
            ),
            finalize(() => this.finallyHandler(loader)),
          );
      case 'post':
        return this.http
          .post<T>(this.settings.rootApiUrl + url, data, options)
          .pipe(
            catchError((err: unknown) =>
              this.catchHandler(err as HttpErrorResponse, loader, background),
            ),
            finalize(() => this.finallyHandler(loader)),
          );
      case 'delete':
        return this.http
          .delete<T>(this.settings.rootApiUrl + url, options)
          .pipe(
            catchError((err: unknown) =>
              this.catchHandler(err as HttpErrorResponse, loader, background),
            ),
            finalize(() => this.finallyHandler(loader)),
          );
    }
    return EMPTY;
  }

  getVersion(): Observable<string> {
    return this.http.get(`/version.txt?${new Date().getTime()}`, {
      responseType: 'text',
    });
  }

  /// /////////////////////////////////////////////////////
  // CONTAINER
  /// /////////////////////////////////////////////////////

  getContainers(
    filters: Record<string, unknown> = {},
  ): Observable<Container[]> {
    return this.sendToAPI<Container[]>(
      'get',
      `/container?${this.serializeParams(filters)}`,
    );
  }
  getContainer(id: string): Observable<Container> {
    return this.sendToAPI<Container>('get', `/container/${id}`);
  }
  getContainerIssueList(
    id: string,
    filters: ListOptionsFilters,
  ): Observable<Issue[]> {
    return this.sendToAPI<Issue[]>(
      'get',
      `/container/${id}/issues_list?${this.serializeParams(filters as any)}`,
    );
  }
  getContainerIssueTree(
    id: string,
    filters: ListOptionsFilters,
  ): Observable<Issue[]> {
    return this.sendToAPI(
      'get',
      `/container/${id}/issues_tree?${this.serializeParams(filters as any)}`,
    );
  }
  getContainerIssueTreeGrouped(
    id: string,
    group_by: string,
    filters: Omit<ListOptionsFilters, 'sort'> & {
      group_by?: string;
      hierarchy?: string;
      sort?: string;
      q?: string;
      query?: string;
      query_hash?: string;
    },
  ): Observable<IssueGroup[]> {
    const params = { ...filters };
    if (group_by && group_by !== 'none') {
      params.group_by = group_by;
    } else {
      delete params.group_by;
    }
    return this.sendToAPI<IssueGroup[]>(
      'get',
      `/container/${id}/issues_tree_grouped?${this.serializeParams(
        params as any,
      )}`,
    );
  }
  addContainer(container: Container): Observable<Container> {
    return this.sendToAPI('post', '/container', container as DataObject);
  }
  saveContainer(id: string, container: Container): Observable<Container> {
    return this.sendToAPI('put', `/container/${id}`, container as DataObject);
  }
  deleteContainer(id: string): Observable<ResponseOk> {
    return this.sendToAPI('delete', `/container/${id}`);
  }
  testUniqueContainerKey(key: string, id?: string): Observable<boolean> {
    return this.sendToAPI<StringResult>(
      'put',
      `/container/test_unique_key?id=${id || ''}&key=${key}`,
    ).pipe(map((data) => data.result === ResultOK));
  }
  getBacklogStat(id: string): Observable<BacklogStat> {
    return this.sendToAPI('post', '/stat/backlog', { container_id: id });
  }

  // ISSUES

  getIssue(id: string): Observable<Issue> {
    return this.sendToAPI('get', `/issue/${id}`);
  }
  // A task may have been removed or become inaccessible during an outage.
  // Keep the current form on transient errors; close only on a definitive response.
  getIssueSnapshot(id: string): Observable<Issue | null> {
    return this.http
      .get<Issue>(
        this.settings.rootApiUrl + '/issue/' + encodeURIComponent(id),
        {
          headers: new HttpHeaders(this.headers),
          withCredentials: true,
        },
      )
      .pipe(
        catchError((error: HttpErrorResponse) =>
          [403, 404, 410].includes(error.status)
            ? of(null)
            : this.catchHandler(error, undefined, true),
        ),
      );
  }
  getIssueBackground(id: string): Observable<Issue> {
    return this.sendToAPI('get', `/issue/${id}`, undefined, true);
  }
  private getIssuesByKeyBuffer(): Subject<string> {
    if (!this.issuesByKeyBuffer) {
      const bufferResult = new Subject<Issue[]>();
      const bufferSubject = new Subject<string>();

      this.issuesByKeyBuffer = bufferSubject;
      this.issuesByKeyBufferResult = bufferResult;
      this.issuesByKeyBuffer
        .pipe(
          buffer(bufferSubject.pipe(debounceTime(150))),
          take(1),
          tap(() => {
            this.issuesByKeyBuffer = undefined;
          }),
          map((results) => new Set(results)),
          mergeMap((set: Set<string>) =>
            this.sendToAPI<{ result: Issue[] }>(
              'post',
              '/issues',
              { keys: [...set] },
              true,
            ),
          ),
          map((response) => response?.result ?? []),
          defaultIfEmpty([] as Issue[]),
        )
        .subscribe(bufferResult);
    }
    return this.issuesByKeyBuffer;
  }
  private getIssuesByIdBuffer(): Subject<string> {
    if (!this.issuesByIdBuffer) {
      const bufferResult = new Subject<Issue[]>();
      const bufferSubject = new Subject<string>();

      this.issuesByIdBuffer = bufferSubject;
      this.issuesByIdBufferResult = bufferResult;
      this.issuesByIdBuffer
        .pipe(
          buffer(bufferSubject.pipe(debounceTime(150))),
          take(1),
          tap(() => {
            this.issuesByIdBuffer = undefined;
          }),
          map((results) => {
            return new Set(results);
          }),
          switchMap((set: Set<string>) => {
            return this.sendToAPI<{ result: Issue[] }>(
              'post',
              '/issues',
              { ids: [...set] },
              true,
            );
          }),
          map((response) => response?.result ?? []),
          defaultIfEmpty([] as Issue[]),
        )
        .subscribe(bufferResult);
    }
    return this.issuesByIdBuffer;
  }
  getIssuesByKeyBackgroundBuffered(key: string): Observable<Issue> {
    this.getIssuesByKeyBuffer().next(key);
    return this.issuesByKeyBufferResult.pipe(
      map((issues) => {
        const item = issues.find((i) => i.key === key);
        if (item) {
          return item;
        }
        return null;
      }),
      take(1),
    );
  }
  getIssuesByIDBackgroundBuffered(id: string): Observable<Issue> {
    this.getIssuesByIdBuffer().next(id);
    return this.issuesByIdBufferResult.pipe(
      map((issues) => {
        const item = issues.find((i) => i.id === id);
        if (item) {
          return item;
        }
        return null;
      }),
    );
  }
  getIssueList(filters: ListOptions): Observable<Issue[]> {
    return this.sendToAPI<Issue[]>(
      'get',
      `/issue?query_hash=${filters.hash}&query=${filters.queryString}`,
    );
  }
  getIssueTransitions(id: string): Observable<WorkflowTransition[]> {
    return this.sendToAPI('get', `/issue/${id}/transitions`);
  }
  getChildIssues(id: string): Observable<IssueChilds> {
    return this.sendToAPI('get', `/issue/${id}/childs`);
  }
  addIssue(issue: Issue): Observable<Issue> {
    return this.sendToAPI('post', '/issue', issue as DataObject);
  }
  saveIssue(id: string, issue: Issue): Observable<Issue> {
    return this.sendToAPI('put', `/issue/${id}`, issue as DataObject);
  }
  logIssueTime(id: string, log: TimeLog): Observable<Issue> {
    return this.sendToAPI<Issue>(
      'post',
      `/issue/${id}/logtime`,
      log as DataObject,
    );
  }
  deleteIssue(id: string): Observable<void> {
    return this.sendToAPI('delete', `/issue/${id}`);
  }
  addFavoriteIssue(id: string): Observable<ResponseOk> {
    return this.sendToAPI('put', `/issue/${id}/fav`);
  }
  deleteFavoriteIssue(id: string): Observable<ResponseOk> {
    return this.sendToAPI('delete', `/issue/${id}/fav`);
  }
  changeStatusIssue(id: string, status: Status): Observable<ResponseOk> {
    return this.sendToAPI('post', `/issue/${id}/transit`, status);
  }
  deleteIssueAttachment(
    id: string,
    attachment_id: string,
  ): Observable<ResponseOk> {
    return this.sendToAPI('delete', `/issue/${id}/attachment/${attachment_id}`);
  }
  getIssueExists(id: string): Observable<boolean> {
    return this.sendToAPI<IssueExistResponse>(
      'get',
      `/issue_exists/${id}`,
    ).pipe(map((r) => r.result));
  }
  getIssueElapsedTime(id: string): Observable<IssueElapsedTime> {
    return this.sendToAPI<IssueElapsedTime>(
      'post',
      `/issue/${id}/elapsed_time`,
    );
  }
  addInIssueWatchers(id: string) {
    return this.sendToAPI('put', `/issue/${id}/watch`);
  }
  removeFromIssueWatchers(id: string) {
    return this.sendToAPI('delete', `/issue/${id}/watch`);
  }
  addIssueAttachment(id: string, attachment: Attachment): Observable<Issue> {
    return this.getIssue(id).pipe(
      switchMap((issue) => {
        const saveIssue: Issue = {};
        saveIssue.attachments = JSONUtils.jsonClone<Array<Attachment>>(
          issue.attachments || [],
        );
        saveIssue.attachments.push(attachment);
        return this.saveIssue(id, saveIssue);
      }),
    );
  }

  // SETTINGS

  getIssueStatus(filters: Record<string, unknown>): Observable<Status[]> {
    return this.sendToAPI(
      'get',
      `/dictionary/status?${this.serializeParams(filters)}`,
    );
  }
  getIssueType(filters: Record<string, unknown>): Observable<Type[]> {
    return this.sendToAPI(
      'get',
      `/dictionary/type?${this.serializeParams(filters)}`,
    );
  }
  getIssuePriority(filters: Record<string, unknown>): Observable<Priority[]> {
    return this.sendToAPI(
      'get',
      `/dictionary/priority?${this.serializeParams(filters)}`,
    );
  }

  // MILESTONES

  getMilestones(
    containerId?: string,
    archived?: boolean,
  ): Observable<Milestone[]> {
    if (containerId) {
      return this.sendToAPI<Milestone[]>(
        'get',
        `/container/${containerId}/milestone`,
        archived !== undefined ? { archived: archived } : {},
      );
    }
    return this.sendToAPI<Milestone[]>(
      'get',
      `/milestone`,
      archived !== undefined ? { archived: archived } : {},
    );
  }
  getMilestone(id: string): Observable<Milestone> {
    return this.sendToAPI('get', `/milestone/${id}`);
  }
  addMilestone(
    containerId: string,
    milestone: Milestone,
  ): Observable<Milestone> {
    return this.sendToAPI(
      'post',
      `/container/${containerId}/milestone`,
      milestone,
    );
  }
  saveMilestone(id: string, milestone: Milestone): Observable<Milestone> {
    return this.sendToAPI('put', `/milestone/${id}`, milestone);
  }
  deleteMilestone(id: string): Observable<void> {
    return this.sendToAPI('delete', `/milestone/${id}`);
  }
  archiveMilestone(milestoneId: string): Observable<boolean> {
    return this.sendToAPI<ResponseOk>(
      'post',
      `/milestone/${milestoneId}/archive`,
    ).pipe(map((r) => r.result === ResultOK));
  }
  unarchiveMilestone(milestoneId: string): Observable<boolean> {
    return this.sendToAPI<ResponseOk>(
      'post',
      `/milestone/${milestoneId}/unarchive`,
    ).pipe(map((r) => r.result === ResultOK));
  }
  sortMilestones(containerId: string, sort: SortData): Observable<ResponseOk> {
    return this.sendToAPI(
      'post',
      `/container/${containerId}/milestone/set_sort`,
      sort,
    );
  }
  getMilestoneIssuesList(id: string): Observable<Issue[]> {
    return this.sendToAPI('get', `/milestone/${id}/issues`);
  }
  getMilestoneActiveList(id: string): Observable<Issue[]> {
    return this.sendToAPI<Issue[]>('get', `/milestone/${id}/active_issues`);
  }

  // USERS

  getCurrentUser(): Observable<CurrentUser> {
    return this.sendToAPI<CurrentUser>('get', '/user/current').pipe(
      tap((current) => this.access.setCurrent(current)),
    );
  }

  // Keep errors visible to the editor, especially conflicts with another admin.
  getInstances(): Observable<InstanceSettings[]> {
    return this.http
      .get<
        InstanceSettings[]
      >(`${this.settings.rootApiUrl}/instances`, { withCredentials: true })
      .pipe(
        tap((rows) =>
          this.access.applySettings(
            rows.find((row) => row.id === this.access.instanceId()),
          ),
        ),
      );
  }

  updateInstance(
    id: string,
    change: InstanceEdit,
  ): Observable<InstanceSettings> {
    const { company, status, revision, features } = change;
    return this.http
      .put<InstanceSettings>(
        `${this.settings.rootApiUrl}/instances/${encodeURIComponent(id)}`,
        {
          company,
          status,
          revision,
          features: { ai: features.ai, jira: features.jira },
        },
        { withCredentials: true },
      )
      .pipe(tap((saved) => this.access.applySettings(saved)));
  }

  getUserWorkload(
    id: string,
    filters: ListOptionsFilters,
  ): Observable<UserWorkload> {
    return this.sendToAPI(
      'get',
      `/user/${id}/workload?${this.serializeParams(filters as any)}`,
    );
  }
  getUserWorkloadIssues(
    id: string,
    filters: ListOptionsFilters,
  ): Observable<UserWorkloadIssues> {
    return this.sendToAPI(
      'get',
      `/user/${id}/workload_issues?${this.serializeParams(filters as any)}`,
    );
  }

  getUsers(filters: {
    type?: UserType[];
    showDeleted?: boolean;
  }): Observable<User[]> {
    return this.sendToAPI(
      'get',
      `/user?${this.serializeParams(filters as any)}`,
    );
  }
  getUser(id: string): Observable<User> {
    return this.sendToAPI('get', `/user/${id}`);
  }
  getUserByUsername(username: string): Observable<User> {
    return this.sendToAPI('get', `/user_by_name/${username}`);
  }
  addUser(user: User): Observable<User> {
    return this.sendToAPI('post', '/user', user);
  }
  saveUser(id: string, user: User): Observable<User> {
    return this.sendToAPI<User>('put', `/user/${id}`, user);
  }
  deleteUser(id: string): Observable<ResponseOk> {
    return this.sendToAPI('delete', `/user/${id}`);
  }
  getUserTasks(
    filterName: 'reported' | 'recent' | 'watcher' | 'fav' | 'todo',
    id?: string,
  ): Observable<Issue[]> {
    if (id) {
      return this.sendToAPI<Issue[]>('get', `/user/${id}/issues/${filterName}`);
    }
    return this.sendToAPI<Issue[]>('get', `/user/issues/${filterName}`);
  }
  inviteNewUser(user: User): Observable<User> {
    return this.sendToAPI('post', '/user/invite', user);
  }
  inviteOldUser(id: string, user: User): Observable<User> {
    return this.sendToAPI('put', `/user/${id}/invite`, user);
  }
  getUserLastActivity(id?: string): Observable<IssueChangeEvent[]> {
    if (id) {
      return this.sendToAPI<IssueChangeEvent[]>(
        'get',
        `/user/${id}/last_activity`,
      );
    }
    return this.sendToAPI<IssueChangeEvent[]>('get', '/user/last_activity');
  }
  getUserSettings(id: string): Observable<UserSettingsServer> {
    return this.sendToAPI('get', `/user/${id || 'current'}/settings`);
  }
  saveUserSettings(
    id: string,
    settings: UserSettingsServer,
  ): Observable<UserSettingsServer> {
    return this.sendToAPI(
      'post',
      `/user/${id || 'current'}/settings`,
      settings,
    );
  }
  checkUser(user: {
    id?: string;
    username?: string;
    email?: string;
  }): Observable<StringResult> {
    return this.sendToAPI(
      'post',
      `/user/check_user?${this.serializeParams(user)}`,
    );
  }
  getInviteToken(id: string): Observable<{ invite_token: string }> {
    return this.sendToAPI('get', `/user/${id}/invite_token`);
  }
  restoreUser(id: string): Observable<ResponseOk> {
    return this.sendToAPI('post', `/user/${id}/restore`);
  }

  getTeamBalance(id: string): Observable<TeamBalanceEntry[]> {
    return this.sendToAPI<{ result: TeamBalance }>(
      'get',
      `/user/${id}/team_balance`,
    ).pipe(map((data) => data.result));
  }
  saveTeamBalance(id: string, data: TeamBalance): Observable<ResponseOk> {
    return this.sendToAPI('post', `/user/${id}/team_balance`, data);
  }

  // ATTACHMENT ISSUE
  postAttachmentUploadIssue(file: FileWithName): Observable<FileUpload> {
    return this.postUpload(file, '/attachment/upload');
  }

  // ATTACHMENT AVATAR
  postAttachmentUploadAvatar(file: FileWithName): Observable<FileUpload> {
    return this.postUpload(file, '/user/avatar');
  }

  deleteAvatar(): Observable<ResponseOk> {
    return this.sendToAPI('delete', '/user/avatar');
  }

  // ATTACHMENT
  postUpload(file: FileWithName, url: string): Observable<FileUpload> {
    const loader: Loader = this.loaderService.setLoader();
    let observerLocal: Observer<FileUpload>;
    let fileOut: FileUpload = {
      file_name: file.fileName || file.file.name,
      __progress: 0,
    } as FileUpload;
    const results = new Observable((observer: Observer<FileUpload>) => {
      observerLocal = observer;
      observerLocal.next(fileOut);
    });
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append('file', file.file, file.fileName);
    xhr.open('post', this.settings.rootApiUrl + url, true);
    xhr.withCredentials = true;
    xhr.addEventListener(
      'load',
      (data) => {
        loader.setProgress(100);
        if (xhr.status === 413) {
          fileOut.__error = data;
          observerLocal.error(fileOut);
        } else {
          try {
            fileOut = JSONUtils.parse<FileUpload>(xhr.response as string);
          } catch (e) {
            fileOut.__error = data;
            observerLocal.error(fileOut);
          }
          if (fileOut) {
            fileOut.__progress = 100;
            fileOut.__loaded = true;
            observerLocal.next(fileOut);
          }
        }
      },
      false,
    );
    xhr.upload.addEventListener(
      'progress',
      (data) => {
        if (data.lengthComputable) {
          fileOut.__progress = Math.round((data.loaded * 100) / data.total);
          observerLocal.next(fileOut);
        }
      },
      false,
    );
    xhr.addEventListener(
      'error',
      (error) => {
        loader.setProgress(100);
        fileOut.__error = error;
        observerLocal.error(fileOut);
      },
      false,
    );
    xhr.addEventListener(
      'abort',
      (error) => {
        loader.setProgress(100);
        fileOut.__error = error;
        observerLocal.error(fileOut);
      },
      false,
    );
    xhr.addEventListener(
      'timeout',
      (error) => {
        loader.setProgress(100);
        fileOut.__error = error;
        observerLocal.error(fileOut);
      },
      false,
    );
    xhr.send(formData);
    return results;
  }
  postAttachmentDelete(attachment: Attachment): Observable<ResponseOk> {
    return this.sendToAPI<ResponseOk>('post', '/attachment/delete', attachment);
  }
  postAttachmentUpdate(attachment: Attachment): Observable<Attachment> {
    return this.sendToAPI<Attachment>('post', '/attachment/upload', attachment);
  }

  // HOLIDAYS
  getHolidayCalendarList(): Observable<HolidayCalendar[]> {
    return this.sendToAPI<HolidayCalendar[]>('get', '/holidays');
  }
  getHolidayCalendar(id: string): Observable<HolidayCalendar> {
    return this.sendToAPI<HolidayCalendar>('get', `/holidays/${id}`);
  }
  addHolidayCalendar(
    daysHoliday: HolidayCalendar,
  ): Observable<HolidayCalendar> {
    return this.sendToAPI<HolidayCalendar>('post', '/holidays', daysHoliday);
  }
  setHolidayCalendar(
    id: string,
    daysHoliday: HolidayCalendar,
  ): Observable<HolidayCalendar> {
    return this.sendToAPI('put', `/holidays/${id}`, daysHoliday);
  }
  deleteHolidayGraph(id: string): Observable<void> {
    return this.sendToAPI<void>('delete', `/holidays/${id}`);
  }

  // DICTIONARIES
  getDictionaryOptions<T extends DictionariesTypes>(
    destination: DictionariesDestinations,
    id: string | number = '',
    requestFilters: Record<string, unknown> = {},
    page = 1,
  ): Observable<OptionsResponse<T>> {
    return this.sendToAPI<OptionsResponse<T>>(
      'paged',
      `/${destination.replace(
        ':id',
        id.toString(),
      )}?format=options&page=${page}&${this.serializeParams(requestFilters)}`,
    ).pipe(
      map((r) => ({
        results: (r.results || r) as T[],
        next: r.next,
        count: r.count,
        previous: r.previous,
      })),
    );
  }

  getDictionary<T>(name: string): Observable<T[]> {
    return this.sendToAPI<T[]>('paged', `/${name}`).pipe(
      map((array) => array || []),
    );
  }

  saveDictionary<T>(name: string, dict: T[]): Observable<T[]> {
    return this.sendToAPI('post', `/${name}`, dict);
  }

  // WORKFLOWS

  getWorkflows(): Observable<Workflow[]> {
    return this.sendToAPI<{ _id: string; data: Workflow[] }>(
      'get',
      '/settings/workflow',
    ).pipe(map((value) => value.data || []));
  }
  getWorkflow(id: string): Observable<Workflow> {
    return this.sendToAPI<Workflow>('get', `/settings/workflow/${id}`);
  }
  saveWorkflow(id: string, workflow: Workflow): Observable<ResponseOk> {
    return this.sendToAPI<ResponseOk>(
      'post',
      `/settings/workflow/${id}`,
      workflow,
    );
  }

  // BOARDS

  getBoards(): Observable<BoardGroupsConfigServer[]> {
    return this.sendToAPI<BoardGroupsConfigServer[]>('get', '/board');
  }
  saveBoard(
    board: BoardGroupsConfigServer,
  ): Observable<BoardGroupsConfigServer> {
    return this.sendToAPI<BoardGroupsConfigServer>(
      'put',
      `/board/${board.id}`,
      board,
    );
  }
  addBoard(
    board: BoardGroupsConfigServer,
  ): Observable<BoardGroupsConfigServer> {
    return this.sendToAPI<BoardGroupsConfigServer>('post', '/board', board);
  }
  deleteBoard(id: string): Observable<ResponseOk> {
    return this.sendToAPI<ResponseOk>('delete', `/board/${id}`);
  }

  getDashboards(): Observable<Dashboard[]> {
    return this.sendToAPI<Dashboard[]>('get', '/dashboard');
  }
  getDashboard(id: string): Observable<Dashboard> {
    return this.sendToAPI<Dashboard>('get', `/dashboard/${id}`);
  }
  saveDashboard(dashboard: Dashboard): Observable<Dashboard> {
    return this.sendToAPI<Dashboard>(
      'put',
      `/dashboard/${dashboard.id}`,
      dashboard,
    );
  }
  addDashboard(dashboard: Dashboard): Observable<Dashboard> {
    return this.sendToAPI<Dashboard>('post', '/dashboard', dashboard);
  }
  deleteDashboard(id: string): Observable<ResponseOk> {
    return this.sendToAPI<ResponseOk>('delete', `/dashboard/${id}`);
  }

  // BOARDS

  getPersonalTodos(): Observable<IssueTodo[]> {
    return this.sendToAPI<IssueTodo[]>('get', '/user/personal_todo');
  }
  savePersonalTodos(todos: IssueTodo[]): Observable<IssueTodo[]> {
    return this.sendToAPI<IssueTodo[]>('post', '/user/personal_todo', todos);
  }

  // SETTINGS

  getSettings(id: 'system'): Observable<SystemSettings>;
  getSettings(id: string): Observable<unknown> {
    return this.sendToAPI('get', `/settings/${id}`);
  }
  saveSettings(
    id: 'system',
    settings: SystemSettings,
  ): Observable<SystemSettings>;
  saveSettings(id: string, settings: unknown): Observable<unknown> {
    return this.sendToAPI('post', `/settings/${id}`, settings);
  }

  // Events
  getIssueEvents(id: string): Observable<IssueChangeEvent[]> {
    return this.sendToAPI<IssueChangeEvent[]>('get', `/issue/${id}/events`);
  }

  /**
   * Jira sync microservice HTTP helper.
   * Base URL: `RW_CORE_SETTINGS.jiraApiUrl` → `/api/jira/v1`.
   * Backend agent must match these paths (preferred). Transitional core
   * routes under `/api/core/v1/jira/*` are not used by the UI.
   */
  sendToJiraAPI<T>(
    method: 'get' | 'post' | 'put',
    url: string,
    data: DataObject | ParamsObject = null,
    background = false,
  ): Observable<T> {
    if (!this.access.jira()) return EMPTY;
    let loader: Loader;
    if (!background) {
      loader = this.loaderService.setLoader();
    }
    const options = {
      headers: new HttpHeaders(this.headers),
      withCredentials: true,
      params: new HttpParams(),
    };

    switch (method) {
      case 'get':
        options.params = new HttpParams({
          fromObject: (data || {}) as ParamsObject,
        });
        return this.http.get<T>(this.settings.jiraApiUrl + url, options).pipe(
          catchError((err: unknown) =>
            this.catchHandler(err as HttpErrorResponse, loader, background),
          ),
          finalize(() => this.finallyHandler(loader)),
        );
      case 'post':
        return this.http
          .post<T>(this.settings.jiraApiUrl + url, data, options)
          .pipe(
            catchError((err: unknown) =>
              this.catchHandler(err as HttpErrorResponse, loader, background),
            ),
            finalize(() => this.finallyHandler(loader)),
          );
      case 'put':
        return this.http
          .put<T>(this.settings.jiraApiUrl + url, data, options)
          .pipe(
            catchError((err: unknown) =>
              this.catchHandler(err as HttpErrorResponse, loader, background),
            ),
            finalize(() => this.finallyHandler(loader)),
          );
    }
    return EMPTY;
  }

  sendToAiAPI<T>(
    method: 'get' | 'post' | 'put' | 'delete',
    url: string,
    data: DataObject | ParamsObject = null,
  ): Observable<T> {
    if (!this.access.ai()) return EMPTY;
    const loader = this.loaderService.setLoader();
    const options = {
      headers: new HttpHeaders(this.headers),
      withCredentials: true,
      params: new HttpParams(),
    };
    // Mirror sendToJiraAPI: query params only for GET; body for POST/PUT.
    // Putting the JSON body into HttpParams breaks POST (booleans/numbers) and
    // swallows failures via catchHandler → EMPTY with no usable UI feedback.
    if (method === 'get') {
      options.params = new HttpParams({
        fromObject: (data || {}) as ParamsObject,
      });
      return this.http.get<T>(this.settings.aiApiUrl + url, options).pipe(
        catchError((err: unknown) =>
          this.catchHandler(err as HttpErrorResponse, loader, false),
        ),
        finalize(() => this.finallyHandler(loader)),
      );
    }
    if (method === 'post') {
      return this.http
        .post<T>(this.settings.aiApiUrl + url, data, options)
        .pipe(
          catchError((err: unknown) =>
            this.catchHandler(err as HttpErrorResponse, loader, false),
          ),
          finalize(() => this.finallyHandler(loader)),
        );
    }
    if (method === 'put') {
      return this.http.put<T>(this.settings.aiApiUrl + url, data, options).pipe(
        catchError((err: unknown) =>
          this.catchHandler(err as HttpErrorResponse, loader, false),
        ),
        finalize(() => this.finallyHandler(loader)),
      );
    }
    return this.http.delete<T>(this.settings.aiApiUrl + url, options).pipe(
      catchError((err: unknown) =>
        this.catchHandler(err as HttpErrorResponse, loader, false),
      ),
      finalize(() => this.finallyHandler(loader)),
    );
  }

  aiLoadSettings(): Observable<AISettings> {
    return this.sendToAiAPI('get', '/settings');
  }
  aiSaveSettings(data: AISettings): Observable<AISettings> {
    return this.sendToAiAPI('post', '/settings', data);
  }
  aiExportConfig(): Observable<AIConfigBundle> {
    return this.sendToAiAPI('get', '/config/export');
  }
  aiImportConfig(data: AIConfigBundle): Observable<AIConfigBundle> {
    return this.sendToAiAPI('post', '/config/import', data);
  }
  aiListProviders(): Observable<{ providers: AIProviderInfo[] }> {
    return this.sendToAiAPI('get', '/providers');
  }
  aiPromptPresets(): Observable<Record<string, string>> {
    return this.sendToAiAPI('get', '/prompt-presets');
  }
  aiListAgentModels(
    baseUrl?: string,
    provider?: string,
  ): Observable<{ models: AIOpenCodeModel[]; provider?: string }> {
    const params: Record<string, string> = {};
    if (baseUrl) {
      params['base_url'] = baseUrl;
    }
    if (provider) {
      params['provider'] = provider;
    }
    return this.sendToAiAPI('get', '/agent/models', params);
  }
  /** @deprecated Prefer aiListAgentModels. */
  aiListOpenCodeModels(
    baseUrl?: string,
  ): Observable<{ models: AIOpenCodeModel[] }> {
    return this.aiListAgentModels(baseUrl);
  }
  aiListWorkspaces(): Observable<AIWorkspace[]> {
    return this.sendToAiAPI('get', '/workspaces');
  }
  aiGetWorkspace(id: string): Observable<AIWorkspace> {
    return this.sendToAiAPI('get', `/workspaces/${id}`);
  }
  aiSaveWorkspace(data: AIWorkspace): Observable<AIWorkspace> {
    return data.id
      ? this.sendToAiAPI('put', `/workspaces/${data.id}`, data)
      : this.sendToAiAPI('post', '/workspaces', data);
  }
  aiDeleteWorkspace(id: string): Observable<unknown> {
    return this.sendToAiAPI('delete', `/workspaces/${id}`);
  }
  aiListSkills(): Observable<AISkill[]> {
    return this.sendToAiAPI('get', '/skills');
  }
  aiGetSkill(id: string): Observable<AISkill> {
    return this.sendToAiAPI('get', `/skills/${id}`);
  }
  aiSaveSkill(data: AISkill): Observable<AISkill> {
    return data.id
      ? this.sendToAiAPI('put', `/skills/${data.id}`, data)
      : this.sendToAiAPI('post', '/skills', data);
  }
  aiDeleteSkill(id: string): Observable<unknown> {
    return this.sendToAiAPI('delete', `/skills/${id}`);
  }
  aiListWorkflows(): Observable<AIWorkflow[]> {
    return this.sendToAiAPI('get', '/workflows');
  }
  aiGetWorkflow(id: string): Observable<AIWorkflow> {
    return this.sendToAiAPI('get', `/workflows/${id}`);
  }
  aiSaveWorkflow(data: AIWorkflow): Observable<AIWorkflow> {
    return data.id
      ? this.sendToAiAPI('put', `/workflows/${data.id}`, data)
      : this.sendToAiAPI('post', '/workflows', data);
  }
  aiDeleteWorkflow(id: string): Observable<unknown> {
    return this.sendToAiAPI('delete', `/workflows/${id}`);
  }
  aiListJobs(): Observable<AIJob[]> {
    return this.sendToAiAPI('get', '/jobs');
  }
  aiGetJob(id: string): Observable<AIJob> {
    return this.sendToAiAPI('get', `/jobs/${id}`);
  }
  aiRetryJob(id: string): Observable<AIJob> {
    return this.sendToAiAPI('post', `/jobs/${id}/retry`, {});
  }
  aiCancelJob(id: string): Observable<AIJob> {
    return this.sendToAiAPI('post', `/jobs/${id}/cancel`, {});
  }
  aiCleanupJobWorktree(id: string): Observable<AIJob> {
    return this.sendToAiAPI('post', `/jobs/${id}/cleanup-worktree`, {});
  }
  /** Re-apply last OpenCode assistant message without starting a new LLM turn. */
  aiApplySessionJob(id: string): Observable<AIJob> {
    return this.sendToAiAPI('post', `/jobs/${id}/apply-session`, {});
  }
  aiListRunners(): Observable<AIRunner[]> {
    return this.sendToAiAPI('get', '/runners');
  }
  /** Token is returned exactly once — the backend never exposes it again. */
  aiCreateRunner(name: string): Observable<AICreateRunnerResponse> {
    return this.sendToAiAPI('post', '/runners', { name });
  }
  aiRevokeRunner(id: string): Observable<unknown> {
    return this.sendToAiAPI('delete', `/runners/${id}`);
  }
  /** Chat `/refresh`: probe running agent session and extend wait budget. */
  aiRefreshIssueSession(issueId: string): Observable<AISessionRefreshResult> {
    return this.sendToAiAPI(
      'post',
      `/issues/${encodeURIComponent(issueId)}/session/refresh`,
      {},
    );
  }

  // DOCUMENTS — real-time collaborative docs (renwu.documents, base `/api/documents/v1`)
  sendToDocumentsAPI<T>(
    method: 'get' | 'post' | 'put' | 'delete',
    url: string,
    data: DataObject | ParamsObject = null,
    background = false,
  ): Observable<T> {
    let loader: Loader;
    if (!background) {
      loader = this.loaderService.setLoader();
    }
    const options = {
      headers: new HttpHeaders(this.headers),
      withCredentials: true,
      params: new HttpParams(),
    };
    if (method === 'get') {
      options.params = new HttpParams({
        fromObject: (data || {}) as ParamsObject,
      });
      return this.http
        .get<T>(this.settings.documentsApiUrl + url, options)
        .pipe(
          catchError((err: unknown) =>
            this.catchHandler(err as HttpErrorResponse, loader, background),
          ),
          finalize(() => this.finallyHandler(loader)),
        );
    }
    if (method === 'post') {
      return this.http
        .post<T>(this.settings.documentsApiUrl + url, data, options)
        .pipe(
          catchError((err: unknown) =>
            this.catchHandler(err as HttpErrorResponse, loader, background),
          ),
          finalize(() => this.finallyHandler(loader)),
        );
    }
    return this.http
      .delete<T>(this.settings.documentsApiUrl + url, options)
      .pipe(
        catchError((err: unknown) =>
          this.catchHandler(err as HttpErrorResponse, loader, background),
        ),
        finalize(() => this.finallyHandler(loader)),
      );
  }
  docsListDocuments(issueId?: string): Observable<RwDocument[]> {
    // The documents service is optional. A 404 must not toast "Not Found"
    // while a task (which only asks for a count) is opening.
    return this.sendToDocumentsAPI(
      'get',
      '/documents',
      issueId ? { issue_id: issueId } : undefined,
      true,
    );
  }
  docsCreateDocument(data: {
    title: string;
    issue_id?: string;
    container_id?: string;
  }): Observable<RwDocument> {
    return this.sendToDocumentsAPI('post', '/documents', data);
  }
  docsGetDocument(id: string): Observable<RwDocument> {
    return this.sendToDocumentsAPI('get', `/documents/${id}`);
  }
  docsListRevisions(id: string): Observable<RwDocumentRevision[]> {
    return this.sendToDocumentsAPI('get', `/documents/${id}/revisions`);
  }
  docsGetRevision(id: string, number: number): Observable<RwDocumentRevision> {
    return this.sendToDocumentsAPI('get', `/documents/${id}/revisions/${number}`);
  }
  docsDeleteDocument(id: string): Observable<unknown> {
    return this.sendToDocumentsAPI('delete', `/documents/${id}`);
  }
  /**
   * Long-polls (server-side, ~25s) for steps after `version`. Bypasses
   * sendToDocumentsAPI's shared catchHandler on purpose — it swallows every
   * non-401 error into EMPTY and pops an error toast, which is wrong for a
   * background sync loop that runs every few seconds and where transient
   * network errors are routine, not user-facing failures. Errors propagate
   * to the caller instead, silently.
   *
   * Pass `{ wait: false }` for a one-shot read (version-conflict rebase).
   */
  docsGetSteps(
    id: string,
    version: number,
    options?: { wait?: boolean },
  ): Observable<RwDocumentStepsResponse> {
    let params = new HttpParams({ fromObject: { version: String(version) } });
    if (options?.wait === false) {
      params = params.set('wait', '0');
    }
    return this.http.get<RwDocumentStepsResponse>(
      `${this.settings.documentsApiUrl}/documents/${id}/steps`,
      { headers: new HttpHeaders(this.headers), withCredentials: true, params },
    );
  }
  /**
   * Submits a steps batch. Also bypasses the shared error pipeline: a 409
   * VERSION_CONFLICT here is an expected, routine part of the collab
   * protocol (two editors typed at once) — the caller rebases and retries,
   * it is never a user-facing error, and must never toast one.
   */
  docsSubmitSteps(
    id: string,
    body: RwDocumentSubmitStepsRequest,
  ): Observable<RwDocument> {
    return this.http.post<RwDocument>(
      `${this.settings.documentsApiUrl}/documents/${id}/steps`,
      body,
      { headers: new HttpHeaders(this.headers), withCredentials: true },
    );
  }

  // JIRA — org settings / sync (renwu.jira, base `/api/jira/v1`)

  jiraLoadSettings(): Observable<JiraSettings> {
    return this.sendToJiraAPI<JiraSettings>('get', '/settings');
  }

  jiraSaveSettings(data: JiraSettings): Observable<JiraSettings> {
    return this.sendToJiraAPI<JiraSettings>('post', '/settings', data);
  }

  jiraExportConfig(): Observable<JiraConfigBundle> {
    return this.sendToJiraAPI<JiraConfigBundle>('get', '/config/export');
  }

  jiraImportConfig(data: JiraConfigBundle): Observable<JiraConfigBundle> {
    return this.sendToJiraAPI<JiraConfigBundle>('post', '/config/import', data);
  }

  jiraLoadMyCredentials(): Observable<JiraUserCredentials> {
    return this.sendToJiraAPI<JiraUserCredentials>('get', '/me/credentials');
  }

  jiraSaveMyCredentials(
    data: JiraUserCredentials,
  ): Observable<JiraUserCredentials> {
    return this.sendToJiraAPI<JiraUserCredentials>(
      'post',
      '/me/credentials',
      data,
    );
  }

  jiraTestConnection(): Observable<unknown> {
    return this.sendToJiraAPI<unknown>('get', '/me/test');
  }

  jiraCheckJQL(): Observable<{ total?: number }> {
    return this.sendToJiraAPI<{ total?: number }>('get', '/check_jql');
  }

  jiraImportJQL(): Observable<{ status?: string; total?: number }> {
    return this.sendToJiraAPI<{ status?: string; total?: number }>(
      'get',
      '/import_jql',
    );
  }

  jiraCheckOQL(): Observable<{ total?: number }> {
    return this.sendToJiraAPI<{ total?: number }>('get', '/check_oql');
  }

  jiraExportOQL(
    createIfMissing = false,
  ): Observable<{ status?: string; total?: number }> {
    const q = createIfMissing ? '?create_if_missing=true' : '';
    return this.sendToJiraAPI<{ status?: string; total?: number }>(
      'post',
      `/export_oql${q}`,
      {},
    );
  }

  jiraUpdateDictionaries(): Observable<JiraSettings> {
    return this.sendToJiraAPI<JiraSettings>('get', '/update_dictionaries');
  }

  jiraExportIssue(
    id: string,
    createIfMissing = false,
  ): Observable<ResponseOk | unknown> {
    const q = createIfMissing ? '?create_if_missing=true' : '';
    return this.sendToJiraAPI<ResponseOk | unknown>(
      'post',
      `/issue/${id}/export${q}`,
      {},
    );
  }

  jiraImportIssue(id: string): Observable<ResponseOk | unknown> {
    return this.sendToJiraAPI<ResponseOk | unknown>(
      'post',
      `/issue/${id}/import`,
      {},
    );
  }

  jiraImportByKey(jiraKey: string): Observable<JiraImportByKeyResult> {
    return this.sendToJiraAPI<JiraImportByKeyResult>(
      'post',
      '/issue/import-by-key',
      { jira_key: jiraKey },
    );
  }

  jiraGetIssueLink(id: string): Observable<JiraIssueLink> {
    // No Jira link is a normal 404. Opening a task must not toast "Not Found".
    return this.sendToJiraAPI<JiraIssueLink>(
      'get',
      `/issue/${id}/link`,
      null,
      true,
    );
  }

  jiraSaveIssueLink(
    id: string,
    data: { jira_key?: string },
  ): Observable<JiraIssueLink> {
    return this.sendToJiraAPI<JiraIssueLink>('put', `/issue/${id}/link`, data);
  }

  jiraGetUserEmail(userId: string): Observable<JiraUserEmail> {
    return this.sendToJiraAPI<JiraUserEmail>(
      'get',
      `/users/${userId}/jira-email`,
    );
  }

  jiraSaveUserEmail(
    userId: string,
    data: { jira_email?: string },
  ): Observable<JiraUserEmail> {
    return this.sendToJiraAPI<JiraUserEmail>(
      'put',
      `/users/${userId}/jira-email`,
      data,
    );
  }

  jiraPreviewDiff(body: JiraDiffRequest = {}): Observable<JiraIssueDiff[]> {
    return this.sendToJiraAPI<JiraIssueDiff[]>('post', '/diff', body);
  }

  jiraSyncBatch(body: JiraSyncBatchRequest): Observable<ResponseOk | unknown> {
    return this.sendToJiraAPI<ResponseOk | unknown>(
      'post',
      '/sync-batch',
      body,
    );
  }

  // Search

  quickSearch(queryString: string): Observable<SearchResponse> {
    queryString = (queryString || '').trim();
    // let query = '';
    // query += `keys:"${queryString}"^5 key:"${queryString}"^5`;
    // const subQuery = 'title:$r description:$r comments.message:$r todos.description:$r';
    // for (const word of queryString.split(' ')) {
    //   query += ' ' + subQuery.replace(/\$r/g, word);
    // }

    return this.sendToAPI<SearchResponse>(
      'get',
      `/search/quick?q=${encodeURIComponent(queryString)}`,
      '',
      true,
    ).pipe(
      tap((response) => {
        response.issues = response.issues || [];
        response.hits = response.hits || [];
        const scores = new Map(response.hits.map((hit) => [hit.id, hit.score]));
        for (const issue of response.issues) {
          issue.__score = scores.get(issue.id) ?? 0;
        }
        response.issues.sort((a, b) => b.__score - a.__score);
        if (response.issues.length > 10) {
          response.issues = response.issues.slice(0, 10);
        }
      }),
    );
  }

  advancedSearch(query: SearchQuery): Observable<SearchResponse> {
    return this.sendToAPI<SearchResponse>(
      'post',
      '/search/advanced',
      query,
    ).pipe(
      map((response) => {
        response.hits = response.hits || [];
        response.issues = response.issues || [];
        return response;
      }),
    );
  }

  getBoardBuckets(
    query: BoardBucketsRequest,
  ): Observable<BoardBucketsResponse> {
    return this.sendToAPI<BoardBucketsResponse>(
      'post',
      '/board/buckets',
      query,
    ).pipe(
      map((response) => {
        response.columns = response.columns || [];
        response.issues = response.issues || [];
        return response;
      }),
    );
  }

  searchHistory(): Observable<SearchHistory[]> {
    return this.sendToAPI<SearchHistory[]>('get', '/search/history', '', true);
  }

  getSearchQueries(): Observable<SavedSearchQuery[]> {
    // Background failures complete without a value (catchHandler → EMPTY).
    // The filters screen treats that as "never loaded" and stays blank.
    return this.sendToAPI<SavedSearchQuery[]>('get', '/search/query', '', true).pipe(
      defaultIfEmpty([] as SavedSearchQuery[]),
    );
  }

  getSearchQuery(id: string): Observable<SavedSearchQuery> {
    return this.sendToAPI<SavedSearchQuery>(
      'get',
      `/search/query/${id}`,
      '',
      true,
    );
  }

  addSearchQuery(query: SavedSearchQuery): Observable<SavedSearchQuery> {
    return this.sendToAPI<SavedSearchQuery>(
      'post',
      '/search/query',
      query,
      true,
    );
  }

  saveSearchQuery(
    id: string,
    query: SavedSearchQuery,
  ): Observable<SavedSearchQuery> {
    return this.sendToAPI<SavedSearchQuery>(
      'put',
      `/search/query/${id}`,
      query,
      true,
    );
  }

  deleteSearchQuery(id: string): Observable<ResponseOk> {
    return this.sendToAPI<ResponseOk>(
      'delete',
      `/search/query/${id}`,
      '',
      true,
    );
  }

  // UTILS

  serializeParams(obj: Record<string, DataObject>): string {
    const str: string[] = [];
    for (const p in obj) {
      if (obj?.[p] !== undefined && Array.isArray(obj[p])) {
        const array: Array<string | { id: string }> = obj[p] as Array<string>;
        if (array.length > 0) {
          if ((array[0] as { id: string })?.id) {
            str.push(
              `${encodeURIComponent(p)}._id=${array
                .map((i) => (i as { id: string }).id)
                .join(',')}`,
            );
          } else {
            str.push(`${encodeURIComponent(p)}=${array.join(',')}`);
          }
        }
      } else if (obj?.[p] !== undefined && typeof obj[p] === 'object') {
        str.push(
          `${encodeURIComponent(p)}._id=${(obj[p] as { id: string }).id}`,
        );
      } else if (obj?.[p] !== undefined && typeof obj[p] === 'boolean') {
        str.push(
          `${encodeURIComponent(p)}=${encodeURIComponent(obj[p] as boolean)}`,
        );
      } else if (obj?.[p] !== undefined && !Array.isArray(obj[p])) {
        str.push(
          `${encodeURIComponent(p)}=${encodeURIComponent(obj[p] as string)}`,
        );
      }
    }
    return str.join('&');
  }
}
