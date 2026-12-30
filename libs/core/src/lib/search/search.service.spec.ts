import { TestBed } from '@angular/core/testing';
import { EMPTY, Subject, of } from 'rxjs';
import { RwDataService } from '../data/data.service';
import { SavedSearchQuery } from './search.model';
import { RwSearchService } from './search.service';
import { ListOptions } from './sort.model';

describe('Search filter state', () => {
  const lookup = jest.fn();
  let service: RwSearchService;

  beforeEach(() => {
    lookup.mockReset();
    TestBed.configureTestingModule({
      providers: [
        RwSearchService,
        { provide: RwDataService, useValue: { getSearchQuery: lookup } },
      ],
    });
    service = TestBed.inject(RwSearchService);
  });

  it('clears the query, hash, table filters and sort together without changing earlier results', () => {
    service.updateQuery('title = "two words" sort = -priority');
    const previous = service.listOptions.value;
    expect(previous.hash).toBeTruthy();
    expect(previous.sort).toEqual({ field: 'priority', direction: 'down' });
    expect(previous.textFilter['title']).toBe('two words');
    const emissions: ListOptions[] = [];
    service.listOptions.subscribe((v) => emissions.push(v));
    service.updateQuery('   ');
    expect(emissions).toHaveLength(2);
    expect(emissions[1]).toMatchObject({
      queryString: '',
      hash: '',
      sort: {},
      textFilter: { title: '', key: '' },
    });
    expect(previous.textFilter['title']).toBe('two words');
    expect(previous.queryString).toContain('priority');
  });

  it('cancels old lookups when typing, clearing or opening another filter', () => {
    const pending = new Subject<SavedSearchQuery>();
    lookup.mockReturnValue(pending);
    service.setListOptions(new ListOptions({ query_string: '', hash: 'a' }));
    expect(pending.observed).toBe(true);
    service.updateQuery('project = B');
    expect(pending.observed).toBe(false);
    service.setListOptions(new ListOptions({ query_string: '', hash: 'a' }));
    service.setListOptions(new ListOptions(''));
    expect(pending.observed).toBe(false);
    service.setListOptions(new ListOptions({ query_string: '', hash: 'a' }));
    lookup.mockReturnValue(of({ query_string: 'project = C' }));
    service.setListOptions(new ListOptions({ query_string: '', hash: 'c' }));
    expect(pending.observed).toBe(false);
    expect(service.listOptions.value.queryString).toBe('project = C');
  });

  it('keeps a route hash for server-side search if the saved text is unavailable', () => {
    lookup.mockReturnValue(EMPTY);
    service.setListOptions(new ListOptions({ query_string: '', hash: 'old' }));
    expect(service.listOptions.value).toMatchObject({
      hash: 'old',
      queryString: '',
    });
    service.updateQuery('');
    expect(service.listOptions.value.hash).toBe('');
  });

  it('does not toggle unchanged fields when grouping, sorting or clearing the last sort', () => {
    service.updateQuery('title = "two words" sort = -priority');
    service.updateListOptions({
      ...service.listOptions.value,
      group: { field: 'type' },
    });
    expect(service.listOptions.value).toMatchObject({
      queryString: 'title = "two words" sort = -priority',
      group: { field: 'type' },
    });
    service.updateListOptions({
      ...service.listOptions.value,
      sort: { field: 'status', direction: 'up' },
    });
    expect(service.listOptions.value.queryString).toBe(
      'title = "two words" sort = status',
    );
    service.updateQuery('project = A sort = status');
    service.updateListOptions({ ...service.listOptions.value, sort: {} });
    expect(service.listOptions.value.queryString).toBe('project = A');
    expect(service.listOptions.value.sort).toEqual({});
    service.updateQuery('title = "two words"');
    service.updateListOptions({ ...service.listOptions.value, textFilter: {} });
    expect(service.listOptions.value).toMatchObject({
      hash: '',
      queryString: '',
    });
  });
});
