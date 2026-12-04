import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environment/environment';
import { FanPaymentMethod } from '../../models/business/fan-payment-method.model';

/**
 * Service responsible for accessing fan payment method endpoints.
 */
@Injectable({
  providedIn: 'root',
})
export class FanPaymentMethodService {
  private readonly baseUrl: string = `${environment.bussinesApiUrl}/api`;

  /**
   * Creates the fan payment method data-access service.
   *
   * @param http - Angular HTTP client used to call the backend.
   */
  constructor(private readonly http: HttpClient) {}

  /**
   * Retrieves payment methods associated with the authenticated fan.
   *
   * @returns Observable emitting the fan payment methods.
   */
  public findMine(): Observable<FanPaymentMethod[]> {
    return this.http.get<FanPaymentMethod[]>(
      `${this.baseUrl}/fans/me/payment-methods`
    );
  }
}
