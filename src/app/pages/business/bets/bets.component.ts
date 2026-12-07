import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { finalize, forkJoin } from 'rxjs';
import { ConfirmDialogComponent } from 'src/app/components/confirm-dialog/confirm-dialog.component';
import {
  DynamicFormComponent,
  FormFieldConfig,
} from 'src/app/components/dynamic-form/dynamic-form.component';
import {
  DataTableComponent,
  TableAction,
  TableColumn,
} from 'src/app/components/table-list/table-list.component';
import { MaterialModule } from 'src/app/material.module';
import { Bet, BetSelection, BetStatus } from 'src/app/models/business/bet.model';
import { FanPaymentMethod } from 'src/app/models/business/fan-payment-method.model';
import { Match } from 'src/app/models/business/match.model';
import { CreateBetDTO } from 'src/app/models/dtos/business/create-bet.dto';
import { FeedbackCase } from 'src/app/models/feedback-case';
import { BetService } from 'src/app/services/business/bet.service';
import { FanPaymentMethodService } from 'src/app/services/business/fan-payment-method.service';
import { MatchService } from 'src/app/services/business/match.service';
import { FeedbackHandlerService } from 'src/app/services/feedback-handler.service';

interface ApiError {
  status?: number;
  error?: { message?: string | string[] };
}

/**
 * Presentation page that allows fans to place bets and review their history.
 */
@Component({
  selector: 'app-bets',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MaterialModule,
    DataTableComponent,
    DynamicFormComponent,
    ConfirmDialogComponent,
  ],
  templateUrl: './bets.component.html',
  styleUrls: ['./bets.component.scss'],
})
export class BetsComponent implements OnInit {
  public readonly hideDefaultTableActions = (_row: object): boolean => false;

  /** Columns displayed for available matches. */
  public readonly matchColumns: TableColumn[] = [
    { field: 'matchId', header: 'ID' },
    { field: 'roundName', header: 'Round' },
    { field: 'homeTeamId', header: 'Home team' },
    { field: 'awayTeamId', header: 'Away team' },
    { field: 'duration', header: 'Duration' },
    { field: 'state', header: 'State' },
  ];

  /** Actions available for available matches. */
  public readonly matchActions: TableAction[] = [
    { label: 'Place bet', icon: 'payments', color: 'primary' },
  ];

  /** Columns displayed for the authenticated fan bet history. */
  public readonly betColumns: TableColumn[] = [
    { field: 'betId', header: 'ID' },
    { field: 'matchId', header: 'Match' },
    { field: 'selection', header: 'Selection' },
    { field: 'stake', header: 'Stake' },
    { field: 'odds', header: 'Odds' },
    { field: 'status', header: 'Status' },
    { field: 'payoutAmount', header: 'Payout' },
    { field: 'placedAt', header: 'Placed at' },
    { field: 'settledAt', header: 'Settled at' },
  ];

  /** Actions available for bet history rows. */
  public readonly betActions: TableAction[] = [
    {
      label: 'Cancel bet',
      icon: 'cancel',
      color: 'warn',
      visible: (row: Bet): boolean => row.status === 'PENDING',
    },
  ];

  /** Available status filters for the bet history table. */
  public readonly statusFilters: Array<'ALL' | BetStatus> = [
    'ALL',
    'PENDING',
    'WON',
    'LOST',
    'VOIDED',
    'CANCELLED',
  ];

  public availableMatches: Match[] = [];
  public myBets: Bet[] = [];
  public filteredBets: Bet[] = [];
  public activePaymentMethods: FanPaymentMethod[] = [];
  public betForm: FormGroup;
  public betFields: FormFieldConfig[] = [];
  public selectedMatch: Match | null = null;
  public pendingCancelBet: Bet | null = null;
  public selectedStatusFilter: 'ALL' | BetStatus = 'ALL';
  public showBetForm = false;
  public confirmCancelOpen = false;
  public isLoading = false;
  public isSubmitting = false;
  public isCancelling = false;
  public pageLoadError: string | null = null;
  public formError: string | null = null;

  /**
   * Creates the bets page and its reactive form.
   *
   * @param formBuilder - Angular service used to build the form.
   * @param matchService - Service providing match data access.
   * @param betService - Service providing bet data access.
   * @param fanPaymentMethodService - Service providing fan payment method data access.
   * @param feedbackHandlerService - Service used to publish toast feedback.
   */
  constructor(
    private readonly formBuilder: FormBuilder,
    private readonly matchService: MatchService,
    private readonly betService: BetService,
    private readonly fanPaymentMethodService: FanPaymentMethodService,
    private readonly feedbackHandlerService: FeedbackHandlerService
  ) {
    this.betForm = this.formBuilder.group({
      selection: ['', [Validators.required]],
      stake: [
        '',
        [
          Validators.required,
          Validators.pattern(/^(0*[1-9]\d*(\.\d{1,2})?|0+\.(0[1-9]|[1-9]\d?))$/),
        ],
      ],
      fanPaymentMethodId: ['', [Validators.required]],
    });
  }

