import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { RwAlertService, RwToastService } from '@renwu/components';
import { RwDataService } from '@renwu/core';
import { BehaviorSubject, EMPTY, of, Subject, throwError } from 'rxjs';
import { DictionaryComponent } from './dictionary.component';

describe('DictionaryComponent', () => {
  const initial = {
    id: 'a',
    label: 'One',
    type: 'stored',
    description: 'metadata',
    account_time: true,
    closed: true,
    completed: false,
  };
  let fixture: ComponentFixture<DictionaryComponent>;
  let component: DictionaryComponent;
  const getDictionary = jest.fn(),
    saveDictionary = jest.fn();
  const confirm = jest.fn();
  const params = new BehaviorSubject(convertToParamMap({ name: 'status' }));

  beforeEach(async () => {
    jest.resetAllMocks();
    params.next(convertToParamMap({ name: 'status' }));
    getDictionary.mockReturnValue(of([initial]));
    saveDictionary.mockImplementation((_: string, items: (typeof initial)[]) =>
      of(items.map((item) => ({ ...item, id: item.id || 'created' }))),
    );
    await TestBed.configureTestingModule({
      imports: [DictionaryComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { paramMap: params } },
        { provide: RwDataService, useValue: { getDictionary, saveDictionary } },
        { provide: RwToastService, useValue: { success: jest.fn() } },
        { provide: RwAlertService, useValue: { confirm } },
        {
          provide: TranslocoService,
          useValue: { translate: (k: string) => k },
        },
      ],
    })
      .overrideComponent(DictionaryComponent, {
        set: { template: '', imports: [] },
      })
      .compileComponents();
    fixture = TestBed.createComponent(DictionaryComponent);
    component = fixture.componentInstance;
  });

  it('preserves hidden fields, reuses assigned IDs and persists the visible order', async () => {
    component.addItem();
    component.rows.at(1).controls.label.setValue(' Two ');
    component.move(1, 0);
    await component.save();
    expect(saveDictionary.mock.calls[0][1]).toMatchObject([
      { id: '', label: 'Two', sort: 0 },
      { ...initial, sort: 1 },
    ]);
    expect(component.rows.pristine).toBe(true);
    component.move(0, 1);
    await component.save();
    expect(saveDictionary.mock.calls[1][1][1]).toMatchObject({
      id: 'created',
      sort: 1,
      label: 'Two',
    });
  });

  it('keeps pending changes after failure, rejects empty labels and asks before removal', async () => {
    component.addItem();
    component.rows.at(1).controls.label.setValue('  ');
    await component.save();
    expect(saveDictionary).not.toHaveBeenCalled();
    component.rows.at(1).controls.label.setValue('Two');
    saveDictionary.mockReturnValueOnce(throwError(() => new Error()));
    await component.save();
    expect(component.saveFailed()).toBe(true);
    expect(component.rows.at(1).controls.label.value).toBe('Two');
    confirm
      .mockReturnValueOnce(of({ affirmative: false }))
      .mockReturnValueOnce(of({ affirmative: true }));
    await component.remove(component.rows.at(0));
    expect(component.rows.length).toBe(2);
    await component.remove(component.rows.at(0));
    expect(component.rows.length).toBe(1);
    await component.save();
    expect(component.saveFailed()).toBe(false);
  });

  it('blocks partial saves and ignores late responses from another dictionary', async () => {
    const response = new Subject<unknown>();
    saveDictionary.mockReturnValueOnce(response);
    component.addItem();
    component.rows.at(1).controls.label.setValue('Two');
    const request = component.save();
    await component.save();
    expect(saveDictionary).toHaveBeenCalledTimes(1);
    getDictionary.mockReturnValueOnce(EMPTY);
    params.next(convertToParamMap({ name: 'type' }));
    expect(component.state()).toBe('failed');
    await component.save();
    expect(saveDictionary).toHaveBeenCalledTimes(1);
    getDictionary.mockReturnValueOnce(of([{ id: 'b', label: 'Type' }]));
    component.retry.next();
    response.next([initial, { id: 'c', label: 'Two' }]);
    await request;
    expect(component.rows.at(0).controls.id.value).toBe('b');
    expect(component.rows.length).toBe(1);
  });
});
