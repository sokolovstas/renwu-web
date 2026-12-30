import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  BehaviorSubject,
  Observable,
  Subscription,
  catchError,
  map,
  of,
} from 'rxjs';
import { defaultIfEmpty, switchMap, shareReplay } from 'rxjs/operators';
import { Md5 } from 'ts-md5';
import { RwDataService } from '../data/data.service';
import { SearchQuery, SearchResponse } from '../search/search.model';
import { OQLParseListener } from './oql/OQLParseListener';
import { ListOptions, SortFields } from './sort.model';

@Injectable()
export class RwSearchService {
  private dataService = inject(RwDataService);

  updateSaved = new BehaviorSubject<void>(null);

  savedQueries = this.updateSaved.pipe(
    switchMap(() => this.dataService.getSearchQueries()),
    shareReplay({ bufferSize: 1, refCount: true }),
  );

  search(
    query: string,
    text: string,
    hash?: string,
  ): Observable<SearchResponse> {
    if (this.isAdvanced(query) || hash) {
      return this.dataService.advancedSearch(
        this.generateSearchQuery(query, text, hash),
      );
    } else {
      return this.dataService.quickSearch(query);
    }
  }
  isAdvanced(query: string): boolean {
    const visitor = new OQLParseListener(query);

    return visitor.index.length >= 3 && visitor.errors.length === 0;
  }

  generateSearchQuery(query: string, text: string, hash?: string): SearchQuery {
    const searchQuery: SearchQuery = {};
    searchQuery.query = query;
    searchQuery.text = text;
    if (query === '' && hash) {
      searchQuery.query_hash = hash;
    }
    searchQuery.page_size = 99999;
    return searchQuery;
  }

  readonly listOptions = new BehaviorSubject<ListOptions>(new ListOptions());
  private readonly destroyRef = inject(DestroyRef);
  private pending?: Subscription;

  setListOptions(value: ListOptions): void {
    this.pending?.unsubscribe();
    const hash = value?.hash;
    if (!hash || value.queryString) {
      this.updateQuery(value?.queryString);
      return;
    }

    const current = this.listOptions.value;
    if (hash === current.hash && current.queryString) return;

    // A hash may be usable by the search endpoint even without its saved text.
    this.pending = this.dataService
      .getSearchQuery(hash)
      .pipe(
        map((saved) => saved?.query_string || ''),
        defaultIfEmpty(''),
        catchError(() => of('')),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((query) => this.publish(query, hash));
  }

  updateQuery(value: string): void {
    this.pending?.unsubscribe();
    this.publish(value);
  }

  updateListOptions(value: ListOptions): void {
    if (!value) return;
    this.pending?.unsubscribe();
    const options = { ...this.listOptions.value, ...value };
    const query = new OQLParseListener(options.queryString || '');
    if (!query.errors.length) {
      // switchValueInAtom toggles an existing value. Changing grouping must
      // not inadvertently toggle the sort or a text filter off.
      for (const key of ['key', 'title']) {
        const next = options.textFilter?.[key] || '';
        if (next !== query.getValueInAtom(key, 2)) {
          query.switchValueInAtom(key, 2, next || undefined);
        }
      }
      const sort = options.sort;
      const nextSort = sort?.field
        ? (sort.direction === 'down' ? '-' : '') + sort.field
        : '';
      if (nextSort !== query.getValueInAtom('sort', 2)) {
        query.switchValueInAtom('sort', 2, nextSort || undefined);
      }
    }
    this.publish(query.query, options.queryString ? '' : options.hash, options);
  }

  private publish(
    value: string,
    fallbackHash = '',
    options = this.listOptions.value,
  ): void {
    const queryString = value?.trim() || '';
    const query = new OQLParseListener(queryString);
    const read = (field: string) =>
      query.errors.length ? '' : query.getValueInAtom(field, 2);
    const sort = read('sort');
    this.listOptions.next({
      ...options,
      queryString,
      hash: queryString ? Md5.hashStr(queryString) : fallbackHash,
      sort: sort
        ? {
            direction: sort.startsWith('-') ? 'down' : 'up',
            field: sort.replace(/^-/, '') as SortFields,
          }
        : {},
      textFilter: { title: read('title'), key: read('key') },
      group: { ...options.group },
    });
  }

  filterByBar(
    name: string,
    value: { id: string; title?: string; label?: string },
  ): void {
    const query = new OQLParseListener(
      this.listOptions.value.queryString || '',
    );
    if (!name || query.errors.length) return;
    this.updateQuery(
      query.switchValueInAtom(name, 2, value.label || value.title).query,
    );
  }
}
