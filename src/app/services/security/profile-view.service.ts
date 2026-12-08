import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable, combineLatest, map, tap } from 'rxjs';
import { AuthorizationService } from './authorization.service';

export type ProfileView = 'FAN' | 'PLAYER';

const STORAGE_KEY = 'activeProfileView';

/**
 * Keeps the user's roles and the profile view (fan or player) they chose.
 * The view only filters navigation; backend permissions are unaffected.
 */
@Injectable({ providedIn: 'root' })
export class ProfileViewService {
  private readonly roles = new BehaviorSubject<string[]>([]);
  private readonly selected = new BehaviorSubject<ProfileView | null>(this.readStored());

  public readonly roles$ = this.roles.asObservable();

  /** Active view, or null when the user does not have both fan and player roles. */
  public readonly view$: Observable<ProfileView | null> = combineLatest([
    this.roles,
    this.selected,
  ]).pipe(map(([roles, selected]) => this.resolve(roles, selected)));

  constructor(private readonly authorizationService: AuthorizationService) {}

  public refreshRoles(): Observable<string[]> {
    return this.authorizationService
      .getCurrentUserRoles()
      .pipe(tap((roles) => this.roles.next(roles)));
  }

  public select(view: ProfileView): void {
    this.selected.next(view);
    try {
      localStorage.setItem(STORAGE_KEY, view);
    } catch {
      // The choice still applies for the current session.
    }
  }

  private resolve(roles: readonly string[], selected: ProfileView | null): ProfileView | null {
    const hasFan = this.authorizationService.hasRole(roles, 'FAN');
    const hasPlayer = this.authorizationService.hasRole(roles, 'PLAYER');
    if (!hasFan || !hasPlayer) {
      return null;
    }
    return selected ?? 'FAN';
  }

  private readStored(): ProfileView | null {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return value === 'FAN' || value === 'PLAYER' ? value : null;
    } catch {
      return null;
    }
  }
}
