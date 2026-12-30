import { Injectable, inject } from '@angular/core';
import {
  Observable,
  catchError,
  defaultIfEmpty,
  from,
  map,
  mergeMap,
  of,
  switchMap,
  toArray,
} from 'rxjs';
import { mergeTimelineGroups } from './timeline-merge';
import {
  Container,
  Issue,
  IssueGroup,
  ListOptionsFilters,
  Milestone,
  TimelineParsedLink,
  RwDataService,
  TimelineService as CoreTimelineService,
  UserWorkload,
  UserWorkloadIssues,
} from '@renwu/core';

type IssueTreeFilters = Omit<ListOptionsFilters, 'sort'> & {
  hierarchy?: string;
  /** Flat API sort: `status`, `-status`, `date_start_calc`, … */
  sort?: string;
  q?: string;
  query_hash?: string;
};

@Injectable()
export class TimelineDataService {
  private dataService = inject(RwDataService);
  private coreTimelineService = inject(CoreTimelineService);

  loadMilestones(
    containerId: string,
    archived = false,
  ): Observable<Milestone[]> {
    return this.dataService.getMilestones(containerId, archived);
  }

  /**
   * Loads the server-grouped issue tree. Filtering and grouping happen on core;
   * the timeline client only maps the response for display.
   */
  loadIssueTree(
    containerId: string,
    grouping: string,
    filters: IssueTreeFilters,
  ): Observable<IssueGroup[]> {
    return this.dataService.getContainerIssueTreeGrouped(
      containerId,
      grouping || 'none',
      filters,
    );
  }

  loadProjects(
    containers: Container[],
    grouping: string,
    filters: IssueTreeFilters,
  ) {
    return from(containers).pipe(
      mergeMap((container) => {
        const unavailable = {
          groups: [] as IssueGroup[],
          milestones: [] as Milestone[],
          failed: container.key,
        };
        return this.loadIssueTree(container.id, grouping, filters).pipe(
          map((groups) => groups || []),
          switchMap((groups) => {
            const withMilestones =
              containers.length === 1 ||
              groups.some((group) => group.issues?.length);
            const milestones = withMilestones
              ? this.loadMilestones(container.id).pipe(
                  defaultIfEmpty([] as Milestone[]),
                  catchError(() => of([] as Milestone[])),
                )
              : of([] as Milestone[]);
            return milestones.pipe(
              map((items) => ({
                groups,
                milestones: items || [],
                failed: '',
              })),
            );
          }),
          // RwDataService completes without a value for most HTTP errors.
          defaultIfEmpty(unavailable),
          catchError(() => of(unavailable)),
        );
      }, 4),
      toArray(),
      map((parts) => ({
        groups: mergeTimelineGroups(
          parts.map((p) => p.groups),
          grouping,
          filters.sort || 'status',
        ),
        milestones: parts.flatMap((p) => p.milestones),
        failed: parts.map((p) => p.failed).filter(Boolean),
      })),
    );
  }

  loadContainers(): Observable<Container[]> {
    return this.dataService.getContainers({ archived: false });
  }

  loadUserWorkload(
    userId: string,
    filters: ListOptionsFilters,
  ): Observable<UserWorkload> {
    return this.dataService.getUserWorkload(userId, filters);
  }

  loadUserWorkloadIssues(
    userId: string,
    filters: ListOptionsFilters,
  ): Observable<UserWorkloadIssues> {
    return this.dataService.getUserWorkloadIssues(userId, filters);
  }

  saveIssue(
    issueId: string,
    patch: Partial<Issue>,
  ): Observable<Issue> {
    return this.dataService.saveIssue(issueId, patch as Issue);
  }

  /**
   * Shared parsing of issue-links into link references.
   * Remote UI can use it to avoid duplicating link traversal logic.
   */
  parseLinksFromIssues(
    rows: unknown[],
    issuesMap: Record<string, Issue>,
  ): TimelineParsedLink[] {
    // The UI tree uses the same shape as `Issue` for `links` and `childs`.
    type RowsParam = Parameters<CoreTimelineService['parseLinks']>[0];
    const rowsTyped = rows as unknown as RowsParam;
    return this.coreTimelineService.parseLinks(rowsTyped, issuesMap);
  }
}
