import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, OnDestroy, OnInit, Output } from '@angular/core';
import { finalize, Subscription } from 'rxjs';
import { MaterialModule } from 'src/app/material.module';
import { environment } from 'src/environment/environment';

interface PurchaseHistoryItem {
  reference: string;
  matchId: number;
  locality: { localityId: number; name: string };
  quantity: number;
  totalAmount: string;
  currency: string;
  status: string;
  paymentAttempts: Array<{ status: string; providerResponseCode: number | null }>;
  tickets: Array<{ code: string }>;
}

@Component({
  selector: 'app-purchase-history',
  standalone: true,
  imports: [CommonModule, MaterialModule],
  template: `
    <mat-card class="mb-6" aria-label="Mis compras">
      <mat-card-header>
        <mat-card-title>Mis compras</mat-card-title>
        <button mat-icon-button type="button" (click)="closed.emit()" aria-label="Cerrar compras">
          <mat-icon>close</mat-icon>
        </button>
      </mat-card-header>
      <mat-card-content>
        @if (loading) { <p role="status">Cargando compras...</p> }
        @if (error) { <p class="text-red-700" role="alert">{{ error }}</p> }
        @if (!loading && !error && purchases.length === 0) { <p>Aún no tienes compras registradas.</p> }
        @for (purchase of purchases; track purchase.reference) {
          <mat-card class="my-4">
            <mat-card-content>
              <p><strong>Partido #{{ purchase.matchId }}</strong> · {{ purchase.locality.name }}</p>
              <p>Referencia: {{ purchase.reference }}</p>
              <p>Cantidad: {{ purchase.quantity }} · Total: {{ purchase.totalAmount }} {{ purchase.currency }}</p>
              <p>Compra: {{ purchase.status }}</p>
              @if (purchase.paymentAttempts.length === 0) { <p>Pago: sin confirmación registrada</p> }
              @for (attempt of purchase.paymentAttempts; track $index) {
                <p>Pago: {{ attempt.status }} (código ePayco: {{ attempt.providerResponseCode }})</p>
              }
              @if (purchase.status === 'REVIEW_REQUIRED') { <p>Esta compra requiere revisión.</p> }
              @for (ticket of purchase.tickets; track ticket.code) { <p>Entrada: {{ ticket.code }}</p> }
            </mat-card-content>
          </mat-card>
        }
        <button mat-stroked-button type="button" (click)="load()" [disabled]="loading">
          <mat-icon>refresh</mat-icon> Actualizar compras
        </button>
      </mat-card-content>
    </mat-card>
  `,
})
export class PurchaseHistoryComponent implements OnInit, OnDestroy {
  @Output() closed = new EventEmitter<void>();
  purchases: PurchaseHistoryItem[] = [];
  loading = false;
  error = '';
  private request?: Subscription;

  constructor(private readonly http: HttpClient) {}

  ngOnInit(): void { this.load(); }

  load(): void {
    if (this.loading) return;
    this.loading = true;
    this.error = '';
    this.request = this.http.get<PurchaseHistoryItem[]>(`${environment.bussinesApiUrl}/api/purchases`)
      .pipe(finalize(() => this.loading = false)).subscribe({
        next: (purchases) => this.purchases = purchases,
        error: (error: unknown) => {
          const message = error instanceof HttpErrorResponse ? error.error?.message : undefined;
          this.error = typeof message === 'string' ? message : 'No se pudieron cargar tus compras.';
        },
      });
  }

  ngOnDestroy(): void { this.request?.unsubscribe(); }
}