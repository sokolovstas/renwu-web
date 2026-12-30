import { inject, TestBed } from '@angular/core/testing';
import { provideLocationMocks } from '@angular/common/testing';
import { provideRouter } from '@angular/router';
import { RwContainerService } from './container.service';

describe('RwContainerService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideLocationMocks()],
    });
  });

  it('requires two valid dates and a later forecast day for an active milestone', () => {
    const service = TestBed.inject(RwContainerService);
    const item = { id: '1', key: 'M1', title: 'Release' };
    const due = { ...item, date: '2027-01-01T10:00:00' };
    const late = { ...due, date_calc: '2027-01-02T10:00:00' };
    expect(service.isMilestoneExceededDeadline(late)).toBe(true);
    for (const other of [
      item,
      due,
      { ...item, date_calc: late.date_calc },
      { ...late, archived: true },
      { ...late, date: '0001-01-01T00:00:00Z' },
      { ...late, date_calc: 'invalid' },
      { ...due, date_calc: '2027-01-01T21:00:00' },
    ]) {
      expect(service.isMilestoneExceededDeadline(other)).toBe(false);
    }
  });

  it('should be created', inject(
    [RwContainerService],
    (service: RwContainerService) => {
      expect(service).toBeTruthy();
    },
  ));
});
