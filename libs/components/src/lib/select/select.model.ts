import { InjectionToken } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

// export type SelectData = unknown | string | number;
export type SelectModels<T> = Map<string, ISelectModel<T>>;
export const SELECT_MODELS = new InjectionToken<SelectModels<unknown>>(
  'rw-select-models',
);
export interface ISelectModel<T> {
  list: BehaviorSubject<ISelectItem<T>[]>;
  selected: BehaviorSubject<ISelectItem<T>[]>;
  loading: BehaviorSubject<boolean>;
  failed?: BehaviorSubject<boolean>;
  haveNext: BehaviorSubject<boolean>;
  emptyItem: BehaviorSubject<ISelectItem<T>>;
  currentPage: number;
  many: boolean;
  allowNull: boolean;
  // prompt: string;
  // TODO
  createNewOption: boolean;
  // removeSelected = true;
  // filterFunction: any;
  limit: number;
  // hideActiveValue = false;
  // hideMoreThan = 1000;
  // reloadOnOpen: boolean;
  // useValidationValue = true;

  /** Optional parent entity of a named selector, e.g. a project or issue. */
  setScope?(id: string): void;
  // Search for item
  search(query: string): void;
  // Select index
  select(index: number): void;
  // Unselect item
  unselect(index: number): void;
  // Set incoming data
  setData(data: T | T[]): void;
  // Set selected values
  getData(): T | T[];
  // Check if item is selected
  isSelected(item: ISelectItem<T>): boolean;
  // Load page with search params
  loadPage(page: number): Promise<ISelectItem<T>[]>;
  // Call on select show
  show(): void;
}
export interface ISelectItem<T> {
  id: number | string;
  label: string;
  /** Optional action caption for the dropdown. The control still displays the selected label. */
  optionText?: string;
  markerColor?: string;
  cantRemove?: boolean;
  item?: T;
  [x: string]: unknown;
}

export class SelectModelBase<T> implements ISelectModel<T> {
  private requestId = 0;
  private selectionId = 0;
  private suggested?: ISelectItem<T>;
  readonly failed = new BehaviorSubject(false);
  selected = new BehaviorSubject<ISelectItem<T>[]>([]);
  loading = new BehaviorSubject<boolean>(false);
  haveNext = new BehaviorSubject<boolean>(false);
  emptyItem = new BehaviorSubject<ISelectItem<T>>(null);

  limit = 0;
  currentPage = 0;

  many = false;
  loadSelected = false;
  staticData: ISelectItem<T>[];
  allowNull = false;
  createNewOption = false;
  dataHandler: (
    page: number,
    value?: T | T[],
  ) => Promise<
    ISelectItem<T>[] | { items: ISelectItem<T>[]; hasNext: boolean }
  >;
  convertDataToItemHandler: (data: T) => ISelectItem<T>;
  convertItemToDataHandler: (value: ISelectItem<T>) => T;

  created: ISelectItem<T>[] = [];

  searchString = '';

  constructor() {
    this.selected.next([]);
  }
  list = new BehaviorSubject<ISelectItem<T>[]>([]);

