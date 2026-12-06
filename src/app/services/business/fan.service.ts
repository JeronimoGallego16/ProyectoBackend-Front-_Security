import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environment/environment';
import { FanProfile } from '../../models/business/fan.model';

/**
 * Service responsible for accessing authenticated fan profile endpoints.
 */
@Injectable({
  providedIn: 'root',
})
export class FanService {
  private readonly baseUrl: string = `${environment.bussinesApiUrl}/api/fans`;

  /**
   * Creates the fan data-access service.
   *
   * @param http - Angular HTTP client used to call the backend.
   */
  constructor(private readonly http: HttpClient) {}

  /**
   * Retrieves the authenticated user's fan profile.
   *
   * @returns Observable emitting the current fan profile.
   */
  public getMyProfile(): Observable<FanProfile> {
    return this.http.get<FanProfile>(`${this.baseUrl}/me`);
  }

  /**
   * Registers the authenticated user as a fan.
   *
   * @returns Observable emitting the created or existing fan profile.
   */
  public registerMe(): Observable<FanProfile> {
    return this.http.post<FanProfile>(`${this.baseUrl}/me`, {});
  }
}
