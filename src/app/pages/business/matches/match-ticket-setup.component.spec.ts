import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Match } from 'src/app/models/business/match.model';
import { MatchService } from 'src/app/services/business/match.service';
import { environment } from 'src/environment/environment';
import { MatchTicketSetupComponent } from './match-ticket-setup.component';

describe('MatchTicketSetupComponent', () => {
  const base = `${environment.bussinesApiUrl}/api`;
  let component: MatchTicketSetupComponent;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    component = new MatchTicketSetupComponent(TestBed.inject(HttpClient), TestBed.inject(MatchService));
    component.match = {
      matchId: 7, scenarioId: null, duration: '90', state: 'PROGRAMMED',
      homeTeamId: 1, awayTeamId: 2, phaseId: 1, resultRegistered: false,
    } as Match;
    component.ngOnChanges();
    http.expectOne(`${base}/scenarios`).flush([]);
  });

  afterEach(() => { component.ngOnDestroy(); http.verify(); });

  it('creates a scenario, assigns it and creates an active priced locality only on request', () => {
    component.scenarioName = 'Estadio';
    component.address = 'Calle 1';
    component.city = 'Manizales';
    component.createScenario();
    const createScenario = http.expectOne(`${base}/scenarios`);
    expect(createScenario.request.body).toEqual({ name: 'Estadio', address: 'Calle 1', city: 'Manizales' });
    createScenario.flush({ scenarioId: 4, name: 'Estadio', city: 'Manizales', status: 'ACTIVE' });
    http.expectOne(`${base}/localities/scenario/4`).flush([]);
    const assigned = jasmine.createSpy('assigned');
    component.scenarioAssigned.subscribe(assigned);
    component.assignScenario();
    const assign = http.expectOne(`${base}/matches/7`);
    expect(assign.request.body).toEqual({ scenarioId: 4 });
    assign.flush({ scenarioId: 4 });
    expect(assigned).toHaveBeenCalledWith(4);
    component.localityName = 'General';
    component.capacity = 100;
    component.price = '12500.50';
    component.createLocality();
    const createLocality = http.expectOne(`${base}/localities`);
    expect(createLocality.request.body).toEqual({
      scenarioId: 4, name: 'General', type: 'GENERAL', capacity: 100,
      ticketPrice: '12500.50', status: 'ACTIVE',
    });
    createLocality.flush({ localityId: 8, name: 'General', type: 'GENERAL', capacity: 100,
      ticketPrice: '12500.50', status: 'ACTIVE' });
    expect(component.localities.length).toBe(1);
  });

  it('rejects invalid prices and reports API failures without emitting assignment', () => {
    component.selectedScenarioId = 4;
    component.localityName = 'General';
    component.capacity = 100;
    component.price = '0';
    component.createLocality();
    http.expectNone(`${base}/localities`);
    expect(component.error).toContain('precio positivo');
    const assigned = jasmine.createSpy('assigned');
    component.scenarioAssigned.subscribe(assigned);
    component.assignScenario();
    http.expectOne(`${base}/matches/7`).flush({ message: 'Sin permiso' }, { status: 403, statusText: 'Forbidden' });
    expect(component.error).toBe('Sin permiso');
    expect(assigned).not.toHaveBeenCalled();
  });

  it('updates the price and status of an existing locality', () => {
    component.selectedScenarioId = 4;
    component.loadLocalities();
    http.expectOne(`${base}/localities/scenario/4`).flush([
      { localityId: 8, name: 'General', type: 'GENERAL', capacity: 100, ticketPrice: null, status: 'INACTIVE' },
    ]);
    component.localities[0].ticketPrice = '20000';
    component.localities[0].status = 'ACTIVE';
    component.updateLocality(component.localities[0]);
    const request = http.expectOne(`${base}/localities/8`);
    expect(request.request.body).toEqual({ ticketPrice: '20000', status: 'ACTIVE' });
    request.flush({ localityId: 8, name: 'General', type: 'GENERAL', capacity: 100,
      ticketPrice: '20000.00', status: 'ACTIVE' });
    expect(component.localities[0].ticketPrice).toBe('20000.00');
  });
});
