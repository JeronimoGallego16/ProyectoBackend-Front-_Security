import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from 'src/environment/environment';
import { PurchaseHistoryComponent } from './purchase-history.component';

describe('PurchaseHistoryComponent', () => {
  it('loads persistent purchases and displays their payment and tickets', () => {
    TestBed.configureTestingModule({
      imports: [PurchaseHistoryComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(PurchaseHistoryComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.bussinesApiUrl}/api/purchases`).flush([{
      reference: 'order-1', matchId: 2, locality: { localityId: 1, name: 'General' },
      quantity: 2, totalAmount: '15000.00', currency: 'COP', status: 'PAID',
      paymentAttempts: [{ status: 'ISSUED', providerResponseCode: 1 }],
      tickets: [{ code: 'ticket-1' }, { code: 'ticket-2' }],
    }]);
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Partido #2');
    expect(text).toContain('General');
    expect(text).toContain('Cantidad: 2');
    expect(text).toContain('PAID');
    expect(text).toContain('ISSUED');
    expect(text).toContain('ticket-1');
    fixture.destroy();
    http.verify();
  });
});