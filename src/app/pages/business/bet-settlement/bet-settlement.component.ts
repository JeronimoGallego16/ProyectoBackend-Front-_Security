import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { finalize } from 'rxjs';
import { ConfirmDialogComponent } from 'src/app/components/confirm-dialog/confirm-dialog.component';
import {
  DataTableComponent,
  TableColumn,
} from 'src/app/components/table-list/table-list.component';
import { MaterialModule } from 'src/app/material.module';
import { Bet } from 'src/app/models/business/bet.model';
import { Match } from 'src/app/models/business/match.model';
import { SettleMatchBetsResponse } from 'src/app/models/business/settle-match-bets-response.model';
import { FeedbackCase } from 'src/app/models/feedback-case';
import { BetService } from 'src/app/services/business/bet.service';
import { MatchService } from 'src/app/services/business/match.service';
import { FeedbackHandlerService } from 'src/app/services/feedback-handler.service';

interface ApiError {
  status?: number;
  error?: { message?: string | string[] };
}

/**
 * Presentation page that allows administrators to settle match bets.
 */
@Component({
  selector: 'app-bet-settlement',
  standalone: true,
  imports: [
    CommonModule,
    MaterialModule,
    DataTableComponent,
    ConfirmDialogComponent,
  ],
  templateUrl: './bet-settlement.component.html',
  styleUrls: ['./bet-settlement.component.scss'],
})
export class BetSettlementComponent implements OnInit {
  /** Columns displayed for selectable matches. */
  public readonly matchColumns: TableColumn[] = [
    { field: 'matchId', header: 'ID' },
    { field: 'state', header: 'State' },
    { field: 'homeTeamId', header: 'Home team' },
    { field: 'awayTeamId', header: 'Away team' },
    { field: 'homeScore', header: 'Home score' },
    { field: 'awayScore', header: 'Away score' },
    { field: 'resultRegistered', header: 'Result registered' },
  ];

  /** Columns displayed for bets of the selected match. */
  public readonly betColumns: TableColumn[] = [
    { field: 'betId', header: 'ID' },
    { field: 'fanId', header: 'Fan' },
    { field: 'selection', header: 'Selection' },
    { field: 'stake', header: 'Stake' },
    { field: 'odds', header: 'Odds' },
    { field: 'status', header: 'Status' },
    { field: 'payoutAmount', header: 'Payout' },
    { field: 'settledAt', header: 'Settled at' },
  ];

  public matches: Match[] = [];
  public selectedMatchBets: Bet[] = [];
  public selectedMatch: Match | null = null;
  public lastSettlement: SettleMatchBetsResponse | null = null;
  public isLoadingMatches = false;
  public isLoadingBets = false;
  public isSettling = false;
  public confirmSettleOpen = false;
  public pageLoadError: string | null = null;

  /**
   * Creates the bet settlement page.
   *
   * @param matchService - Service providing match data access.
   * @param betService - Service providing bet data access.
   * @param feedbackHandlerService - Service used to publish toast feedback.
   */
  constructor(
    private readonly matchService: MatchService,
    private readonly betService: BetService,
    private readonly feedbackHandlerService: FeedbackHandlerService
  ) {}

  /**
   * Loads matches available for settlement review.
   */
  public ngOnInit(): void {
    this.loadMatches();
  }

  /**
   * Loads and sorts matches for settlement.
   */
  public loadMatches(): void {
    this.isLoadingMatches = true;
    this.pageLoadError = null;
    this.matchService
      .findAll()
      .pipe(finalize(() => (this.isLoadingMatches = false)))
      .subscribe({
        next: (matches) => {
          this.matches = matches;
        },
        error: (error: ApiError) => {
          this.pageLoadError =
            this.getApiMessage(error) ?? 'Could not load matches for settlement.';
          this.feedbackHandlerService.error(
            String(error.status ?? FeedbackCase.SERVER_ERROR),
            this.pageLoadError
          );
        },
      });
  }

  /**
   * Handles match selection changes.
   *
   * @param value - Selected match identifier.
   */
  public onMatchChange(value: number | string): void {
    const matchId = Number(value);
    const match = this.matches.find((item) => item.matchId === matchId) ?? null;
    this.selectedMatch = match;
    this.lastSettlement = null;
    this.selectedMatchBets = [];
    if (match) {
      this.loadBetsForMatch(match.matchId);
    }
  }

