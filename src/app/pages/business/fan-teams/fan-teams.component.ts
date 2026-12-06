import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { forkJoin, Observable, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import {
  AssignmentTableColumn,
  AssignmentTableComponent,
  AssignmentTableRow,
} from 'src/app/components/assignment-table/assignment-table.component';
import { ConfirmDialogComponent } from 'src/app/components/confirm-dialog/confirm-dialog.component';
import { MaterialModule } from 'src/app/material.module';
import { FanProfile } from 'src/app/models/business/fan.model';
import { FanTeam } from 'src/app/models/business/fan-team.model';
import { Team } from 'src/app/models/business/team.model';
import { CreateFanTeamDTO } from 'src/app/models/dtos/business/create-fan-team.dto';
import { FeedbackCase } from 'src/app/models/feedback-case';
import { FanTeamService } from 'src/app/services/business/fan-team.service';
import { FanService } from 'src/app/services/business/fan.service';
import { TeamService } from 'src/app/services/business/team.service';
import { FeedbackHandlerService } from 'src/app/services/feedback-handler.service';

interface ApiError {
  status?: number;
  error?: { message?: string | string[] };
}

/**
 * Presentation page that allows an authenticated fan to manage team associations.
 */
@Component({
  selector: 'app-fan-teams',
  standalone: true,
  imports: [
    CommonModule,
    MaterialModule,
    AssignmentTableComponent,
    ConfirmDialogComponent,
  ],
  templateUrl: './fan-teams.component.html',
  styleUrls: ['./fan-teams.component.scss'],
})
export class FanTeamsComponent implements OnInit {
  /** Columns displayed by the shared assignment table. */
  public readonly assignmentTableColumns: ReadonlyArray<AssignmentTableColumn> = [
    { header: 'Team ID' },
    { header: 'Team', emphasized: true },
    { header: 'Category' },
  ];

  public fanProfile: FanProfile | null = null;
  public teams: Team[] = [];
  public myAssociations: FanTeam[] = [];
  public selectedTeamIds = new Set<number>();
  public pendingTeamId: number | null = null;
  public pendingRemoval: FanTeam | null = null;
  public isLoading = false;
  public isSaving = false;
  public isRegistering = false;
  public confirmRemovalOpen = false;
  public pageLoadError: string | null = null;
  public isFanMissing = false;

  /**
   * Creates the fan teams page.
   *
   * @param fanService - Service providing fan profile access.
   * @param fanTeamService - Service managing fan-team associations.
   * @param teamService - Service providing available teams.
   * @param feedbackHandlerService - Service used to publish toast feedback.
   */
  constructor(
    private readonly fanService: FanService,
    private readonly fanTeamService: FanTeamService,
    private readonly teamService: TeamService,
    private readonly feedbackHandlerService: FeedbackHandlerService
  ) {}

  /**
   * Loads the fan profile, available teams, and current associations.
   */
  public ngOnInit(): void {
    this.loadPageData();
  }

  /**
   * Loads all data required by the fan teams page.
   */
  public loadPageData(): void {
    this.isLoading = true;
    this.pageLoadError = null;
    this.isFanMissing = false;

    forkJoin({
      profile: this.fanService.getMyProfile().pipe(
        catchError((error: ApiError) => {
          if (error?.status === 404) {
            this.isFanMissing = true;
            return of(null);
          }
          throw error;
        })
      ),
      teams: this.teamService.findAll(),
      myTeams: this.fanTeamService.findMyTeams().pipe(
        catchError((error: ApiError) => {
          if (error?.status === 404) {
            this.isFanMissing = true;
            return of([] as FanTeam[]);
          }
          throw error;
        })
      ),
    })
      .pipe(finalize(() => (this.isLoading = false)))
      .subscribe({
        next: ({ profile, teams, myTeams }) => {
          this.fanProfile = profile;
          this.teams = teams;
          this.myAssociations = profile ? myTeams : [];
          this.syncSelection();
        },
        error: (error: ApiError) => {
          this.pageLoadError =
            this.getApiMessage(error) ?? 'Could not load fan team data. Please try again.';
          this.feedbackHandlerService.error(
            String(error?.status ?? FeedbackCase.SERVER_ERROR),
            this.pageLoadError
          );
        },
      });
  }

  /**
   * Registers the authenticated user as a fan and reloads the page data.
   */
  public registerAsFan(): void {
    this.isRegistering = true;
    this.fanService
      .registerMe()
      .pipe(finalize(() => (this.isRegistering = false)))
      .subscribe({
        next: (profile) => {
          this.fanProfile = profile;
          this.isFanMissing = false;
          this.feedbackHandlerService.success(
            FeedbackCase.CREATED,
            'Fan profile ready. You can now associate teams.'
          );
          this.loadPageData();
        },
        error: (error: ApiError) => {
          if (error?.status === 409) {
            this.isFanMissing = false;
            this.loadPageData();
            return;
          }
          this.feedbackHandlerService.error(
            String(error?.status ?? FeedbackCase.SERVER_ERROR),
            this.getApiMessage(error) ?? 'Could not register the fan profile.'
          );
        },
      });
  }

  /**
   * Returns the number of teams currently associated with the fan.
   *
   * @returns Count of associated teams.
   */
  public get associatedCount(): number {
    return this.myAssociations.length;
  }

  /**
   * Returns the number of available teams not currently associated.
   *
   * @returns Count of available teams.
   */
  public get availableCount(): number {
    const associatedIds = this.getAssociatedTeamIds();
    return this.teams.filter((team) => !associatedIds.has(team.teamId)).length;
  }

  /**
   * Builds display rows for the shared assignment table.
   *
   * @returns Team rows with assignment and selection state.
   */
  public get assignmentTableRows(): AssignmentTableRow[] {
    const associatedIds = this.getAssociatedTeamIds();
    return this.teams.map((team) => {
      const assigned = associatedIds.has(team.teamId);
      const isPending = this.pendingTeamId === team.teamId || this.isSaving;
      return {
        id: team.teamId,
        values: [team.teamId, team.name, team.category],
        status: assigned ? 'Associated' : 'Available',
        selectable: !assigned,
        selected: this.selectedTeamIds.has(team.teamId),
        actionLabel: assigned ? 'Remove' : undefined,
        actionIcon: assigned ? 'link_off' : undefined,
        actionHint: assigned ? undefined : 'Select to associate',
        muted: assigned || isPending,
      };
    });
  }

  /**
   * Toggles selection for an available team.
   *
   * @param teamId - Identifier of the selected team.
   */
  public onAssignmentTableSelection(teamId: number | string): void {
    const id = Number(teamId);
    if (this.getAssociatedTeamIds().has(id) || this.pendingTeamId === id || this.isSaving) {
      return;
    }
    if (this.selectedTeamIds.has(id)) {
      this.selectedTeamIds.delete(id);
    } else {
      this.selectedTeamIds.add(id);
    }
  }

  /**
   * Opens the removal confirmation for an associated team.
   *
   * @param teamId - Identifier of the associated team.
   */
  public onAssignmentTableAction(teamId: number | string): void {
    const id = Number(teamId);
    const association = this.myAssociations.find((item) => item.teamId === id);
    if (association) {
      this.pendingRemoval = association;
      this.confirmRemovalOpen = true;
    }
  }

  /**
   * Creates team associations for the currently selected teams.
   */
  public assignSelectedTeams(): void {
    if (!this.fanProfile) {
      this.feedbackHandlerService.warning(
        FeedbackCase.BAD_REQUEST,
        'Register as a fan before associating teams.'
      );
      return;
    }
    if (!this.fanProfile.isActive) {
      this.feedbackHandlerService.warning(
        FeedbackCase.BAD_REQUEST,
        'The fan must be active to associate with a team.'
      );
      return;
    }
    if (this.selectedTeamIds.size === 0) {
      this.feedbackHandlerService.warning(
        FeedbackCase.BAD_REQUEST,
        'Select at least one available team.'
      );
      return;
    }

    const teamIds = Array.from(this.selectedTeamIds);
    const requests: Observable<FanTeam>[] = teamIds.map((teamId) => {
      const payload: CreateFanTeamDTO = { teamId };
      return this.fanTeamService.createMine(payload);
    });

    this.isSaving = true;
    forkJoin(requests)
      .pipe(finalize(() => (this.isSaving = false)))
      .subscribe({
        next: () => {
          this.feedbackHandlerService.success(
            FeedbackCase.CREATED,
            'Teams associated successfully.'
          );
          this.selectedTeamIds.clear();
          this.refreshMyAssociations();
        },
        error: (error: ApiError) => {
          this.handleAssociationError(error);
          this.refreshMyAssociations();
        },
      });
  }

  /**
   * Cancels the pending association removal.
   */
  public cancelRemoval(): void {
    this.confirmRemovalOpen = false;
    this.pendingRemoval = null;
  }

  /**
   * Confirms and removes the selected team association.
   */
  public confirmRemoval(): void {
    if (!this.pendingRemoval) {
      return;
    }

    const teamId = this.pendingRemoval.teamId;
    this.isSaving = true;
    this.pendingTeamId = teamId;
    this.fanTeamService
      .deleteMine(teamId)
      .pipe(
        finalize(() => {
          this.isSaving = false;
          this.pendingTeamId = null;
        })
      )
      .subscribe({
        next: () => {
          this.feedbackHandlerService.success(
            FeedbackCase.NO_CONTENT,
            'Team association removed successfully.'
          );
          this.cancelRemoval();
          this.refreshMyAssociations();
        },
        error: (error: ApiError) => {
          this.feedbackHandlerService.error(
            String(error?.status ?? FeedbackCase.SERVER_ERROR),
            this.getApiMessage(error) ?? 'Could not remove the team association.'
          );
          this.cancelRemoval();
          this.refreshMyAssociations();
        },
      });
  }

  /**
   * Returns the display name for a team association.
   *
   * @param association - Fan-team association to display.
   * @returns Team name or a fallback label.
   */
  public getAssociationTeamName(association: FanTeam): string {
    return (
      association.team?.name ??
      this.teams.find((team) => team.teamId === association.teamId)?.name ??
      `Team #${association.teamId}`
    );
  }

  /**
   * Reloads the authenticated fan's team associations.
   */
  public refreshMyAssociations(): void {
    if (this.isFanMissing || !this.fanProfile) {
      return;
    }
    this.isLoading = true;
    this.fanTeamService
      .findMyTeams()
      .pipe(finalize(() => (this.isLoading = false)))
      .subscribe({
        next: (associations) => {
          this.myAssociations = associations;
          this.syncSelection();
        },
        error: (error: ApiError) => {
          this.feedbackHandlerService.error(
            String(error?.status ?? FeedbackCase.SERVER_ERROR),
            this.getApiMessage(error) ?? 'Could not refresh your team associations.'
          );
        },
      });
  }

  private getAssociatedTeamIds(): Set<number> {
    return new Set(this.myAssociations.map((association) => association.teamId));
  }

  private syncSelection(): void {
    const associatedIds = this.getAssociatedTeamIds();
    this.selectedTeamIds = new Set(
      Array.from(this.selectedTeamIds).filter((id) => !associatedIds.has(id))
    );
  }

  private handleAssociationError(error: ApiError): void {
    const status = String(error?.status ?? FeedbackCase.SERVER_ERROR);
    const message = this.getApiMessage(error);
    if (error?.status === 409) {
      this.feedbackHandlerService.warning(
        FeedbackCase.CONFLICT,
        message ?? 'One or more selected teams are already associated.'
      );
      return;
    }
    if (error?.status === 400) {
      this.feedbackHandlerService.error(
        FeedbackCase.BAD_REQUEST,
        message ?? 'The fan must be active to associate with a team.'
      );
      return;
    }
    if (error?.status === 404) {
      this.feedbackHandlerService.error(
        FeedbackCase.NOT_FOUND,
        message ?? 'The fan profile or selected team was not found.'
      );
      return;
    }
    this.feedbackHandlerService.error(status, message ?? 'Could not associate the selected teams.');
  }

  private getApiMessage(error: ApiError): string | null {
    const message = error?.error?.message;
    return Array.isArray(message) ? message.join(' ') : message ?? null;
  }
}
