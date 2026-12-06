import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize, Subscription } from 'rxjs';
import { Match } from 'src/app/models/business/match.model';
import { MatchService } from 'src/app/services/business/match.service';
import { environment } from 'src/environment/environment';

interface Scenario {
  scenarioId: number;
  name: string;
  city: string;
  status: string;
}

interface Locality {
  localityId: number;
  name: string;
  type: string;
  capacity: number;
  ticketPrice: string | null;
  status: 'ACTIVE' | 'INACTIVE';
}

@Component({
  selector: 'app-match-ticket-setup',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './match-ticket-setup.component.html',
})
export class MatchTicketSetupComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) match!: Match;
  @Output() closed = new EventEmitter<void>();
  @Output() scenarioAssigned = new EventEmitter<number>();

  scenarios: Scenario[] = [];
  selectedScenarioId: number | null = null;
  localities: Locality[] = [];
  scenarioName = '';
  address = '';
  city = '';
  localityName = '';
  localityType = 'GENERAL';
  capacity: number | null = null;
  price = '';
  busy = false;
  loadingLocalities = false;
  localitiesError = false;
  error = '';
  message = '';
  readonly types = ['GENERAL', 'NORTH', 'SOUTH', 'EAST', 'WEST', 'VIP', 'TRIBUNE'];
  private readonly base = `${environment.bussinesApiUrl}/api`;
  private subscriptions = new Subscription();
  private localityRequest?: Subscription;

  constructor(private readonly http: HttpClient, private readonly matches: MatchService) {}

  ngOnChanges(): void {
    this.subscriptions.unsubscribe();
    this.subscriptions = new Subscription();
    this.localityRequest?.unsubscribe();
    this.selectedScenarioId = this.match.scenarioId ?? null;
    this.scenarios = [];
    this.localities = [];
    this.scenarioName = this.address = this.city = '';
    this.localityName = this.price = '';
    this.localityType = 'GENERAL';
    this.capacity = null;
    this.error = '';
    this.message = '';
    this.busy = false;
    this.subscriptions.add(this.http.get<Scenario[]>(`${this.base}/scenarios`).subscribe({
      next: (scenarios) => this.scenarios = scenarios,
      error: (error: unknown) => this.showError(error, 'No se pudieron cargar los escenarios.'),
    }));
    this.loadLocalities();
  }

  ngOnDestroy(): void {
    this.localityRequest?.unsubscribe();
    this.subscriptions.unsubscribe();
  }

  loadLocalities(): void {
    this.localityRequest?.unsubscribe();
    this.localities = [];
    this.loadingLocalities = false;
    this.localitiesError = false;
    if (this.selectedScenarioId === null) return;
    this.loadingLocalities = true;
    this.localityRequest = this.http.get<Locality[]>(
      `${this.base}/localities/scenario/${this.selectedScenarioId}`,
    ).pipe(finalize(() => this.loadingLocalities = false)).subscribe({
      next: (localities) => this.localities = localities,
      error: (error: unknown) => {
        this.localitiesError = true;
        this.showError(error, 'No se pudieron cargar las localidades.');
      },
    });
  }

  createScenario(): void {
    if (this.busy) return;
    if (!this.scenarioName.trim() || !this.address.trim() || !this.city.trim()) {
      this.error = 'Escribe nombre, dirección y ciudad del escenario.';
      return;
    }
    this.busy = true;
    this.error = '';
    this.message = '';
    this.subscriptions.add(this.http.post<Scenario>(`${this.base}/scenarios`, {
      name: this.scenarioName.trim(), address: this.address.trim(), city: this.city.trim(),
    }).pipe(finalize(() => this.busy = false)).subscribe({
      next: (scenario) => {
        this.scenarios = [...this.scenarios, scenario];
        this.selectedScenarioId = scenario.scenarioId;
        this.scenarioName = this.address = this.city = '';
        this.loadLocalities();
        this.message = 'Escenario creado. Asígnalo al partido para habilitar la compra.';
      },
      error: (error: unknown) => this.showError(error, 'No se pudo crear el escenario.'),
    }));
  }

  assignScenario(): void {
    if (this.busy || this.selectedScenarioId === null) return;
    const scenarioId = this.selectedScenarioId;
    this.busy = true;
    this.error = '';
    this.message = '';
    this.subscriptions.add(this.matches.update(this.match.matchId, { scenarioId })
      .pipe(finalize(() => this.busy = false)).subscribe({
        next: (match) => {
          if (match.scenarioId !== scenarioId) {
            this.error = 'El servidor no confirmó el escenario asignado.';
            return;
          }
          this.scenarioAssigned.emit(scenarioId);
          this.message = 'Escenario asignado al partido.';
        },
        error: (error: unknown) => this.showError(error, 'No se pudo asignar el escenario.'),
      }));
  }

  createLocality(): void {
    if (this.busy || this.loadingLocalities || this.selectedScenarioId === null) return;
    if (!this.localityName.trim() || !Number.isSafeInteger(this.capacity) || (this.capacity ?? 0) < 1 ||
        !this.validPrice(this.price)) {
      this.error = 'Indica nombre, capacidad entera positiva y precio positivo (máximo dos decimales).';
      return;
    }
    this.busy = true;
    this.error = '';
    this.message = '';
    this.subscriptions.add(this.http.post<Locality>(`${this.base}/localities`, {
      scenarioId: this.selectedScenarioId, name: this.localityName.trim(), type: this.localityType,
      capacity: this.capacity, ticketPrice: this.price.trim(), status: 'ACTIVE',
    }).pipe(finalize(() => this.busy = false)).subscribe({
      next: (locality) => {
        this.localities = [...this.localities, locality];
        this.localityName = '';
        this.capacity = null;
        this.price = '';
        this.message = 'Localidad creada.';
      },
      error: (error: unknown) => this.showError(error, 'No se pudo crear la localidad.'),
    }));
  }

  updateLocality(locality: Locality): void {
    if (this.busy) return;
    if (!this.validPrice(locality.ticketPrice ?? '')) {
      this.error = 'Indica un precio positivo con máximo dos decimales.';
      return;
    }
    this.busy = true;
    this.error = '';
    this.message = '';
    this.subscriptions.add(this.http.patch<Locality>(`${this.base}/localities/${locality.localityId}`, {
      ticketPrice: locality.ticketPrice!.trim(), status: locality.status,
    }).pipe(finalize(() => this.busy = false)).subscribe({
      next: (updated) => {
        this.localities = this.localities.map((item) => item.localityId === updated.localityId ? updated : item);
        this.message = 'Localidad actualizada.';
      },
      error: (error: unknown) => this.showError(error, 'No se pudo actualizar la localidad.'),
    }));
  }

  private validPrice(value: string): boolean {
    return /^(?=.*[1-9])(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(value.trim());
  }

  private showError(error: unknown, fallback: string): void {
    const message = error instanceof HttpErrorResponse ? error.error?.message : undefined;
    this.error = typeof message === 'string' ? message : fallback;
  }
}
