import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, Observable, Subscriber } from 'rxjs';
import { PositionEvent, PositionsService } from 'src/app/services/business/positions.service';
import { environment } from 'src/environment/environment';
import { PositionsComponent } from './positions.component';
import { FeedbackHandlerService } from 'src/app/services/feedback-handler.service';

describe('PositionsComponent', () => {
  const base = `${environment.bussinesApiUrl}/api`;
  const position = {
    positionId: 1, matchId: 7, ballId: null, playerId: 8,
    x: 25, y: 80, recordedAt: '2026-01-01T00:00:00Z',
  };
  const snapshot = {
    matchId: 7, state: 'ACTIVE', sport: { sportId: 1, name: 'Fútbol' },
    teams: [{ teamId: 2, name: 'Local' }, { teamId: 3, name: 'Visitante' }],
    players: [{ playerId: 8, teamId: 2, name: 'Ana Ruiz' }],
    ball: { ballId: 5, isActive: true }, positions: [position],
  };
  let subscriber: Subscriber<PositionEvent>;
  let http: HttpTestingController;
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let closed: number[];

  beforeEach(() => {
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
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('restores players with team labels and provides no editing controls', () => {
    const fixture = TestBed.createComponent(PositionsComponent);
    fixture.detectChanges();
    http.expectOne(`${base}/matches/7/tracking`).flush(snapshot);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Local');
    expect(fixture.nativeElement.querySelector('.player').title).toContain('Ana Ruiz');
    expect(fixture.nativeElement.querySelector('input')).toBeNull();
    fixture.destroy();
  });

  it('keeps newer socket events over a delayed snapshot and closes old streams', () => {
    const fixture = TestBed.createComponent(PositionsComponent);
    fixture.detectChanges();
    const request = http.expectOne(`${base}/matches/7/tracking`);
    subscriber.next({ type: 'position', position: { ...position, positionId: 2, x: 50 } });
    request.flush(snapshot);
    expect(fixture.componentInstance.playerPosition(8)?.x).toBe(50);
    params.next(convertToParamMap({ id: '8' }));
    expect(closed).toEqual([7]);
    expect(fixture.componentInstance.playerPosition(8)).toBeUndefined();
    http.expectOne(`${base}/matches/8/tracking`).flush(
      { message: 'Configure la fase' }, { status: 400, statusText: 'Bad Request' },
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Configure la fase');
    fixture.destroy();
    expect(closed).toEqual([7, 8]);
  });

  it('ignores a position for an unrelated player and reloads participants', () => {
    const fixture = TestBed.createComponent(PositionsComponent);
    fixture.detectChanges();
    http.expectOne(`${base}/matches/7/tracking`).flush(snapshot);
    subscriber.next({ type: 'position', position: { ...position, playerId: 99 } });
    http.expectOne(`${base}/matches/7/tracking`).flush(snapshot);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.player').length).toBe(1);
    fixture.destroy();
  });

  it('updates the visible participants when the live roster changes', () => {
    const fixture = TestBed.createComponent(PositionsComponent);
    fixture.detectChanges();
    http.expectOne(`${base}/matches/7/tracking`).flush(snapshot);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.player').length).toBe(1);
    subscriber.next({ type: 'tracking', snapshot: { ...snapshot, players: [], positions: [] } });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.player').length).toBe(0);
    fixture.destroy();
  });

  it('draws volleyball markings for a volleyball match', () => {
    const fixture = TestBed.createComponent(PositionsComponent);
    fixture.detectChanges();
    http.expectOne(`${base}/matches/7/tracking`).flush({
      ...snapshot, sport: { sportId: 2, name: 'Voleibol' },
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.attack-line').length).toBe(2);
    expect(fixture.nativeElement.querySelector('.center-circle')).toBeNull();
    fixture.destroy();
  });

  it('notifies the spectator and removes the board when the match ends', () => {
    const feedback = TestBed.inject(FeedbackHandlerService);
    spyOn(feedback, 'info');
    const fixture = TestBed.createComponent(PositionsComponent);
    fixture.detectChanges();
    http.expectOne(`${base}/matches/7/tracking`).flush(snapshot);
    subscriber.next({ type: 'ended', state: 'FINISHED' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('seguimiento en vivo finalizado');
    expect(fixture.nativeElement.querySelector('.field')).toBeNull();
    expect(feedback.info).toHaveBeenCalled();
    fixture.destroy();
  });

  it('reports the reason for a rejected connection', () => {
    const feedback = TestBed.inject(FeedbackHandlerService);
    spyOn(feedback, 'error');
    const fixture = TestBed.createComponent(PositionsComponent);
    fixture.detectChanges();
    const pending = http.expectOne(`${base}/matches/7/tracking`);
    subscriber.error(new Error('El partido no está activo.'));
    expect(pending.cancelled).toBeTrue();
    expect(feedback.error).toHaveBeenCalledWith('TRACKING_CONNECTION', 'El partido no está activo.');
    fixture.destroy();
  });
});
