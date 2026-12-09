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

export interface TrackingSnapshot {
  matchId: number;
  state: string;
  sport: { sportId: number; name: string };
  teams: { teamId: number; name: string }[];
  players: { playerId: number; name: string; teamId: number }[];
  ball: { ballId: number; isActive: boolean } | null;
  positions: LivePosition[];
}

export type PositionEvent =
  | { type: 'connected' }
  | { type: 'disconnected' }
  | { type: 'ended'; state: string }
  | { type: 'tracking'; snapshot: TrackingSnapshot }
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

function isTrackingSnapshot(value: unknown, matchId: number): value is TrackingSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Partial<TrackingSnapshot>;
  return data.matchId === matchId && typeof data.state === 'string' &&
    typeof data.sport?.name === 'string' && Number.isSafeInteger(data.sport.sportId) &&
    Array.isArray(data.teams) && data.teams.length === 2 &&
    data.teams.every((team) => Number.isSafeInteger(team?.teamId) && typeof team?.name === 'string') &&
    Array.isArray(data.players) &&
    data.players.every((player) => Number.isSafeInteger(player?.playerId) &&
      Number.isSafeInteger(player?.teamId) && typeof player?.name === 'string') &&
    (data.ball === null || (Number.isSafeInteger(data.ball?.ballId) && typeof data.ball?.isActive === 'boolean')) &&
    Array.isArray(data.positions) && data.positions.every((position) => isLivePosition(position, matchId));
}

@Injectable({ providedIn: 'root' })
export class PositionsService {
  constructor(private readonly zone: NgZone) {}

  watch(matchId: number): Observable<PositionEvent> {
    return new Observable((observer) => {
      const socket = io(`${new URL(environment.bussinesApiUrl).origin}/positions`, {
        query: { matchId: String(matchId) },
        withCredentials: true,
        transports: ['websocket'],
        // Sin esto socket.io reutiliza la conexión del chat (mismo origen) y la
        // suscripción llega sin matchId.
        forceNew: true,
      });

      socket.on('subscribed', () => this.zone.run(() => observer.next({ type: 'connected' })));
      socket.on('disconnect', () => this.zone.run(() => observer.next({ type: 'disconnected' })));
      socket.on('connect_error', (error: Error) =>
        this.zone.run(() => observer.error(new Error(
          error.message === 'El partido no está activo.'
            ? error.message
            : 'No se pudo conectar o autorizar el seguimiento en vivo.',
        ))),
      );
      socket.on('tracking.ended', (value: unknown) => {
        if (typeof value !== 'object' || value === null ||
          !('matchId' in value) || value.matchId !== matchId ||
          !('state' in value) || typeof value.state !== 'string') {
          this.zone.run(() => observer.error(new Error('Aviso de fin de seguimiento inválido.')));
          return;
        }
        const state = value.state;
        this.zone.run(() => {
          observer.next({ type: 'ended', state });
          observer.complete();
        });
      });
      socket.on('position.updated', (position: unknown) => {
        if (!isLivePosition(position, matchId)) {
          this.zone.run(() => observer.error(new Error('Invalid position received from the server.')));
          return;
        }
        this.zone.run(() => observer.next({ type: 'position', position }));
      });
      socket.on('tracking.updated', (snapshot: unknown) => {
        if (!isTrackingSnapshot(snapshot, matchId)) {
          this.zone.run(() => observer.error(new Error('Invalid tracking data received from the server.')));
          return;
        }
        this.zone.run(() => observer.next({ type: 'tracking', snapshot }));
      });

      return () => {
        socket.removeAllListeners();
        socket.disconnect();
      };
    });
  }
}
