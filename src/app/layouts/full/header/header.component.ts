import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  OnDestroy,
  OnInit,
  Output,
  EventEmitter,
  Input,
  ViewEncapsulation,
} from '@angular/core';
import { MaterialModule } from 'src/app/material.module';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from 'src/app/services/security/auth.service';
import { FeedbackHandlerService } from 'src/app/services/feedback-handler.service';
import { FeedbackCase } from 'src/app/models/feedback-case';
import { ProfileService } from 'src/app/services/security/profile.service';
import { Profile } from 'src/app/models/security/profile.model';
import { catchError, of, Subscription } from 'rxjs';
import { ChatMessageNotification } from 'src/app/models/business/chat.model';
import { ChatNotificationsService } from 'src/app/services/business/chat-notifications.service';
import { ProfileView, ProfileViewService } from 'src/app/services/security/profile-view.service';

@Component({
  selector: 'app-header',
  imports: [
    MaterialModule,
  ],
  templateUrl: './header.component.html',
  encapsulation: ViewEncapsulation.None
})
export class HeaderComponent implements OnInit, OnDestroy {
  @Input() showToggle = true;
  @Output() toggleMobileNav = new EventEmitter<void>();
  isLoggingOut = false;
  public profileImageUrl: string | null = null;
  public chatNotifications: ChatMessageNotification[] = [];
  public chatNotificationsError: string | null = null;
  public activeView: ProfileView | null = null;
  private currentUserId: number | null = null;
  private readonly subscriptions = new Subscription();

  constructor(
    private readonly authService: AuthService,
    private readonly profileService: ProfileService,
    private readonly router: Router,
    private readonly feedbackHandlerService: FeedbackHandlerService,
    private readonly chatNotificationsService: ChatNotificationsService,
    private readonly profileViewService: ProfileViewService
  ) {}

  public ngOnInit(): void {
    this.subscriptions.add(
      this.profileViewService.view$.subscribe((view) => (this.activeView = view))
    );
    this.subscriptions.add(
      this.chatNotificationsService.notifications$.subscribe(
        (notifications) => (this.chatNotifications = notifications)
      )
    );
    this.subscriptions.add(
      this.chatNotificationsService.error$.subscribe(
        (error) => (this.chatNotificationsError = error)
      )
    );
    this.subscriptions.add(
      this.profileService.profileChanges$.subscribe((profile) => {
        if (profile?.userId === this.currentUserId) {
          this.setProfileImage(profile);
        }
      })
    );
    this.subscriptions.add(
      this.authService
        .getSession()
        .pipe(catchError(() => of(null)))
        .subscribe((session) => {
          if (!session) {
            this.currentUserId = null;
            this.setProfileImage(null);
            this.chatNotificationsService.stop();
            return;
          }

          this.currentUserId = session.id;
          this.chatNotificationsService.start(session.id);
          this.setProfileImage(null);
          this.subscriptions.add(
            this.profileService
              .findByUserId(session.id)
              .pipe(catchError(() => of(null)))
              .subscribe((profile) => this.setProfileImage(profile))
          );
        })
    );
  }

  public ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
    this.chatNotificationsService.stop();
  }

  public openChatNotification(notification: ChatMessageNotification): void {
    this.chatNotificationsService.setActiveConversation(
      notification.conversationId
    );
    void this.router.navigate(['/chat'], {
      queryParams: { conversationId: notification.conversationId },
    });
  }

  public openAllChatMessages(): void {
    this.chatNotificationsService.clearAll();
    void this.router.navigate(['/chat']);
  }

  private setProfileImage(profile: Profile | null): void {
    this.profileImageUrl = this.profileService.resolveImageUrl(profile?.profileImageUrl);
  }

  /**
   * Alternates between the fan and player views and returns to the dashboard.
   */
  public switchView(): void {
    this.profileViewService.select(this.activeView === 'FAN' ? 'PLAYER' : 'FAN');
    void this.router.navigate(['/dashboard']);
  }

  /**
   * Navigates to the profile page for the authenticated user.
   */
  public navigateToProfile(): void {
    void this.router.navigate(['/my-profile']);
  }

  logout(): void {
    if (this.isLoggingOut) {
      return;
    }

    this.isLoggingOut = true;
    this.authService
      .logout()
      .pipe(finalize(() => (this.isLoggingOut = false)))
      .subscribe({
        next: () => this.router.navigate(['/authentication/login']),
        error: (error: unknown) =>
          this.feedbackHandlerService.error(
            error instanceof HttpErrorResponse
              ? String(error.status || FeedbackCase.SERVER_ERROR)
              : FeedbackCase.SERVER_ERROR,
            'Could not log out. Please try again.'
          ),
      });
  }

}