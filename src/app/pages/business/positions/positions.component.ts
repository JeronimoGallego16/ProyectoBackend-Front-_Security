import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { LivePosition, PositionsService } from 'src/app/services/business/positions.service';
import { AuthorizationService } from 'src/app/services/security/authorization.service';
import { environment } from 'src/environment/environment';

interface Ball {
  ballId: number;
  matchId: number;
  isActive: boolean;
}

@Component({
  selector: 'app-positions',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <a routerLink="/matches">Back to matches</a>
    <h2>Live positions — match {{ matchId }}</h2>
    <p role="status">{{ status }}</p>
    <p *ngIf="positionError" role="alert">{{ positionError }}</p>
    <p *ngIf="rolesError" role="alert">{{ rolesError }}</p>
    <p *ngIf="loadingBall">Cargando pelota y última posición...</p>
    <p *ngIf="!loadingBall && ballMissing">Todavía no hay una pelota registrada para este partido.</p>
    <p *ngIf="!loadingBall && ballRecord && !ball && !positionError">Todavía no hay una posición registrada para la pelota.</p>
    <p *ngIf="ballRecord && !ballRecord.isActive">La pelota está inactiva; no se pueden registrar posiciones.</p>
    <div class="field" aria-label="Match field with live positions">
      <div *ngIf="ball" class="ball" [style.left.%]="ball.x" [style.top.%]="ball.y" title="Ball">●</div>
      <div *ngFor="let player of players" class="player" [style.left.%]="player.x"
        [style.top.%]="player.y" [title]="'Player ' + player.playerId">{{ player.playerId }}</div>
    </div>
    <section *ngIf="isAdmin" aria-label="Controles de prueba de pelota">
      <h3>Controles manuales de prueba</h3>
      <button *ngIf="ballMissing" type="button" (click)="createBall()" [disabled]="busy || loadingBall">
        Crear pelota
      </button>
      <div *ngIf="ballRecord">
        <label>X (0–100) <input type="number" min="0" max="100" step="any" [(ngModel)]="x" [disabled]="busy"></label>
        <label>Y (0–100) <input type="number" min="0" max="100" step="any" [(ngModel)]="y" [disabled]="busy"></label>
        <button type="button" (click)="savePosition()" [disabled]="busy || !ballRecord.isActive">Registrar posición</button>
      </div>
      <p>La posición cambia únicamente cuando se registra o llega una actualización en vivo.</p>
    </section>
  `,
  styles: [`
    .field { position: relative; width: 100%; max-width: 900px; aspect-ratio: 2 / 1;
      background: #34834b; border: 3px solid white; overflow: hidden; }
    .ball, .player { position: absolute; transform: translate(-50%, -50%); }
    .ball { color: white; font-size: 24px; text-shadow: 0 0 3px black; }
    .player { background: #13559a; color: white; border-radius: 50%; padding: 5px; }
  `],
})
export class PositionsComponent implements OnInit, OnDestroy {
  matchId = 0;
  status = 'Connecting...';
  ball: LivePosition | null = null;
  ballRecord: Ball | null = null;
  ballMissing = false;
  loadingBall = false;
  busy = false;
  x: number | null = null;
  y: number | null = null;
  isAdmin = false;
  positionError = '';
  rolesError = '';
  players: LivePosition[] = [];
  private readonly subscriptions = new Subscription();
  private matchSubscriptions = new Subscription();
  private ballRequest?: Subscription;
  private positionRequest?: Subscription;
  private readonly base = `${environment.bussinesApiUrl}/api`;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly positions: PositionsService,
    private readonly http: HttpClient,
    private readonly authorization: AuthorizationService,
  ) {}

  ngOnInit(): void {
    this.subscriptions.add(this.authorization.getCurrentUserRoles().subscribe({
      next: (roles) => this.isAdmin = this.authorization.hasRole(roles, 'ADMIN'),
      error: () => this.rolesError = 'No se pudieron cargar los permisos de administración.',
    }));
    this.subscriptions.add(this.route.paramMap.subscribe((params) => {
      this.matchSubscriptions.unsubscribe();
      this.matchSubscriptions = new Subscription();
      this.ballRequest?.unsubscribe();
      this.positionRequest?.unsubscribe();
      this.ball = null;
      this.ballRecord = null;
      this.ballMissing = false;
      this.loadingBall = false;
      this.busy = false;
      this.positionError = '';
      this.x = this.y = null;
      this.players = [];
      const id = Number(params.get('id'));
      if (!Number.isSafeInteger(id) || id < 1) {
        this.status = 'Invalid match identifier.';
        return;
      }
      this.matchId = id;
      this.status = 'Connecting...';
      this.matchSubscriptions.add(this.positions.watch(id).subscribe({
        next: (event) => {
          if (event.type === 'connected') {
            this.status = 'Live updates connected.';
            this.loadBall();
          }
          else if (event.type === 'disconnected') this.status = 'Disconnected; reconnecting...';
          else if (event.position.ballId !== null) this.applyBallPosition(event.position);
          else if (event.position.playerId !== null) {
            this.players = [...this.players.filter((p) => p.playerId !== event.position.playerId), event.position];
          }
        },
        error: (error: Error) => { this.status = error.message; },
      }));
      this.loadBall();
    }));
  }

  createBall(): void {
    if (!this.isAdmin || this.busy || this.loadingBall || !this.ballMissing) return;
    this.ballRequest?.unsubscribe();
    this.positionRequest?.unsubscribe();
    this.busy = true;
    this.positionError = '';
    this.matchSubscriptions.add(this.http.post<Ball>(`${this.base}/matches/${this.matchId}/ball`, {})
      .pipe(finalize(() => this.busy = false)).subscribe({
        next: (ball) => {
          this.ballRecord = ball;
          this.ballMissing = false;
        },
        error: (error: unknown) => this.showError(error, 'No se pudo crear la pelota.'),
      }));
  }

  savePosition(): void {
    if (!this.isAdmin || this.busy || !this.ballRecord?.isActive) return;
    if (this.x === null || this.y === null || !Number.isFinite(this.x) || !Number.isFinite(this.y) ||
        this.x < 0 || this.x > 100 || this.y < 0 || this.y > 100) {
      this.positionError = 'Las coordenadas X e Y deben estar entre 0 y 100.';
      return;
    }
    this.busy = true;
    this.positionError = '';
    this.matchSubscriptions.add(this.http.post<LivePosition>(`${this.base}/spatial-positions`, {
      matchId: this.matchId, ballId: this.ballRecord.ballId, x: this.x, y: this.y,
    }).pipe(finalize(() => this.busy = false)).subscribe({
      next: (position) => this.applyBallPosition(position),
      error: (error: unknown) => this.showError(error, 'No se pudo registrar la posición.'),
    }));
  }

  private loadBall(): void {
    if (this.busy) return;
    this.ballRequest?.unsubscribe();
    this.positionRequest?.unsubscribe();
    this.loadingBall = true;
    this.ballRequest = this.http.get<Ball>(`${this.base}/matches/${this.matchId}/ball`).subscribe({
      next: (ball) => {
        this.ballRecord = ball;
        this.ballMissing = false;
        this.positionRequest = this.http.get<LivePosition>(
          `${this.base}/matches/${this.matchId}/positions/latest?ballId=${ball.ballId}`,
        ).pipe(finalize(() => this.loadingBall = false)).subscribe({
          next: (position) => this.applyBallPosition(position),
          error: (error: unknown) => {
            if (!(error instanceof HttpErrorResponse && error.status === 404)) {
              this.showError(error, 'No se pudo cargar la última posición.');
            }
          },
        });
      },
      error: (error: unknown) => {
        this.loadingBall = false;
        if (error instanceof HttpErrorResponse && error.status === 404) {
          this.ballRecord = null;
          this.ballMissing = true;
        } else {
          this.showError(error, 'No se pudo cargar la pelota.');
        }
      },
    });
  }

  private applyBallPosition(position: LivePosition): void {
    if (position.matchId !== this.matchId) return;
    if (!this.ball || Date.parse(position.recordedAt) > Date.parse(this.ball.recordedAt) ||
        (Date.parse(position.recordedAt) === Date.parse(this.ball.recordedAt) &&
          position.positionId > this.ball.positionId)) {
      this.ball = position;
    }
  }

  private showError(error: unknown, fallback: string): void {
    const message = error instanceof HttpErrorResponse ? error.error?.message : undefined;
    this.positionError = typeof message === 'string' ? message : fallback;
  }

  ngOnDestroy(): void {
    this.ballRequest?.unsubscribe();
    this.positionRequest?.unsubscribe();
    this.matchSubscriptions.unsubscribe();
    this.subscriptions.unsubscribe();
  }
}
