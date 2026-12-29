import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { RwTextInputComponent } from './text-input.component';

describe('RwTextInputComponent', () => {
  let component: RwTextInputComponent;
  let fixture: ComponentFixture<RwTextInputComponent>;

  beforeEach(waitForAsync(() => {
    return TestBed.configureTestingModule({
      imports: [FormsModule, RwTextInputComponent],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(RwTextInputComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('reports text input without a keyboard event in live mode', async () => {
    fixture.componentRef.setInput('live', true);
    fixture.detectChanges();
    await fixture.whenStable();
    const change = jest.fn();
    component.registerOnChange(change);
    const control = fixture.nativeElement.querySelector('input');
    control.value = 'VO-7';
    control.dispatchEvent(new Event('input'));
    expect(change).toHaveBeenCalledWith('VO-7');
    expect(change).toHaveBeenCalledTimes(1);
  });

  it('keeps non-live input local until commit', () => {
    const change = jest.fn();
    component.registerOnChange(change);
    component.onInput('Draft');
    expect(change).not.toHaveBeenCalled();
    expect(component.value).toBe('Draft');
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // it(`should set value 'works'`, async(() => {
  //   component.writeValue('works');
  //   fixture.detectChanges();
  //   const compiled = fixture.debugElement.nativeElement;
  //   expect(compiled.querySelector('.rw-text-input-container').getAttribute('value')).toContain('works');
  // }));
});
