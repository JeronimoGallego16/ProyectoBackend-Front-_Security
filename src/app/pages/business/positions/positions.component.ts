import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { LivePosition, PositionsService } from 'src/app/services/business/positions.service';

@Component({
  selector: 'app-positions',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <a routerLink="/matches">Back to matches</a>
    <h2>Live positions — match {{ matchId }}</h2>
    <p role="status">{{ status }}</p>
    <div class="field" aria-label="Match field with live positions">
      <div *ngIf="ball" class="ball" [style.left.%]="ball.x" [style.top.%]="ball.y" title="Ball">●</div>
      <div *ngFor="let player of players" class="player" [style.left.%]="player.x"
        [style.top.%]="player.y" [title]="'Player ' + player.playerId">{{ player.playerId }}</div>
    </div>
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
  players: LivePosition[] = [];
  private readonly subscriptions = new Subscription();
  private stream?: Subscription;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly positions: PositionsService,
  ) {}

  ngOnInit(): void {
    this.subscriptions.add(this.route.paramMap.subscribe((params) => {
      this.stream?.unsubscribe();
      this.ball = null;
      this.players = [];
      const id = Number(params.get('id'));
      if (!Number.isSafeInteger(id) || id < 1) {
        this.status = 'Invalid match identifier.';
        return;
      }
      this.matchId = id;
      this.status = 'Connecting...';
      this.stream = this.positions.watch(id).subscribe({
        next: (event) => {
          if (event.type === 'connected') this.status = 'Live updates connected.';
          else if (event.type === 'disconnected') this.status = 'Disconnected; reconnecting...';
          else if (event.position.ballId !== null) this.ball = event.position;
          else if (event.position.playerId !== null) {
            this.players = [...this.players.filter((p) => p.playerId !== event.position.playerId), event.position];
          }
        },
        error: (error: Error) => { this.status = error.message; },
      });
    }));
  }

  ngOnDestroy(): void {
    this.stream?.unsubscribe();
    this.subscriptions.unsubscribe();
  }
}
