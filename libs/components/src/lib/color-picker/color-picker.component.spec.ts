import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';

import { RwColorPickerComponent } from './color-picker.component';

describe('ColorpickerComponent', () => {
  let component: RwColorPickerComponent;
  let fixture: ComponentFixture<RwColorPickerComponent>;

  beforeEach(waitForAsync(() => {
    return TestBed.configureTestingModule({
      imports: [RwColorPickerComponent],
    }).compileComponents();
  }));

  beforeEach(() => {
    fixture = TestBed.createComponent(RwColorPickerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('keeps the previous color until a valid draft is applied', () => {
    const change = jest.fn();
    const touch = jest.fn();
    component.registerOnChange(change);
    component.registerOnTouched(touch);
    component.writeValue('#369');
    expect(component.displayHex).toBe('#336699');
    component.opened = true;
    component.textValue = '#a1';
    expect(component.preview).toBeNull();
    component.selectColor(component.preview);
    expect(change).not.toHaveBeenCalled();
    expect(component.opened).toBe(true);
    component.textValue = 'E4C';
    component.selectColor(component.preview);
    expect(change).toHaveBeenCalledWith('#ee44cc');
    expect(touch).toHaveBeenCalledTimes(1);
    expect(component.opened).toBe(false);
  });

  it('discards drafts on cancel and never commits a disabled or identical color', () => {
    const change = jest.fn();
    component.registerOnChange(change);
    component.writeValue('#abc');
    component.opened = true;
    component.textValue = '#def';
    component.close();
    expect(component.textValue).toBe('#aabbcc');
    component.opened = true;
    component.selectColor('#ABC');
    component.setDisabledState(true);
    component.openPopup();
    expect(component.opened).toBe(false);
    expect(change).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelectorAll('.swatch')).toHaveLength(0);
  });
});
