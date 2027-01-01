import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RwToastService } from '@renwu/components';
import { RW_CORE_SETTINGS, RwCoreSettings } from '../settings-token';
import { RwSiteDataService } from './site.service';

describe('instance switcher', () => {
  it('lists instances and sends the selected tenant using the session cookie', () => {
    const settings = new RwCoreSettings();
    settings.root = 'localhost';
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: RW_CORE_SETTINGS, useValue: settings },
        { provide: RwToastService, useValue: { error: jest.fn() } },
      ],
    });
    const service = TestBed.inject(RwSiteDataService);
    const http = TestBed.inject(HttpTestingController);
    const switched = jest.fn();
    service.getInstances().subscribe((items) => {
      service.changeInstance(items[1].id).subscribe(switched);
    });
    const list = http.expectOne('http://localhost/api/v1/profile/instances');
    expect(list.request.method).toBe('GET');
    list.flush([{ id: 'one' }, { id: 'two' }]);
    const change = http.expectOne('http://localhost/api/v1/profile/instance');
    expect(change.request.method).toBe('POST');
    expect(change.request.withCredentials).toBe(true);
    expect(change.request.body).toEqual({ tenant_id: 'two' });
    expect(switched).not.toHaveBeenCalled();
    change.flush({ token: 'next' });
    expect(switched).toHaveBeenCalledTimes(1);
    http.verify();
  });
});
