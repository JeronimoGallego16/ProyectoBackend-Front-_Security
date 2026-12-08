import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Match } from 'src/app/models/business/match.model';
import { environment } from 'src/environment/environment';
import { TicketPurchaseComponent } from './ticket-purchase.component';

describe('TicketPurchaseComponent', () => {
  const base = `${environment.bussinesApiUrl}/api`;
  const reference = '99f5cc5b-f649-47fa-bf51-b79c96ca777f';
  const match: Match = {
    matchId: 7, scenarioId: 4, duration: '90', state: 'PROGRAMMED',
    homeTeamId: 1, awayTeamId: 2, phaseId: 1, resultRegistered: false,
  };
  let component: TicketPurchaseComponent;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.removeItem('ticket-purchase:7');
    TestBed.configureTestingModule({
      imports: [TicketPurchaseComponent], providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    component = new TicketPurchaseComponent(TestBed.inject(HttpClient), TestBed.inject(NgZone));
    component.match = match;
    component.ngOnChanges();
    http.expectOne(`${base}/localities/scenario/4`).flush([
      { localityId: 8, name: 'General', ticketPrice: '12500.25', status: 'ACTIVE' },
      { localityId: 9, name: 'Inactive', ticketPrice: '1.00', status: 'INACTIVE' },
    ]);
  });

  afterEach(() => {
    component.ngOnDestroy();
    http.verify();
    sessionStorage.removeItem('ticket-purchase:7');
  });

  it('reserves with locality and quantity only, retaining the reference', () => {
    expect(component.localities.length).toBe(1);
    component.localityId = 8;
    component.quantity = 2;
    component.reserve();
    const request = http.expectOne(`${base}/purchases/reservations`);
    expect(request.request.body).toEqual({ matchId: 7, localityId: 8, quantity: 2 });
    request.flush({ reference, status: 'PENDING_PAYMENT', totalAmount: '25000.50',
      currency: 'COP', expiresAt: new Date(Date.now() + 600000).toISOString() });
    expect(sessionStorage.getItem('ticket-purchase:7')).toBe(reference);
    expect(component.canPay()).toBeTrue();
  });

  it('explains why purchasing is unavailable when the match has no scenario', () => {
    const fixture = TestBed.createComponent(TicketPurchaseComponent);
    fixture.componentRef.setInput('match', { ...match, scenarioId: null });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('no tiene escenario');
    expect(fixture.nativeElement.querySelector('select')).toBeNull();
    fixture.destroy();
  });

  it('opens test checkout and checks the backend instead of trusting the browser response', async () => {
    component.reference = reference;
    component.purchase = { reference, status: 'PENDING_PAYMENT', totalAmount: '12500.25',
      currency: 'COP', expiresAt: new Date(Date.now() + 600000).toISOString() };
    const open = jasmine.createSpy('open');
    let response: (() => void) | undefined;
    let closed: (() => void) | undefined;
    const configure = jasmine.createSpy('configure').and.returnValue({
      setHooks: (hooks: { onResponse: () => void; onClosed: () => void }) => {
        response = hooks.onResponse;
        closed = hooks.onClosed;
      },
      open,
    });
    const popup = jasmine.createSpyObj<Window>('popup', ['close'], {
      closed: false, document: document.implementation.createHTMLDocument(),
    });
    Reflect.set(popup, 'ePayco', { checkout: { configure } });
    spyOn(window, 'open').and.returnValue(popup);
    component.pay();
    expect(window.open).toHaveBeenCalled();
    http.expectOne(`${base}/purchases/${reference}/checkout`).flush({ sessionId: 'session', test: true });
    await Promise.resolve();
    expect(configure).toHaveBeenCalledWith({ sessionId: 'session', type: 'onpage', test: true });
    expect(open).toHaveBeenCalled();
    response?.();
    const request = http.expectOne(`${base}/purchases/${reference}`);
    request.flush({ ...component.purchase, status: 'PENDING_PAYMENT', tickets: [] });
    expect(component.purchase?.status).toBe('PENDING_PAYMENT');
    closed?.();
    expect(popup.close).toHaveBeenCalled();
    http.expectOne(`${base}/purchases/${reference}`)
      .flush({ ...component.purchase, status: 'PENDING_PAYMENT', tickets: [] });
  });

  it('does not request a checkout session if the browser blocks the popup', () => {
    component.reference = reference;
    component.purchase = { reference, status: 'PENDING_PAYMENT', totalAmount: '12500.25',
      currency: 'COP', expiresAt: new Date(Date.now() + 600000).toISOString() };
    spyOn(window, 'open').and.returnValue(null);
    component.pay();
    http.expectNone(`${base}/purchases/${reference}/checkout`);
    expect(component.error).toContain('bloqueó');
  });
});