  search(query: string): void {
    this.searchString = query ?? '';
    void this.loadPage(0);
  }
  select(index: number): void {
    const chosen = this.list.value[index];
    if (!chosen) return;
    this.selectionId++;
    if (chosen === this.suggested) {
      this.created.unshift(chosen);
      this.suggested = undefined;
    }

    if (this.many) {
      const existIndex = this.selected
        .getValue()
        .findIndex((i) => this.compareItems(i, chosen));
      if (existIndex > -1) {
        this.selected.next([
          ...this.selected.getValue().filter((item, i) => i !== existIndex),
        ]);
      } else {
        let values = [...this.selected.getValue(), chosen];
        if (this.limit) {
          values = values.slice(-this.limit);
        }
        this.selected.next(values);
      }
    } else {
      this.selected.next([chosen]);
    }
  }
  unselect(index: number): void {
    if (!this.selected.value[index]) return;
    this.selectionId++;
    this.selected.next([
      ...this.selected.getValue().filter((item, i) => i !== index),
    ]);
  }
  getData(): T | T[] {
    return this.convertItemToData();
  }
  async setData(data: T | T[]): Promise<void> {
    const id = ++this.selectionId;
    if (data == null || (Array.isArray(data) && !data.length)) {
      this.selected.next([]);
      return;
    }
    const values = Array.isArray(data) ? data : [data];
    if (!this.loadSelected) {
      this.selected.next(values.map((value) => this.convertDataToItem(value)));
      return;
    }
    // Resolving labels for the form must not depend on the open menu's search.
    try {
      const options = this.staticData ?? (await this.loadData(0, data)).items;
      if (this.selectionId !== id) return;
      const selected = values
        .map((value) =>
          options.find((option) => this.compareDataWithItem(value, option)),
        )
        .filter((item): item is ISelectItem<T> => !!item);
      this.selected.next(selected);
    } catch {
      if (this.selectionId === id)
        this.selected.next(
          values.map((value) => this.convertDataToItem(value)),
        );
    }
  }
  isSelected(item: ISelectItem<T>): boolean {
    return (
      this.selected.getValue().findIndex((i) => this.compareItems(i, item)) > -1
    );
  }
  async loadPage(page: number): Promise<ISelectItem<T>[]> {
    const id = ++this.requestId;
    this.loading.next(true);
    this.failed.next(false);
    if (!page) {
      this.currentPage = 0;
      this.haveNext.next(false);
      this.list.next([]);
      this.suggested = undefined;
    }
    try {
      const { items, hasNext } = await this.loadData(page);
      if (this.requestId !== id) return [];
      this.currentPage = page;
      this.haveNext.next(hasNext);
      if (page) {
        const previous = this.list.value;
        const ids = new Set(previous.map((item) => item.id));
        this.list.next([
          ...previous,
          ...items.filter((item) => !ids.has(item.id)),
        ]);
      } else {
        this.list.next(this.withCreatedOptions(items));
      }
      return items;
    } catch {
      if (this.requestId === id) this.failed.next(true);
      return [];
    } finally {
      if (this.requestId === id) this.loading.next(false);
    }
  }

  private withCreatedOptions(items: ISelectItem<T>[]): ISelectItem<T>[] {
    if (!this.createNewOption) return items;
    const label = this.searchString.trim();
    const term = label.toLocaleLowerCase();
    const local = this.created.filter(
      (item) =>
        item.label.toLocaleLowerCase().includes(term) &&
        !items.some((other) => this.compareItems(item, other)),
    );
    const options = [...local, ...items];
    if (
      label &&
      !options.some(
        (item) =>
          item.label?.trim().toLocaleLowerCase() === term || item.id === label,
      )
    ) {
      this.suggested = { id: label, label };
      options.unshift(this.suggested);
    }
    return options;
  }
  show(): void {
    this.search('');
  }

  protected compareItems(
    itema: ISelectItem<T>,
    itemb: ISelectItem<T>,
  ): boolean {
    if (!itema || !itemb) return false;
    return itema.id === itemb.id;
  }

  protected convertDataToItem(data: T): ISelectItem<T> {
    if (this.convertDataToItemHandler) {
      return this.convertDataToItemHandler(data);
    }
    return { id: data.toString(), label: data.toString() };
  }

  protected convertItemToData(): T | T[] {
    if (this.many) {
      if (this.convertItemToDataHandler) {
        return this.selected.getValue().map(this.convertItemToDataHandler);
      }
      return this.selected.getValue().map((item) => item.id as T);
    } else {
      if (this.convertItemToDataHandler) {
        return this.convertItemToDataHandler(
          this.selected.getValue()[0] || undefined,
        );
      }
      return this.selected.getValue()[0]
        ? (this.selected.getValue()[0].id as T)
        : undefined;
    }
  }

  protected compareDataWithItem(data: T, item: ISelectItem<T>): boolean {
    return this.compareItems(this.convertDataToItem(data), item);
  }

  protected async loadData(
    page: number,
    value?: T | T[],
  ): Promise<{ items: ISelectItem<T>[]; hasNext: boolean }> {
    if (this.staticData) {
      const term = this.searchString.trim().toLocaleLowerCase();
      return {
        items: this.staticData.filter(
          (item) => !term || item.label?.toLocaleLowerCase().includes(term),
        ),
        hasNext: false,
      };
    }
    const result = (await this.dataHandler?.(page, value)) ?? [];
    return Array.isArray(result) ? { items: result, hasNext: false } : result;
  }
}
