import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, NgZone, OnChanges, OnDestroy, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize, Subscription } from 'rxjs';
import { Match } from 'src/app/models/business/match.model';
import { MaterialModule } from 'src/app/material.module';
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
  imports: [CommonModule, FormsModule, MaterialModule],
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
  private popup: Window | null = null;
  private popupMonitor?: number;
  private preparingPopup = false;

  constructor(private readonly http: HttpClient, private readonly zone: NgZone) {}

  ngOnChanges(): void {
    if (this.preparingPopup && this.popup && !this.popup.closed) this.popup.close();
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
    if (this.preparingPopup && this.popup && !this.popup.closed) this.popup.close();
    this.subscriptions.unsubscribe();
    if (this.popupMonitor !== undefined) window.clearInterval(this.popupMonitor);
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
    if (this.popup && !this.popup.closed) {
      this.error = 'Ya hay un checkout abierto. Consulta su estado antes de intentar nuevamente.';
      return;
    }
    const popup = window.open('', '_blank', 'popup,width=850,height=760');
    if (!popup) {
      this.error = 'El navegador bloqueó la ventana de pago. Permite ventanas emergentes y vuelve a intentar.';
      return;
    }
    popup.opener = null;
    popup.document.title = 'Checkout de ePayco';
    popup.document.body.textContent = 'Preparando el checkout de ePayco...';
    this.popup = popup;
    this.preparingPopup = true;
    this.busy = true;
    this.error = '';
    const reference = this.purchase.reference;
    this.subscriptions.add(this.http.post<{ sessionId: string; test: true }>(
      `${this.base}/purchases/${encodeURIComponent(reference)}/checkout`, {},
    ).subscribe({
      next: async ({ sessionId }) => {
        try {
          const epayco = await this.loadCheckout(popup);
          if (this.destroyed || this.reference !== reference || popup.closed) {
            if (!popup.closed) popup.close();
            this.popup = null;
            this.preparingPopup = false;
            if (!this.destroyed && this.reference === reference) {
              this.busy = false;
              this.error = 'La ventana de pago se cerró antes de abrir el checkout.';
            }
            return;
          }
          const checkout = epayco.checkout.configure({ sessionId, type: 'onpage', test: true });
          checkout.setHooks({
            onResponse: () => this.zone.run(() => {
              if (!this.destroyed && this.reference === reference) this.refresh();
            }),
            onClosed: () => this.zone.run(() => {
              if (!popup.closed) popup.close();
              this.finishPopup(popup, reference);
            }),
            onErrors: () => this.zone.run(() => {
              if (!this.destroyed && this.reference === reference) {
                this.error = 'El checkout reportó un error. Consulta el estado de la compra.';
              }
            }),
          });
          this.busy = false;
          this.preparingPopup = false;
          checkout.open();
          if (this.popup === popup) {
            this.popupMonitor = window.setInterval(() => {
              if (!popup.closed) return;
              this.finishPopup(popup, reference);
            }, 1000);
          }
        } catch {
          if (!this.destroyed && this.reference === reference) {
            this.busy = false;
            this.error = 'No se pudo cargar el checkout de ePayco. Conserva la referencia y vuelve a intentar.';
          }
          if (!popup.closed) popup.close();
          this.popup = null;
          this.preparingPopup = false;
        }
      },
      error: (error: unknown) => {
        this.busy = false;
        if (!popup.closed) popup.close();
        this.popup = null;
        this.preparingPopup = false;
        this.showError(error, 'No se pudo iniciar el checkout.');
      },
    }));
  }

  private finishPopup(popup: Window, reference: string): void {
    if (this.popup !== popup) return;
    if (this.popupMonitor !== undefined) window.clearInterval(this.popupMonitor);
    this.popupMonitor = undefined;
    this.popup = null;
    if (!this.destroyed && this.reference === reference) this.refresh();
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

  private loadCheckout(popup: Window): Promise<NonNullable<EpaycoWindow['ePayco']>> {
    const target = popup as EpaycoWindow;
    if (target.ePayco) return Promise.resolve(target.ePayco);
    return new Promise((resolve, reject) => {
      const script = popup.document.createElement('script');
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
      popup.document.head.appendChild(script);
    });
  }
}
