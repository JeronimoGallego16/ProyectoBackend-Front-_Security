import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Observable, Subscriber } from 'rxjs';
import { PositionEvent, PositionsService } from 'src/app/services/business/positions.service';
import { PositionsComponent } from './positions.component';

describe('PositionsComponent', () => {
  it('updates the ball and closes the previous stream when the match changes', () => {
    const params = new BehaviorSubject(convertToParamMap({ id: '7' }));
    let subscriber: Subscriber<PositionEvent>;
    const closed: number[] = [];
    const positions = {
      watch: jasmine.createSpy().and.callFake((id: number) =>
        new Observable<PositionEvent>((observer) => {
          subscriber = observer;
          return () => closed.push(id);
        })),
    };
    TestBed.configureTestingModule({
      imports: [PositionsComponent],
      providers: [
        { provide: ActivatedRoute, useValue: { paramMap: params } },
        { provide: PositionsService, useValue: positions },
      ],
    });
    const fixture = TestBed.createComponent(PositionsComponent);
    fixture.detectChanges();
    subscriber!.next({
      type: 'position',
      position: {
        positionId: 1, matchId: 7, ballId: 5, playerId: null,
        x: 25, y: 80, recordedAt: '2026-01-01T00:00:00Z',
      },
    });
    expect(fixture.componentInstance.ball?.x).toBe(25);
    params.next(convertToParamMap({ id: '8' }));
    expect(closed).toEqual([7]);
    expect(fixture.componentInstance.ball).toBeNull();
    fixture.destroy();
    expect(closed).toEqual([7, 8]);
  });
});
