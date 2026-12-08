import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map, switchMap } from 'rxjs';
import { ProfileViewService } from 'src/app/services/security/profile-view.service';
import { Player } from 'src/app/models/business/player.model';
import { PlayerRegistration } from 'src/app/models/dtos/business/player-registration.dto';
import { environment } from 'src/environment/environment';

export interface Fan {
  userId: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

@Injectable({ providedIn: 'root' })
export class BusinessProfileService {
  private readonly baseUrl = `${environment.bussinesApiUrl}/api`;

  constructor(
    private readonly http: HttpClient,
    private readonly profileViewService: ProfileViewService
  ) {}

  public getFan(): Observable<Fan> {
    return this.http.get<Fan>(`${this.baseUrl}/fans/me`);
  }

  public createFan(): Observable<Fan> {
    return this.http.post<Fan>(`${this.baseUrl}/fans/me`, null).pipe(
      switchMap((fan) => this.grantRole('FAN').pipe(map(() => fan)))
    );
  }

  // Da al usuario el rol de seguridad del nuevo perfil para obtener sus permisos.
  private grantRole(profileType: 'FAN' | 'PLAYER'): Observable<unknown> {
    return this.http
      .post(`${environment.apiUrl}/api/users/me/profile-roles/${profileType}`, null)
      .pipe(switchMap(() => this.profileViewService.refreshRoles()));
  }

  public getPlayer(): Observable<Player> {
    return this.http.get<Player>(`${this.baseUrl}/players/me`);
  }

  public createPlayer(player: PlayerRegistration): Observable<Player> {
    return this.http.post<Player>(`${this.baseUrl}/players/me`, player).pipe(
      switchMap((created) => this.grantRole('PLAYER').pipe(map(() => created)))
    );
  }
}
