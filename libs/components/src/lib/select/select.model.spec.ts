import { ISelectItem, SelectModelBase } from './select.model';

function deferred<T>() {
  let resolve: (value: T) => void;
  let reject: (reason: Error) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}
describe('shared select model', () => {
  const open = { id: 'open', label: 'Open' };
  const closed = { id: 'closed', label: 'Closed' };
  let model: SelectModelBase<string>;
  beforeEach(() => {
    model = new SelectModelBase<string>();
  });
  it('keeps the selected group when its label does not match the last search', async () => {
    model.staticData = [open, closed];
    model.loadSelected = true;
    model.searchString = 'opened';
    await model.setData('closed');
    expect(model.selected.value).toEqual([closed]);
    await model.setData('missing');
    expect(model.selected.value).toEqual([]);
  });
  it('ignores outdated results, including failures, while preserving the current selection', async () => {
    const old = deferred<ISelectItem<string>[]>();
    const latest = deferred<ISelectItem<string>[]>();
    model.dataHandler = jest
      .fn()
      .mockReturnValueOnce(old.promise)
      .mockReturnValueOnce(latest.promise);
    await model.setData('open');
    const a = model.loadPage(0),
      b = model.loadPage(0);
    expect(model.loading.value).toBe(true);
    latest.resolve([closed]);
    await b;
    old.reject(new Error('stale'));
    await a;
    expect(model.list.value).toEqual([closed]);
    expect(model.loading.value).toBe(false);
    expect(model.failed.value).toBe(false);
    expect(model.getData()).toBe('open');
  });
  it('ignores a late page after a new search has replaced the results', async () => {
    const page = deferred<{ items: ISelectItem<string>[]; hasNext: boolean }>();
    model.dataHandler = jest
      .fn()
      .mockResolvedValueOnce({ items: [open], hasNext: true })
      .mockReturnValueOnce(page.promise)
      .mockResolvedValueOnce([closed]);
    await model.loadPage(0);
    const stale = model.loadPage(1);
    model.searchString = 'closed';
    await model.loadPage(0);
    page.resolve({ items: [{ id: 'later', label: 'Later' }], hasNext: true });
    await stale;
    expect(model.list.value).toEqual([closed]);
    expect(model.currentPage).toBe(0);
    expect(model.haveNext.value).toBe(false);
    expect(model.loading.value).toBe(false);
  });
  it('clears stale options on a new search, guards empty selection and can retry', async () => {
    model.dataHandler = jest
      .fn()
      .mockResolvedValueOnce([open])
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([closed]);
    await model.setData('open');
    await model.loadPage(0);
    const request = model.loadPage(0);
    expect(model.list.value).toEqual([]);
    await request;
    model.select(0);
    expect(model.getData()).toBe('open');
    expect(model.loading.value).toBe(false);
    expect(model.failed.value).toBe(true);
    await model.loadPage(0);
    expect(model.failed.value).toBe(false);
    expect(model.list.value).toEqual([closed]);
  });
  it('does not overwrite a subsequent form value with a late label lookup', async () => {
    model.loadSelected = true;
    const pending = deferred<ISelectItem<string>[]>();
    model.dataHandler = () => pending.promise;
    const stale = model.setData('open');
    await model.setData(null);
    pending.resolve([open]);
    await stale;
    expect(model.selected.value).toEqual([]);
  });
  it('creates only the deliberately chosen new option and does not duplicate an existing one', async () => {
    model.many = true;
    model.createNewOption = true;
    model.dataHandler = async () => [open];
    model.searchString = 'Op';
    await model.loadPage(0);
    model.select(1);
    expect(model.getData()).toEqual(['open']);
    expect(model.created).toEqual([]);
    model.select(0);
    expect(model.getData()).toEqual(['open', 'Op']);
    await model.loadPage(0);
    expect(model.list.value.map((i) => i.id)).toEqual(['Op', 'open']);
    model.searchString = 'OPEN';
    await model.loadPage(0);
    expect(model.list.value).toEqual([open]);
    model.searchString = ' ';
    await model.loadPage(0);
    expect(model.list.value.some((i) => !i.label.trim())).toBe(false);
  });
  it('appends pages and preserves prior results on failure', async () => {
    model.dataHandler = jest
      .fn()
      .mockResolvedValueOnce([open])
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([open, closed]);
    await model.loadPage(0);
    await model.loadPage(1);
    expect(model.currentPage).toBe(0);
    expect(model.list.value).toEqual([open]);
    await model.loadPage(1);
    expect(model.currentPage).toBe(1);
    expect(model.list.value).toEqual([open, closed]);
  });
});
