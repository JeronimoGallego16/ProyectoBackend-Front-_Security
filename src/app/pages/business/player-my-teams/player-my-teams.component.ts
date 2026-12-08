import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { switchMap } from 'rxjs/operators';
import { MaterialModule } from 'src/app/material.module';
import { PlayerTeam } from 'src/app/models/business/player-team.model';
import { PlayerTeamService } from 'src/app/services/business/player-team.service';
import { BusinessProfileService } from 'src/app/services/business/profile.service';

/** Read-only list of the teams the authenticated player belongs to. */
@Component({
  selector: 'app-player-my-teams',
  standalone: true,
  imports: [CommonModule, MaterialModule],
  template: `
    <mat-card class="cardWithShadow">
      <mat-card-content>
        <h4 class="m-b-16">My Teams</h4>
        <p *ngIf="isLoading">Loading...</p>
        <p *ngIf="errorMessage" class="text-error">{{ errorMessage }}</p>
        <p *ngIf="!isLoading && !errorMessage && teams.length === 0">
          You are not assigned to any team yet.
        </p>
        <mat-list *ngIf="teams.length">
          <mat-list-item *ngFor="let team of teams">
            <span matListItemTitle>{{ team.teamName }}</span>
            <span matListItemLine>
              Since {{ team.startDate | date }}
              <ng-container *ngIf="team.endDate">
                - until {{ team.endDate | date }}
              </ng-container>
            </span>
          </mat-list-item>
        </mat-list>
      </mat-card-content>
    </mat-card>
  `,
})
export class PlayerMyTeamsComponent implements OnInit {
  public teams: PlayerTeam[] = [];
  public isLoading = true;
  public errorMessage: string | null = null;

  constructor(
    private readonly BusinessProfileService: BusinessProfileService,
    private readonly playerTeamService: PlayerTeamService
  ) {}

  public ngOnInit(): void {
    this.BusinessProfileService
      .getPlayer()
      .pipe(switchMap((player) => this.playerTeamService.findByPlayer(player.playerId)))
      .subscribe({
        next: (teams) => {
          this.teams = teams;
          this.isLoading = false;
        },
        error: () => {
          this.errorMessage = 'Could not load your teams.';
          this.isLoading = false;
        },
      });
  }
}
