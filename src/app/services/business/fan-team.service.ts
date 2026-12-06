import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environment/environment';
import { FanTeam } from '../../models/business/fan-team.model';
import { CreateFanTeamDTO } from '../../models/dtos/business/create-fan-team.dto';

/**
 * Service responsible for accessing fan-team association endpoints.
 */
@Injectable({
  providedIn: 'root',
})
export class FanTeamService {
  private readonly baseUrl: string = `${environment.bussinesApiUrl}/api`;

  /**
   * Creates the fan-team data-access service.
   *
   * @param http - Angular HTTP client used to call the backend.
   */
  constructor(private readonly http: HttpClient) {}

  /**
   * Retrieves teams associated with the authenticated fan.
   *
   * @returns Observable emitting the current fan-team associations.
   */
  public findMyTeams(): Observable<FanTeam[]> {
    return this.http.get<FanTeam[]>(`${this.baseUrl}/fans/me/teams`);
  }

  /**
   * Associates the authenticated fan with a team.
   *
   * @param payload - Team association request payload.
   * @returns Observable emitting the created association.
   */
  public createMine(payload: CreateFanTeamDTO): Observable<FanTeam> {
    return this.http.post<FanTeam>(`${this.baseUrl}/fans/me/teams`, payload);
  }

  /**
   * Removes the association between the authenticated fan and a team.
   *
   * @param teamId - Identifier of the team to disassociate.
   * @returns Observable emitting the backend confirmation message.
   */
  public deleteMine(teamId: number): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(
      `${this.baseUrl}/fans/me/teams/${teamId}`
    );
  }

  /**
   * Retrieves fan associations for a specific team.
   *
   * @param teamId - Identifier of the team to inspect.
   * @returns Observable emitting fan-team associations for the team.
   */
  public findFansByTeam(teamId: number): Observable<FanTeam[]> {
    return this.http.get<FanTeam[]>(`${this.baseUrl}/teams/${teamId}/fans`);
  }
}
