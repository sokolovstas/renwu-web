import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { RwIconComponent } from '../icon/icon.component';
import { RwButtonComponent } from './button.component';

describe('RwButtonComponent', () => {
  let component: RwButtonComponent;
  let fixture: ComponentFixture<RwButtonComponent>;

  beforeEach(waitForAsync(() => {
    return TestBed.configureTestingModule({
      imports: [RwButtonComponent, RwIconComponent],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(RwButtonComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('supports keyboard activation and blocks it during progress', () => {
    const clicked = jest.fn();
    component.clicked.subscribe(clicked);
    component.timeout = 0;
    component.typeButton = 'quiet';
    fixture.nativeElement.dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ' }),
    );
    component.inProgress = true;
    fixture.nativeElement.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter' }),
    );
    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
