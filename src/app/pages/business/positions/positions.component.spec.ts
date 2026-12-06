import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Observable, of, Subscriber } from 'rxjs';
import { PositionEvent, PositionsService } from 'src/app/services/business/positions.service';
import { AuthorizationService } from 'src/app/services/security/authorization.service';
import { environment } from 'src/environment/environment';
import { PositionsComponent } from './positions.component';

describe('PositionsComponent', () => {
  const base = `${environment.bussinesApiUrl}/api`;
  const ball = { ballId: 5, matchId: 7, isActive: true };
  const position = {
    positionId: 1, matchId: 7, ballId: 5, playerId: null,
    x: 25, y: 80, recordedAt: '2026-01-01T00:00:00Z',
  };
  let subscriber: Subscriber<PositionEvent>;
  let http: HttpTestingController;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let closed: number[];
  let admin: boolean;

  beforeEach(() => {
    admin = true;
    closed = [];
    params = new BehaviorSubject(convertToParamMap({ id: '7' }));
    TestBed.configureTestingModule({
      imports: [PositionsComponent],
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params } },
        { provide: PositionsService, useValue: {
          watch: (id: number) => new Observable<PositionEvent>((observer) => {
            subscriber = observer;
            return () => closed.push(id);
          }),
        } },
        { provide: AuthorizationService, useValue: {
          getCurrentUserRoles: () => of(admin ? ['ADMIN'] : ['CONSULTOR']),
          hasRole: (roles: string[]) => roles.includes('ADMIN'),
        } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('creates a missing ball and records only valid manual coordinates', () => {
    const fixture = TestBed.createComponent(PositionsComponent);
    fixture.detectChanges();
    http.expectOne(`${base}/matches/7/ball`).flush({}, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Todavía no hay una pelota');
    fixture.componentInstance.createBall();
    http.expectOne(`${base}/matches/7/ball`).flush(ball);
    fixture.componentInstance.x = -1;
    fixture.componentInstance.y = 80;
    fixture.componentInstance.savePosition();
    expect(fixture.componentInstance.positionError).toContain('entre 0 y 100');
    http.expectNone(`${base}/spatial-positions`);
    fixture.componentInstance.x = 25;
    fixture.componentInstance.savePosition();
    const request = http.expectOne(`${base}/spatial-positions`);
    expect(request.request.body).toEqual({ matchId: 7, ballId: 5, x: 25, y: 80 });
    request.flush(position);
    expect(fixture.componentInstance.ball?.x).toBe(25);
    fixture.destroy();
  });

  it('keeps a newer live position over an older HTTP response and closes streams on route changes', () => {
    const fixture = TestBed.createComponent(PositionsComponent);
    fixture.detectChanges();
    http.expectOne(`${base}/matches/7/ball`).flush(ball);
    const latest = http.expectOne(`${base}/matches/7/positions/latest?ballId=5`);
    subscriber.next({ type: 'position', position: { ...position, positionId: 2, x: 50 } });
    latest.flush(position);
    expect(fixture.componentInstance.ball?.x).toBe(50);
    params.next(convertToParamMap({ id: '8' }));
    expect(closed).toEqual([7]);
    expect(fixture.componentInstance.ball).toBeNull();
    http.expectOne(`${base}/matches/8/ball`).flush({}, { status: 404, statusText: 'Not Found' });
    fixture.destroy();
    expect(closed).toEqual([7, 8]);
  });

  it('restores a saved position and hides write controls from a consultant', () => {
    admin = false;
    const fixture = TestBed.createComponent(PositionsComponent);
    fixture.detectChanges();
    http.expectOne(`${base}/matches/7/ball`).flush(ball);
    http.expectOne(`${base}/matches/7/positions/latest?ballId=5`).flush(position);
    fixture.detectChanges();
    expect(fixture.componentInstance.ball?.x).toBe(25);
    expect(fixture.nativeElement.querySelector('[aria-label="Controles de prueba de pelota"]')).toBeNull();
    fixture.componentInstance.savePosition();
    http.expectNone(`${base}/spatial-positions`);
    fixture.destroy();
  });

  it('shows an empty position after a 404 and refreshes it when the live stream reconnects', () => {
    const fixture = TestBed.createComponent(PositionsComponent);
    fixture.detectChanges();
    http.expectOne(`${base}/matches/7/ball`).flush(ball);
    http.expectOne(`${base}/matches/7/positions/latest?ballId=5`)
      .flush({}, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('no hay una posición');
    subscriber.next({ type: 'connected' });
    http.expectOne(`${base}/matches/7/ball`).flush(ball);
    http.expectOne(`${base}/matches/7/positions/latest?ballId=5`).flush(position);
    expect(fixture.componentInstance.ball?.x).toBe(25);
    fixture.destroy();
  });
});
