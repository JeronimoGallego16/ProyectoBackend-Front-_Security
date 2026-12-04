import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environment/environment';
import { Bet } from '../../models/business/bet.model';
import { SettleMatchBetsResponse } from '../../models/business/settle-match-bets-response.model';
import { CancelBetDTO } from '../../models/dtos/business/cancel-bet.dto';
import { CreateBetDTO } from '../../models/dtos/business/create-bet.dto';
import { SettleBetDTO } from '../../models/dtos/business/settle-bet.dto';

/**
 * Service responsible for accessing the backend bet REST endpoints.
 */
@Injectable({
  providedIn: 'root',
})
export class BetService {
  private readonly baseUrl: string = `${environment.bussinesApiUrl}/api`;

  /**
   * Creates the bet data-access service.
   *
   * @param http - Angular HTTP client used to call the backend.
   */
  constructor(private readonly http: HttpClient) {}

  /**
   * Creates a bet for the authenticated fan.
   *
   * @param bet - Request data for the bet.
   * @returns Observable emitting the created bet.
   */
  public create(bet: CreateBetDTO): Observable<Bet> {
    return this.http.post<Bet>(`${this.baseUrl}/bets`, bet);
  }

  /**
   * Retrieves bets placed by the authenticated fan.
   *
   * @returns Observable emitting the fan bet history.
   */
  public findMine(): Observable<Bet[]> {
    return this.http.get<Bet[]>(`${this.baseUrl}/fans/me/bets`);
  }

  /**
   * Retrieves a bet by its identifier.
   *
   * @param id - Identifier of the bet to retrieve.
   * @returns Observable emitting the requested bet.
   */
  public findById(id: number): Observable<Bet> {
    return this.http.get<Bet>(`${this.baseUrl}/bets/${id}`);
  }

  /**
   * Cancels a pending bet owned by the authenticated fan.
   *
   * @param id - Identifier of the bet to cancel.
   * @param payload - Optional cancellation request data.
   * @returns Observable emitting the cancelled bet.
   */
  public cancel(id: number, payload: CancelBetDTO = {}): Observable<Bet> {
    return this.http.patch<Bet>(`${this.baseUrl}/bets/${id}/cancel`, payload);
  }

  /**
   * Retrieves bets associated with a match.
   *
   * @param matchId - Identifier of the match.
   * @returns Observable emitting the match bets.
   */
  public findByMatch(matchId: number): Observable<Bet[]> {
    return this.http.get<Bet[]>(`${this.baseUrl}/matches/${matchId}/bets`);
  }

  /**
   * Settles all pending bets for a match using backend business rules.
   *
   * @param matchId - Identifier of the match to settle.
   * @returns Observable emitting the settlement summary.
   */
  public settleMatch(matchId: number): Observable<SettleMatchBetsResponse> {
    return this.http.patch<SettleMatchBetsResponse>(
      `${this.baseUrl}/matches/${matchId}/bets/settle`,
      {}
    );
  }

  /**
   * Settles a single bet manually.
   *
   * @param id - Identifier of the bet to settle.
   * @param payload - Settlement request data.
   * @returns Observable emitting the settled bet.
   */
  public settleBet(id: number, payload: SettleBetDTO): Observable<Bet> {
    return this.http.patch<Bet>(`${this.baseUrl}/bets/${id}/settle`, payload);
  }
}