  /**
   * Opens the settlement confirmation dialog.
   */
  public openSettleConfirmation(): void {
    if (!this.selectedMatch) {
      this.feedbackHandlerService.warning(
        FeedbackCase.BAD_REQUEST,
        'Select a match before settling bets.'
      );
      return;
    }
    if (!this.canSettleSelectedMatch()) {
      this.feedbackHandlerService.warning(
        FeedbackCase.CONFLICT,
        this.settlementHint
      );
      return;
    }
    this.confirmSettleOpen = true;
  }

  /**
   * Confirms and executes match settlement.
   */
  public onConfirmSettle(): void {
    if (!this.selectedMatch) {
      return;
    }

    const matchId = this.selectedMatch.matchId;
    this.isSettling = true;
    this.betService
      .settleMatch(matchId)
      .pipe(finalize(() => (this.isSettling = false)))
      .subscribe({
        next: (response) => {
          this.lastSettlement = response;
          this.selectedMatchBets = response.bets;
          this.feedbackHandlerService.success(
            FeedbackCase.OK,
            `Settlement completed. Settled: ${response.settledCount}. Voided: ${response.voidedCount}.`
          );
          this.confirmSettleOpen = false;
          this.loadBetsForMatch(matchId);
        },
        error: (error: ApiError) => {
          this.feedbackHandlerService.error(
            String(error.status ?? FeedbackCase.SERVER_ERROR),
            this.getApiMessage(error) ?? this.getSettleErrorMessage(error.status)
          );
          this.confirmSettleOpen = false;
        },
      });
  }

  /**
   * Closes the settlement confirmation dialog.
   */
  public onCancelSettle(): void {
    this.confirmSettleOpen = false;
  }

  /**
   * Indicates whether the selected match can be settled from the UI.
   *
   * @returns True when the selected match is eligible for settlement.
   */
  public canSettleSelectedMatch(): boolean {
    if (!this.selectedMatch) {
      return false;
    }
    if (this.selectedMatch.state === 'INACTIVE') {
      return true;
    }
    return (
      this.selectedMatch.state === 'FINISHED' &&
      this.selectedMatch.resultRegistered === true
    );
  }

  /**
   * Returns a hint describing the settlement availability.
   *
   * @returns Settlement availability hint.
   */
  public get settlementHint(): string {
    if (!this.selectedMatch) {
      return 'Select a match to review and settle its bets.';
    }
    if (this.canSettleSelectedMatch()) {
      return this.selectedMatch.state === 'INACTIVE'
        ? 'Inactive matches void pending bets and return the stake.'
        : 'Finished matches with a registered result settle pending bets as won or lost.';
    }
    return 'Settlement is available only for FINISHED matches with a registered result, or for INACTIVE matches.';
  }

  /**
   * Returns the selected match label for the confirmation dialog.
   *
   * @returns Selected match label.
   */
  public get selectedMatchLabel(): string {
    if (!this.selectedMatch) {
      return '';
    }
    return `Match #${this.selectedMatch.matchId} (${this.selectedMatch.state})`;
  }

  /**
   * Returns the number of pending bets in the current table.
   *
   * @returns Pending bet count.
   */
  public get pendingBetsCount(): number {
    return this.selectedMatchBets.filter((bet) => bet.status === 'PENDING').length;
  }

  private loadBetsForMatch(matchId: number): void {
    this.isLoadingBets = true;
    this.betService
      .findByMatch(matchId)
      .pipe(finalize(() => (this.isLoadingBets = false)))
      .subscribe({
        next: (bets) => {
          this.selectedMatchBets = bets;
        },
        error: (error: ApiError) => {
          this.feedbackHandlerService.error(
            String(error.status ?? FeedbackCase.SERVER_ERROR),
            this.getApiMessage(error) ?? 'Could not load bets for the selected match.'
          );
        },
      });
  }

  private getApiMessage(error: ApiError): string | null {
    const message = error.error?.message;
    return Array.isArray(message) ? message.join(' ') : message ?? null;
  }

  private getSettleErrorMessage(status?: number): string {
    if (status === 400) {
      return 'The selected match cannot be settled in its current state.';
    }
    if (status === 404) {
      return 'The selected match was not found.';
    }
    if (status === 401 || status === 403) {
      return 'You are not authorized to settle match bets.';
    }
    if (status === 503) {
      return 'The settlement service is temporarily unavailable. Please try again.';
    }
    return 'Could not settle the match bets. Please try again.';
  }
}
