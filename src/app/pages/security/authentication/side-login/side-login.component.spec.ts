import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from 'src/app/services/security/auth.service';
import { OAuthService } from 'src/app/services/security/oauth.service';
import { FeedbackHandlerService } from 'src/app/services/feedback-handler.service';
import { AppSideLoginComponent } from './side-login.component';

describe('OAuth profile registration', () => {
  let component: AppSideLoginComponent;
  let auth: jasmine.SpyObj<AuthService>;
  let feedback: jasmine.SpyObj<FeedbackHandlerService>;
  const session = { id: 1, name: 'Test', email: 'test@example.com' };

  beforeEach(() => {
    auth = jasmine.createSpyObj<AuthService>('AuthService', ['loginWithOAuth', 'getPostAuthenticationRoute']);
    feedback = jasmine.createSpyObj<FeedbackHandlerService>('FeedbackHandlerService', ['error']);
    const oauth = jasmine.createSpyObj<OAuthService>('OAuthService', ['loginWithGoogle']);
    oauth.loginWithGoogle.and.resolveTo({
      idToken: 'firebase-token',
      user: { provider: 'google', providerUserId: '1', displayName: null, email: null, photoUrl: null },
    });
    const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    router.navigate.and.resolveTo(true);

    TestBed.configureTestingModule({
      providers: [
        FormBuilder,
        { provide: AuthService, useValue: auth },
        { provide: OAuthService, useValue: oauth },
        { provide: Router, useValue: router },
        { provide: FeedbackHandlerService, useValue: feedback },
      ],
    });
    component = TestBed.runInInjectionContext(() => new AppSideLoginComponent(
      TestBed.inject(FormBuilder), auth, router, feedback
    ));
    auth.getPostAuthenticationRoute.and.returnValue(of('/dashboard'));
  });

  it('asks a new OAuth user for a profile and sends it on retry', async () => {
    auth.loginWithOAuth.and.returnValues(
      throwError(() => new HttpErrorResponse({
        status: 409,
        error: { errorCase: 'INVALID_OPERATION', message: 'Debe elegir si se registra como FAN o PLAYER' },
      })),
      of(session)
    );
    await component.loginWithGoogle();
    expect(component.needsOAuthProfile).toBeTrue();
    component.profileForm.controls.profileType.setValue('PLAYER');
    component.profileForm.controls.player.setValue({
      lastName: 'Smith', birthDate: '2000-01-01', gender: 'OTHER', identification: '123',
    });
    await component.submitOAuthProfile();
    expect(auth.loginWithOAuth).toHaveBeenCalledWith({
      idToken: 'firebase-token',
      profileType: 'PLAYER',
      player: { lastName: 'Smith', birthDate: '2000-01-01', gender: 'OTHER', identification: '123' },
    });
    expect(component.needsOAuthProfile).toBeFalse();
  });

  it('does not ask existing users for a profile and reports unrelated errors', async () => {
    auth.loginWithOAuth.and.returnValue(of(session));
    await component.loginWithGoogle();
    expect(auth.loginWithOAuth).toHaveBeenCalledWith({ idToken: 'firebase-token' });
    expect(component.needsOAuthProfile).toBeFalse();

    auth.loginWithOAuth.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: { errorCase: 'INVALID_OPERATION', message: 'Servicio no disponible' },
    })));
    await component.loginWithGoogle();
    expect(component.needsOAuthProfile).toBeFalse();
    expect(feedback.error).toHaveBeenCalled();
  });
});
