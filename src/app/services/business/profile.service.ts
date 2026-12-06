import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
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

  constructor(private readonly http: HttpClient) {}

  public getFan(): Observable<Fan> {
    return this.http.get<Fan>(`${this.baseUrl}/fans/me`);
  }

  public createFan(): Observable<Fan> {
    return this.http.post<Fan>(`${this.baseUrl}/fans/me`, null);
  }

  public getPlayer(): Observable<Player> {
    return this.http.get<Player>(`${this.baseUrl}/players/me`);
  }

  public createPlayer(player: PlayerRegistration): Observable<Player> {
    return this.http.post<Player>(`${this.baseUrl}/players/me`, player);
  }
}
