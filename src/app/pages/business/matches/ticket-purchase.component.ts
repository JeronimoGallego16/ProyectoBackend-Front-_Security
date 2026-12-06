import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize, Subscription } from 'rxjs';
import { Match } from 'src/app/models/business/match.model';
import { environment } from 'src/environment/environment';

interface Locality {
  localityId: number;
  name: string;
  status: string;
  ticketPrice: string | null;
}

interface Purchase {
  reference: string;
  status: string;
  totalAmount: string;
  currency: string;
  expiresAt: string;
  tickets?: Array<{ code: string }>;
  paymentAttempts?: Array<{ status: string; providerResponseCode: number | null }>;
}

interface Checkout {
  setHooks(hooks: { onResponse: () => void; onClosed: () => void; onErrors: () => void }): void;
  open(): void;
}

interface EpaycoWindow extends Window {
  ePayco?: { checkout: { configure(options: { sessionId: string; type: 'onpage'; test: true }): Checkout } };
}

@Component({
  selector: 'app-ticket-purchase',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ticket-purchase.component.html',
})
export class TicketPurchaseComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) match!: Match;
  @Output() closed = new EventEmitter<void>();
  localities: Locality[] = [];
  localityId: number | null = null;
  quantity = 1;
  purchase: Purchase | null = null;
  reference = '';
  busy = false;
  error = '';
  private readonly base = `${environment.bussinesApiUrl}/api`;
  private subscriptions = new Subscription();
  private destroyed = false;

  constructor(private readonly http: HttpClient) {}

  ngOnChanges(): void {
    this.subscriptions.unsubscribe();
    this.subscriptions = new Subscription();
    this.localities = [];
    this.localityId = null;
    this.purchase = null;
    this.error = '';
    this.busy = false;
    this.reference = sessionStorage.getItem(this.storageKey()) ?? '';
    if (this.reference) this.refresh();
    if (this.match.scenarioId == null) return;
    this.subscriptions.add(this.http.get<Locality[]>(`${this.base}/localities/scenario/${this.match.scenarioId}`)
      .subscribe({
        next: (localities) => this.localities = localities.filter(
          (locality) => locality.status === 'ACTIVE' && locality.ticketPrice !== null && Number(locality.ticketPrice) > 0
        ),
        error: (error: unknown) => this.showError(error, 'No se pudieron cargar las localidades.'),
      }));
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.subscriptions.unsubscribe();
  }

  reserve(): void {
    if (this.busy || this.reference || this.localityId === null ||
        !Number.isInteger(this.quantity) || this.quantity < 1 || this.quantity > 3) {
      this.error = 'Selecciona una localidad y entre una y tres entradas.';
      return;
    }
    this.busy = true;
    this.error = '';
    this.subscriptions.add(this.http.post<Purchase>(`${this.base}/purchases/reservations`, {
      matchId: this.match.matchId, localityId: this.localityId, quantity: this.quantity,
    }).pipe(finalize(() => this.busy = false)).subscribe({
      next: (purchase) => {
        this.purchase = purchase;
        this.reference = purchase.reference;
        sessionStorage.setItem(this.storageKey(), purchase.reference);
      },
      error: (error: unknown) => this.showError(error, 'No se pudo crear la reserva.'),
    }));
  }

  refresh(): void {
    if (!this.reference || this.busy) return;
    this.busy = true;
    this.error = '';
    this.subscriptions.add(this.http.get<Purchase>(`${this.base}/purchases/${encodeURIComponent(this.reference)}`)
      .pipe(finalize(() => this.busy = false)).subscribe({
        next: (purchase) => this.purchase = purchase,
        error: (error: unknown) => this.showError(error, 'No se pudo consultar la compra.'),
      }));
  }

  pay(): void {
    if (!this.purchase || this.busy || !this.canPay()) return;
    this.busy = true;
    this.error = '';
    const reference = this.purchase.reference;
    this.subscriptions.add(this.http.post<{ sessionId: string; test: true }>(
      `${this.base}/purchases/${encodeURIComponent(reference)}/checkout`, {},
    ).subscribe({
      next: async ({ sessionId }) => {
        try {
          const epayco = await this.loadCheckout();
          if (this.destroyed || this.reference !== reference) return;
          const checkout = epayco.checkout.configure({ sessionId, type: 'onpage', test: true });
          checkout.setHooks({
            onResponse: () => this.refresh(),
            onClosed: () => this.refresh(),
            onErrors: () => { this.error = 'El checkout reportó un error. Consulta el estado de la compra.'; },
          });
          this.busy = false;
          checkout.open();
        } catch {
          if (!this.destroyed && this.reference === reference) {
            this.busy = false;
            this.error = 'No se pudo cargar el checkout de ePayco. Conserva la referencia y vuelve a intentar.';
          }
        }
      },
      error: (error: unknown) => {
        this.busy = false;
        this.showError(error, 'No se pudo iniciar el checkout.');
      },
    }));
  }

  canPay(): boolean {
    return this.purchase?.status === 'PENDING_PAYMENT' &&
      new Date(this.purchase.expiresAt).getTime() > Date.now() &&
      !this.purchase.paymentAttempts?.some((attempt) =>
        attempt.status === 'OBSERVED' && [3, 7, 8].includes(attempt.providerResponseCode ?? -1));
  }

  forget(): void {
    sessionStorage.removeItem(this.storageKey());
    this.reference = '';
    this.purchase = null;
    this.error = '';
  }

  private storageKey(): string {
    return `ticket-purchase:${this.match.matchId}`;
  }

  private showError(error: unknown, fallback: string): void {
    const message = error instanceof HttpErrorResponse ? error.error?.message : undefined;
    this.error = typeof message === 'string' ? message : fallback;
  }

  private loadCheckout(): Promise<NonNullable<EpaycoWindow['ePayco']>> {
    const target = window as EpaycoWindow;
    if (target.ePayco) return Promise.resolve(target.ePayco);
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.epayco.co/checkout-v2.js';
      const timeout = window.setTimeout(() => {
        script.remove();
        reject(new Error('Checkout script timeout'));
      }, 15000);
      script.onload = () => {
        window.clearTimeout(timeout);
        if (target.ePayco) resolve(target.ePayco);
        else reject(new Error('Checkout script unavailable'));
      };
      script.onerror = () => {
        window.clearTimeout(timeout);
        script.remove();
        reject(new Error('Checkout script failed'));
      };
      document.head.appendChild(script);
    });
  }
}
