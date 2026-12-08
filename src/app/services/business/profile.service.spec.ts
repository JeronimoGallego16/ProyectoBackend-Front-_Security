import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from 'src/environment/environment';
import { authInterceptor } from '../auth.interceptor';
import { BusinessProfileService } from './profile.service';

describe('BusinessProfileService', () => {
  let service: BusinessProfileService;
  let http: HttpTestingController;
  const baseUrl = `${environment.bussinesApiUrl}/api`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(BusinessProfileService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('uses the business API and cookies for both profiles without a CSRF request', () => {
    const player = {
      name: 'Ana', lastName: 'Smith', birthDate: '2000-01-01',
      gender: 'OTHER' as const, email: 'ana@example.com', identification: '123',
    };
    service.getFan().subscribe();
    service.createFan().subscribe();
    service.getPlayer().subscribe();
    service.createPlayer(player).subscribe();

    for (const [path, method, body] of [
      ['/fans/me', 'GET', null],
      ['/fans/me', 'POST', null],
      ['/players/me', 'GET', null],
      ['/players/me', 'POST', player],
    ] as const) {
      const request = http.expectOne((req) => req.url === `${baseUrl}${path}` && req.method === method);
      expect(request.request.withCredentials).toBeTrue();
      expect(request.request.headers.has('X-XSRF-TOKEN')).toBeFalse();
      expect(request.request.body).toEqual(body);
      request.flush({});
    }

    http.expectOne(`${environment.apiUrl}/api/auth/csrf`).flush({ token: 't' });
    for (const type of ['FAN', 'PLAYER']) {
      const grant = http.expectOne(`${environment.apiUrl}/api/users/me/profile-roles/${type}`);
      expect(grant.request.method).toBe('POST');
      grant.flush({ roles: [type] });
      http.expectOne(`${environment.apiUrl}/api/users/me/roles`).flush({ roles: ['FAN', 'PLAYER'] });
    }
  });
});