  /**
   * Loads available matches, payment methods, and bet history.
   */
  public ngOnInit(): void {
    this.loadPageData();
  }

  /**
   * Loads all data required by the bets page.
   */
  public loadPageData(): void {
    this.isLoading = true;
    this.pageLoadError = null;
    forkJoin({
      matches: this.matchService.findAll(),
      paymentMethods: this.fanPaymentMethodService.findMine(),
      bets: this.betService.findMine(),
    })
      .pipe(finalize(() => (this.isLoading = false)))
      .subscribe({
        next: ({ matches, paymentMethods, bets }) => {
          this.availableMatches = matches.filter(
            (match) =>
              match.state === 'PROGRAMMED' &&
              match.homeTeamId !== null &&
              match.awayTeamId !== null
          );
          this.activePaymentMethods = paymentMethods.filter(
            (method) => method.status === 'ACTIVE'
          );
          this.myBets = bets;
          this.applyBetFilter();
          this.buildBetFields();
        },
        error: (error: ApiError) => {
          this.pageLoadError =
            this.getApiMessage(error) ?? 'Could not load betting data.';
          this.feedbackHandlerService.error(
            String(error.status ?? FeedbackCase.SERVER_ERROR),
            this.pageLoadError
          );
        },
      });
  }

  /**
   * Opens the bet form for the selected match.
   *
   * @param match - Match selected for betting.
   */
  public onPlaceBet(match: Match): void {
    if (this.activePaymentMethods.length === 0) {
      this.feedbackHandlerService.warning(
        FeedbackCase.BAD_REQUEST,
        'You do not have active payment methods. Please request or manage one through Postman.'
      );
      return;
    }

    this.selectedMatch = match;
    this.formError = null;
    this.betForm.reset({
      selection: '',
      stake: '',
      fanPaymentMethodId: '',
    });
    this.showBetForm = true;
  }

  /**
   * Handles custom actions emitted by the match table.
   *
   * @param event - Action event emitted by the table.
   */
  public onMatchAction(event: { action: string; row: Match }): void {
    if (event.action === 'Place bet') {
      this.onPlaceBet(event.row);
    }
  }

  /**
   * Handles custom actions emitted by the bets table.
   *
   * @param event - Action event emitted by the table.
   */
  public onBetAction(event: { action: string; row: Bet }): void {
    if (event.action === 'Cancel bet') {
      this.requestCancelBet(event.row);
    }
  }

  /**
   * Opens the cancellation confirmation dialog for a bet.
   *
   * @param bet - Bet selected for cancellation.
   */
  public requestCancelBet(bet: Bet): void {
    if (bet.status !== 'PENDING') {
      this.feedbackHandlerService.warning(
        FeedbackCase.CONFLICT,
        'Only pending bets can be cancelled.'
      );
      return;
    }
    this.pendingCancelBet = bet;
    this.confirmCancelOpen = true;
  }

  /**
   * Confirms the cancellation of the selected bet.
   */
  public onConfirmCancel(): void {
    if (!this.pendingCancelBet) {
      return;
    }

    this.isCancelling = true;
    this.betService
      .cancel(this.pendingCancelBet.betId, {})
      .pipe(finalize(() => (this.isCancelling = false)))
      .subscribe({
        next: () => {
          this.feedbackHandlerService.success(
            FeedbackCase.OK,
            'Bet cancelled successfully.'
          );
          this.closeCancelDialog();
          this.refreshMyBets();
        },
        error: (error: ApiError) => {
          this.feedbackHandlerService.error(
            String(error.status ?? FeedbackCase.SERVER_ERROR),
            this.getApiMessage(error) ?? this.getCancelErrorMessage(error.status)
          );
          this.closeCancelDialog();
        },
      });
  }

  /**
   * Closes the cancellation dialog without changes.
   */
  public onCancelDialogClose(): void {
    this.closeCancelDialog();
  }

  /**
   * Applies the selected status filter to the bet history.
   *
   * @param value - Selected status filter.
   */
  public onStatusFilterChange(value: string): void {
    this.selectedStatusFilter = value as 'ALL' | BetStatus;
    this.applyBetFilter();
  }

