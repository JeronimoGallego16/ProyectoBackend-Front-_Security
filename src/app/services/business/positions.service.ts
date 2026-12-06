import { Injectable, NgZone } from '@angular/core';
import { Observable } from 'rxjs';
import { io } from 'socket.io-client';
import { environment } from 'src/environment/environment';

export interface LivePosition {
  positionId: number;
  matchId: number;
  playerId: number | null;
  ballId: number | null;
  x: number;
  y: number;
  recordedAt: string;
}

export type PositionEvent =
  | { type: 'connected' }
  | { type: 'disconnected' }
  | { type: 'position'; position: LivePosition };

function isLivePosition(value: unknown, matchId: number): value is LivePosition {
  if (typeof value !== 'object' || value === null) return false;
  const position = value as Partial<LivePosition>;
  const ball = position.ballId;
  const player = position.playerId;
  return (
    Number.isSafeInteger(position.positionId) &&
    position.matchId === matchId &&
    ((ball === null && Number.isSafeInteger(player) && (player ?? 0) > 0) ||
      (player === null && Number.isSafeInteger(ball) && (ball ?? 0) > 0)) &&
    typeof position.x === 'number' && Number.isFinite(position.x) &&
    position.x >= 0 && position.x <= 100 &&
    typeof position.y === 'number' && Number.isFinite(position.y) &&
    position.y >= 0 && position.y <= 100 &&
    typeof position.recordedAt === 'string'
  );
}

@Injectable({ providedIn: 'root' })
export class PositionsService {
  constructor(private readonly zone: NgZone) {}

  watch(matchId: number): Observable<PositionEvent> {
    return new Observable((observer) => {
      const socket = io(`${environment.bussinesApiUrl}/positions`, {
        query: { matchId: String(matchId) },
        withCredentials: true,
        transports: ['websocket'],
      });

      socket.on('subscribed', () => this.zone.run(() => observer.next({ type: 'connected' })));
      socket.on('disconnect', () => this.zone.run(() => observer.next({ type: 'disconnected' })));
      socket.on('connect_error', () =>
        this.zone.run(() => observer.error(new Error('Unable to connect or authorize the live positions stream.'))),
      );
      socket.on('position.updated', (position: unknown) => {
        if (!isLivePosition(position, matchId)) {
          this.zone.run(() => observer.error(new Error('Invalid position received from the server.')));
          return;
        }
        this.zone.run(() => observer.next({ type: 'position', position }));
      });

      return () => {
        socket.removeAllListeners();
        socket.disconnect();
      };
    });
  }
}
