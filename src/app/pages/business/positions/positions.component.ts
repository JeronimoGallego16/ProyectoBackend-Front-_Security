import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { MaterialModule } from 'src/app/material.module';
import { LivePosition, PositionsService, TrackingSnapshot } from 'src/app/services/business/positions.service';
import { environment } from 'src/environment/environment';
import { FeedbackHandlerService } from 'src/app/services/feedback-handler.service';

@Component({
  selector: 'app-positions',
  standalone: true,
  imports: [CommonModule, RouterLink, MaterialModule],
  template: `
    <mat-card class="mb-6">
      <mat-card-header>
        <mat-card-title>Posiciones en vivo · partido #{{ matchId }}</mat-card-title>
      </mat-card-header>
      <mat-card-content>
        <p role="status">{{ status }}</p>
        @if (error) { <p class="text-red-700" role="alert">{{ error }}</p> }
        @if (loading) { <p>Cargando seguimiento...</p> }
        @if (snapshot; as data) {
          <p>{{ data.sport.name }} · Estado al cargar: {{ data.state }}</p>
          <p>Última actualización recibida: {{ lastUpdate ? (lastUpdate | date:'medium') : 'sin actualizaciones' }}</p>
          @if (!data.ball) { <p>Aún no hay una pelota registrada para este partido.</p> }
          @if (data.ball && !data.ball.isActive) { <p>La pelota está inactiva.</p> }
          <div class="legend">
            @for (team of data.teams; track team.teamId; let i = $index) {
              <span><span class="swatch" [class.away]="i === 1"></span> {{ team.name }}</span>
            }
          </div>
          <div class="field" [class.court]="fieldType(data.sport.name) !== 'football'"
            [class.volleyball]="fieldType(data.sport.name) === 'volleyball'"
            aria-label="Cancha con posiciones en vivo">
            <div class="middle-line"></div>
            @if (fieldType(data.sport.name) !== 'volleyball') { <div class="center-circle"></div> }
            @if (fieldType(data.sport.name) === 'football') {
              <div class="penalty-area home-area"></div><div class="penalty-area away-area"></div>
            }
            @if (fieldType(data.sport.name) === 'basketball') {
              <div class="basket-area home-area"></div><div class="basket-area away-area"></div>
            }
            @if (fieldType(data.sport.name) === 'volleyball') {
              <div class="attack-line home-area"></div><div class="attack-line away-area"></div>
            }
            @for (player of data.players; track player.playerId) {
              @if (playerPosition(player.playerId); as position) {
                <div class="player" [class.away]="player.teamId === data.teams[1].teamId"
                  [style.left.%]="position.x" [style.top.%]="position.y"
                  [title]="player.name + ' · ' + teamName(player.teamId)"
                  [attr.aria-label]="player.name + ' · ' + teamName(player.teamId)">
                  {{ initials(player.name) }}
                </div>
                @if (fieldType(data.sport.name) === 'generic') {
                  <p>Se muestra una cancha genérica para este deporte.</p>
                }
              }
            }
            @if (ballPosition(); as ball) {
              <div class="ball" [style.left.%]="ball.x" [style.top.%]="ball.y" title="Pelota" aria-label="Pelota">●</div>
            }
          </div>
          @if (data.players.length === 0) { <p>No hay jugadores vigentes en los equipos del partido.</p> }
        }
        <a mat-stroked-button routerLink="/matches" class="mt-4">
          <mat-icon>arrow_back</mat-icon> Volver a partidos
        </a>
      </mat-card-content>
    </mat-card>
  `,
  styles: [`
    .field { position: relative; width: 100%; max-width: 900px; aspect-ratio: 2 / 1;
      background: #34834b; border: 3px solid white; overflow: hidden; }
    .field.court { background: #c78d56; }
    .middle-line { position: absolute; left: 50%; height: 100%; border-left: 2px solid white; }
    .center-circle { position: absolute; left: 50%; top: 50%; width: 15%; aspect-ratio: 1;
      transform: translate(-50%, -50%); border: 2px solid white; border-radius: 50%; }
    .penalty-area, .basket-area { position: absolute; top: 25%; width: 14%; height: 50%; border: 2px solid white; }
    .basket-area { top: 32%; height: 36%; border-radius: 0 50% 50% 0; }
    .home-area { left: 0; }
    .away-area { right: 0; }
    .basket-area.away-area { border-radius: 50% 0 0 50%; }
    .volleyball { background: #d78c59; }
    .attack-line { position: absolute; top: 0; height: 100%; border-left: 2px solid white; }
    .attack-line.home-area { left: 32%; }
    .attack-line.away-area { right: 32%; }
    .ball, .player { position: absolute; transform: translate(-50%, -50%); }
    .ball { color: white; font-size: 24px; text-shadow: 0 0 3px black; }
    .player { display: grid; place-items: center; min-width: 30px; min-height: 30px;
      background: #13559a; color: white; border: 1px solid white; border-radius: 50%; font-size: 12px; }
    .player.away, .swatch.away { background: #a42828; }
    .legend { display: flex; gap: 1rem; margin: 0.75rem 0; flex-wrap: wrap; }
    .swatch { display: inline-block; width: 12px; height: 12px; border-radius: 50%; background: #13559a; }
  `],
})
export class PositionsComponent implements OnInit, OnDestroy {
  matchId = 0;
  status = 'Conectando...';
  error = '';
  loading = false;
  snapshot: TrackingSnapshot | null = null;
  lastUpdate: string | null = null;
  private readonly positionsByTarget = new Map<string, LivePosition>();
  private readonly subscriptions = new Subscription();
  private matchSubscriptions = new Subscription();
  private snapshotRequest?: Subscription;
  private readonly base = `${environment.bussinesApiUrl}/api`;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly positions: PositionsService,
    private readonly http: HttpClient,
    private readonly feedback: FeedbackHandlerService,
  ) {}

  ngOnInit(): void {
    this.subscriptions.add(this.route.paramMap.subscribe((params) => {
      this.matchSubscriptions.unsubscribe();
      this.snapshotRequest?.unsubscribe();
      this.matchSubscriptions = new Subscription();
      this.positionsByTarget.clear();
      this.snapshot = null;
      this.lastUpdate = null;
      this.error = '';
      this.loading = false;
      const id = Number(params.get('id'));
      if (!Number.isSafeInteger(id) || id < 1) {
        this.status = 'Identificador de partido inválido.';
        return;
      }
      this.matchId = id;
      this.status = 'Conectando...';
      this.matchSubscriptions.add(this.positions.watch(id).subscribe({
        next: (event) => {
          if (event.type === 'connected') {
            this.status = 'Conectado; esperando las primeras posiciones en vivo...';
            this.loadSnapshot();
          } else if (event.type === 'disconnected') {
            this.status = 'Desconectado; intentando reconectar...';
          } else if (event.type === 'ended') {
            this.snapshotRequest?.unsubscribe();
            this.loading = false;
            this.snapshot = null;
            this.positionsByTarget.clear();
            this.status = 'El partido ya no está activo; seguimiento en vivo finalizado.';
            this.feedback.info('TRACKING_ENDED', this.status);
          } else if (event.type === 'tracking') {
            this.snapshotRequest?.unsubscribe();
            this.loading = false;
            this.error = '';
            this.applySnapshot(event.snapshot);
          } else {
            this.status = 'Conectado en vivo.';
            this.applyPosition(event.position);
            this.lastUpdate = event.position.recordedAt;
            if (this.snapshot && (
              (event.position.ballId !== null && event.position.ballId !== this.snapshot.ball?.ballId) ||
              (event.position.playerId !== null && !this.snapshot.players.some((p) => p.playerId === event.position.playerId))
            )) this.loadSnapshot();
          }
        },
        error: (error: unknown) => {
          this.snapshotRequest?.unsubscribe();
          this.loading = false;
          this.status = error instanceof Error ? error.message : 'No se pudo conectar al seguimiento en vivo.';
          this.feedback.error('TRACKING_CONNECTION', this.status);
        },
      }));
      this.loadSnapshot();
    }));
  }

  private loadSnapshot(): void {
    this.snapshotRequest?.unsubscribe();
    this.loading = true;
    this.snapshotRequest = this.http.get<TrackingSnapshot>(`${this.base}/matches/${this.matchId}/tracking`)
      .subscribe({
        next: (snapshot) => {
          this.applySnapshot(snapshot);
          this.loading = false;
          this.error = '';
        },
        error: (error: unknown) => {
          this.loading = false;
          this.snapshot = null;
          const message = error instanceof HttpErrorResponse ? error.error?.message : undefined;
          this.error = typeof message === 'string' ? message : 'No se pudo cargar el seguimiento.';
        },
      });
  }

  private applySnapshot(snapshot: TrackingSnapshot): void {
    if (snapshot.state.trim().toUpperCase() !== 'ACTIVE') {
      this.snapshot = null;
      return;
    }
    this.snapshot = snapshot;
    snapshot.positions.forEach((position) => this.applyPosition(position));
  }

  private applyPosition(position: LivePosition): void {
    if (position.matchId !== this.matchId) return;
    const key = position.playerId !== null ? `player:${position.playerId}` : `ball:${position.ballId}`;
    const previous = this.positionsByTarget.get(key);
    if (!previous || Date.parse(position.recordedAt) > Date.parse(previous.recordedAt) ||
      (Date.parse(position.recordedAt) === Date.parse(previous.recordedAt) && position.positionId > previous.positionId)) {
      this.positionsByTarget.set(key, position);
    }
  }

  playerPosition(id: number): LivePosition | undefined { return this.positionsByTarget.get(`player:${id}`); }
  ballPosition(): LivePosition | undefined {
    return this.snapshot?.ball ? this.positionsByTarget.get(`ball:${this.snapshot.ball.ballId}`) : undefined;
  }
  teamName(id: number): string { return this.snapshot?.teams.find((team) => team.teamId === id)?.name ?? ''; }
  initials(name: string): string { return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase(); }
  fieldType(sport: string): 'football' | 'basketball' | 'volleyball' | 'generic' {
    if (/f[uú]tbol|football|soccer/i.test(sport)) return 'football';
    if (/basket|baloncesto|b[aá]squet/i.test(sport)) return 'basketball';
    if (/voleibol|volleyball/i.test(sport)) return 'volleyball';
    return 'generic';
  }

  ngOnDestroy(): void {
    this.snapshotRequest?.unsubscribe();
    this.matchSubscriptions.unsubscribe();
    this.subscriptions.unsubscribe();
  }
}
