import { TestBed } from '@angular/core/testing';
import {
  RwModalService,
  RwAlertService,
  RwToastService,
} from '@renwu/components';
import { Milestone, RwDataService } from '@renwu/core';
import { EMPTY, Subject, of, throwError } from 'rxjs';
import { AddMilestoneComponent } from './add-milestone.component';

describe('AddMilestoneComponent', () => {
  let editor: AddMilestoneComponent;
  const saved: Milestone = {
    id: 'm0',
    key: 'M',
    title: 'Preview',
    container: { id: 'p', title: 'Project', key: 'DEMO' },
    date_calc: '2027-01-08T00:00:00Z',
    date: '2027-01-05T12:00:00Z',
    sort: 120,
    labels: ['X'],
    archived: false,
  };
  let data: Record<
      | 'saveMilestone'
      | 'addMilestone'
      | 'getMilestoneActiveList'
      | 'archiveMilestone'
      | 'unarchiveMilestone',
      jest.Mock
    >,
    confirm: jest.Mock,
    close: jest.Mock;
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [AddMilestoneComponent] })
      .overrideComponent(AddMilestoneComponent, {
        set: { template: '', imports: [] },
      })
      .compileComponents();
    data = {
      saveMilestone: jest.fn(),
      addMilestone: jest.fn(),
      getMilestoneActiveList: jest.fn(),
      archiveMilestone: jest.fn(),
      unarchiveMilestone: jest.fn(),
    };
    close = jest.fn();
    confirm = jest.fn();
    Object.assign(TestBed.inject(RwDataService), data);
    Object.assign(TestBed.inject(RwModalService), { close });
    Object.assign(TestBed.inject(RwAlertService), { confirm });
    Object.assign(TestBed.inject(RwToastService), { success: jest.fn() });
    editor = TestBed.createComponent(AddMilestoneComponent).componentInstance;
    editor.milestone = saved;
  });
  it('preserves the forecast and sort fields required by full-document replacement', () => {
    const response = new Subject<Milestone>();
    data.saveMilestone.mockReturnValue(response);
    editor.form.patchValue({
      title: '  Launch  ',
      date: new Date('2027-03-01T10:00:00Z'),
    });
    editor.save();
    editor.save();
    expect(data.saveMilestone).toHaveBeenCalledTimes(1);
    expect(data.saveMilestone).toHaveBeenCalledWith(
      'm0',
      expect.objectContaining({
        ...saved,
        title: 'Launch',
        date: '2027-03-01T10:00:00.000Z',
      }),
    );
    expect(close).not.toHaveBeenCalled();
    response.next(saved);
    response.complete();
    expect(close).toHaveBeenCalledTimes(1);
  });
  it('keeps the draft on errors and retries after invalid input is corrected', () => {
    editor.milestone = { container: saved.container };
    editor.form.patchValue({ title: ' a ' });
    editor.save();
    expect(data.addMilestone).not.toHaveBeenCalled();
    editor.form.patchValue({ title: 'First' });
    data.addMilestone.mockReturnValueOnce(EMPTY).mockReturnValueOnce(of(saved));
    editor.save();
    expect(editor.error()).toBeTruthy();
    expect(editor.form.value.title).toBe('First');
    expect(editor.pending()).toBeNull();
    editor.save();
    expect(close).toHaveBeenCalledTimes(1);
  });
  it('aborts on failed active-task checks or declined confirmation', () => {
    data.getMilestoneActiveList
      .mockReturnValueOnce(throwError(() => new Error('failed')))
      .mockReturnValueOnce(of([{ id: 'a' }]));
    confirm.mockReturnValue(of({ affirmative: false }));
    editor.toggleArchive();
    expect(confirm).not.toHaveBeenCalled();
    expect(editor.error()).toBeTruthy();
    editor.toggleArchive();
    expect(data.archiveMilestone).not.toHaveBeenCalled();
    expect(editor.pending()).toBeNull();
    expect(editor.archived).toBe(false);
    expect(editor.error()).toBe('');
  });
  it('keeps edits across archive and restore and notifies only confirmed writes', () => {
    data.getMilestoneActiveList.mockReturnValue(of([]));
    confirm.mockReturnValue(of({ affirmative: true }));
    data.archiveMilestone
      .mockReturnValueOnce(of(false))
      .mockReturnValueOnce(of(true));
    data.unarchiveMilestone.mockReturnValue(of(true));
    const refresh = jest.fn();
    editor.changed.subscribe(refresh);
    editor.form.patchValue({ description: 'Draft' });
    editor.toggleArchive();
    expect(refresh).not.toHaveBeenCalled();
    editor.toggleArchive();
    expect(editor.archived).toBe(true);
    editor.toggleArchive();
    expect(editor.archived).toBe(false);
    expect(editor.form.value.description).toBe('Draft');
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(saved.archived).toBe(false);
  });
});