  /**
   * Submits the bet creation form.
   */
  public onSubmitBet(): void {
    this.formError = null;
    if (!this.selectedMatch) {
      this.formError = 'Select a match before placing a bet.';
      return;
    }
    if (this.betForm.invalid) {
      this.betForm.markAllAsTouched();
      this.formError = 'Complete all required fields with valid values.';
      return;
    }
    if (this.activePaymentMethods.length === 0) {
      this.formError =
        'You do not have active payment methods. Please request or manage one through Postman.';
      return;
    }

    const formValue = this.betForm.getRawValue() as {
      selection: BetSelection;
      stake: string;
      fanPaymentMethodId: number | string;
    };
    const payload: CreateBetDTO = {
      matchId: this.selectedMatch.matchId,
      fanPaymentMethodId: Number(formValue.fanPaymentMethodId),
      selection: formValue.selection,
      stake: Number(formValue.stake),
    };

    this.isSubmitting = true;
    this.betService
      .create(payload)
      .pipe(finalize(() => (this.isSubmitting = false)))
      .subscribe({
        next: (bet) => {
          this.feedbackHandlerService.success(
            FeedbackCase.CREATED,
            `Bet created successfully. Odds: ${bet.odds}. Status: ${bet.status}.`
          );
          this.cancelBetForm();
          this.refreshMyBets();
        },
        error: (error: ApiError) => {
          const message = this.getCreateErrorMessage(error);
          this.formError = message;
          this.feedbackHandlerService.error(
            String(error.status ?? FeedbackCase.SERVER_ERROR),
            message
          );
        },
      });
  }

  /**
   * Closes the bet creation form and resets its state.
   */
  public cancelBetForm(): void {
    this.showBetForm = false;
    this.selectedMatch = null;
    this.formError = null;
    this.betForm.reset({
      selection: '',
      stake: '',
      fanPaymentMethodId: '',
    });
  }

  /**
   * Returns a display label for the currently selected match.
   *
   * @returns Selected match label.
   */
  public get selectedMatchLabel(): string {
    if (!this.selectedMatch) {
      return '';
    }
    return `Match #${this.selectedMatch.matchId} - Home ${this.selectedMatch.homeTeamId ?? 'TBD'} vs Away ${this.selectedMatch.awayTeamId ?? 'TBD'}`;
  }

  /**
   * Indicates whether the page has active payment methods available.
   *
   * @returns True when at least one active payment method exists.
   */
  public get hasActivePaymentMethods(): boolean {
    return this.activePaymentMethods.length > 0;
  }

  private refreshMyBets(): void {
    this.betService.findMine().subscribe({
      next: (bets) => {
        this.myBets = bets;
        this.applyBetFilter();
      },
      error: (error: ApiError) =>
        this.feedbackHandlerService.error(
          String(error.status ?? FeedbackCase.SERVER_ERROR),
          this.getApiMessage(error) ?? 'Could not refresh your bets.'
        ),
    });
  }

  private applyBetFilter(): void {
    this.filteredBets =
      this.selectedStatusFilter === 'ALL'
        ? this.myBets
        : this.myBets.filter((bet) => bet.status === this.selectedStatusFilter);
  }

  private buildBetFields(): void {
    this.betFields = [
      {
        name: 'selection',
        label: 'Selection',
        type: 'select',
        options: [
          { value: 'HOME', label: 'HOME' },
          { value: 'DRAW', label: 'DRAW' },
          { value: 'AWAY', label: 'AWAY' },
        ],
        hint: 'Select the expected match outcome.',
      },
      {
        name: 'stake',
        label: 'Stake',
        type: 'text',
        placeholder: '100.00',
        hint: 'Amount greater than 0 with up to 2 decimals.',
      },
      {
        name: 'fanPaymentMethodId',
        label: 'Payment method',
        type: 'select',
        options: this.activePaymentMethods.map((method) => ({
          value: method.fanPaymentMethodId,
          label: `${method.alias} (${method.maskedReference ?? 'No reference'})`,
        })),
        hint: 'Only active payment methods are available.',
      },
    ];
  }

  private closeCancelDialog(): void {
    this.confirmCancelOpen = false;
    this.pendingCancelBet = null;
  }

  private getApiMessage(error: ApiError): string | null {
    const message = error.error?.message;
    return Array.isArray(message) ? message.join(' ') : message ?? null;
  }

  private getCreateErrorMessage(error: ApiError): string {
    const message = this.getApiMessage(error);
    if (message) {
      return message;
    }
    if (error.status === 409) {
      return 'You already have an active bet for this match.';
    }
    if (error.status === 400) {
      return 'The bet could not be created. Verify the selected match, payment method, and stake.';
    }
    if (error.status === 404) {
      return 'The selected match or payment method was not found.';
    }
    if (error.status === 401 || error.status === 403) {
      return 'You are not authorized to create bets.';
    }
    if (error.status === 503) {
      return 'The betting service is temporarily unavailable. Please try again.';
    }
    return 'Could not create the bet. Please try again.';
  }

  private getCancelErrorMessage(status?: number): string {
    if (status === 409) {
      return 'This bet can no longer be cancelled.';
    }
    if (status === 404) {
      return 'The selected bet was not found.';
    }
    if (status === 401 || status === 403) {
      return 'You are not authorized to cancel this bet.';
    }
    return 'Could not cancel the bet. Please try again.';
  }
}
