import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { BusinessProfileService } from 'src/app/services/business/profile.service';
import { BusinessProfilesComponent } from './business-profiles.component';

describe('BusinessProfilesComponent', () => {
  let service: jasmine.SpyObj<BusinessProfileService>;
  let component: BusinessProfilesComponent;
  const player = {
    playerId: 1, name: 'Ana', lastName: 'Smith', birthDate: '2000-01-01',
    gender: 'OTHER' as const, email: 'ana@example.com', identification: '123', active: true,
  };
  const fan = { userId: '1', isActive: true, createdAt: '', updatedAt: '' };
  const failure = (status: number, message = '') => throwError(() =>
    new HttpErrorResponse({ status, error: { message } })
  );

  beforeEach(() => {
    service = jasmine.createSpyObj('BusinessProfileService', ['getFan', 'getPlayer', 'createFan', 'createPlayer']);
    component = new BusinessProfilesComponent(new FormBuilder(), service);
    component.session = { id: 1, name: 'Ana', email: 'ana@example.com' };
  });

  describe('BusinessProfilesComponent view', () => {
    it('shows the player form for a fan without a player profile', async () => {
      const service = jasmine.createSpyObj<BusinessProfileService>(
        'BusinessProfileService', ['getFan', 'getPlayer']
      );
      service.getFan.and.returnValue(of({
        userId: '1', isActive: true, createdAt: '', updatedAt: '',
      }));
      service.getPlayer.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
      await TestBed.configureTestingModule({
        imports: [BusinessProfilesComponent, NoopAnimationsModule],
        providers: [{ provide: BusinessProfileService, useValue: service }],
      }).compileComponents();
      const fixture = TestBed.createComponent(BusinessProfilesComponent);
      fixture.componentRef.setInput('session', { id: 1, name: '', email: 'ana@example.com' });
      fixture.detectChanges();

      const content: HTMLElement = fixture.nativeElement;
      expect(content.textContent).toContain('Fan profile registered');
      const button = Array.from(content.querySelectorAll('button'))
        .find((item) => item.textContent?.includes('Register as a player too'));
      expect(button).toBeDefined();
      button?.click();
      fixture.detectChanges();
      expect(content.querySelector('input[formControlName="email"]')).not.toBeNull();
      expect(fixture.componentInstance.playerForm.controls.email.value).toBe('ana@example.com');
    });
  });

  it('treats 404 independently as missing and allows adding a fan to a player', () => {
    service.getFan.and.returnValue(failure(404));
    service.getPlayer.and.returnValue(of(player));
    service.createFan.and.returnValue(of(fan));
    component.ngOnInit();
    expect(component.isFan).toBeFalse();
    expect(component.isPlayer).toBeTrue();
    expect(component.fanError).toBe('');
    component.createFan();
    expect(component.isFan).toBeTrue();
    expect(component.isPlayer).toBeTrue();
  });

  it('allows a fan to create a player using all six fields', () => {
    service.getFan.and.returnValue(of(fan));
    service.getPlayer.and.returnValue(failure(404));
    service.createPlayer.and.returnValue(of(player));
    component.ngOnInit();
    component.playerForm.patchValue({
      lastName: ' Smith ', birthDate: '2000-01-01', gender: 'OTHER', identification: ' 123 ',
    });
    component.createPlayer();
    expect(service.createPlayer).toHaveBeenCalledWith({
      name: 'Ana', lastName: 'Smith', birthDate: '2000-01-01',
      gender: 'OTHER', email: 'ana@example.com', identification: '123',
    });
    expect(component.isFan).toBeTrue();
    expect(component.isPlayer).toBeTrue();
  });

  it('shows lookup failures instead of treating them as missing profiles', () => {
    service.getFan.and.returnValue(failure(403));
    service.getPlayer.and.returnValue(failure(500));
    component.ngOnInit();
    expect(component.isFan).toBeNull();
    expect(component.isPlayer).toBeNull();
    expect(component.fanError).toContain('Could not load');
    expect(component.playerError).toContain('Could not load');
    component.createFan();
    expect(service.createFan).not.toHaveBeenCalled();
  });

  it('reports conflicts and validation errors without marking a profile as created', () => {
    service.getFan.and.returnValue(failure(404));
    service.getPlayer.and.returnValue(failure(404));
    service.createFan.and.returnValue(failure(409, 'Fan already exists'));
    service.createPlayer.and.returnValues(
      failure(409, 'A player with this email already exists'),
      failure(400, 'Invalid player data')
    );
    component.ngOnInit();
    component.createFan();
    expect(component.isFan).toBeFalse();
    expect(component.fanError).toContain('Fan already exists');

    component.playerForm.setValue({
      name: 'Ana', lastName: 'Smith', birthDate: '2000-01-01',
      gender: 'OTHER', email: 'ana@example.com', identification: '123',
    });
    component.createPlayer();
    expect(component.isPlayer).toBeFalse();
    expect(component.playerError).toContain('email already exists');
    component.createPlayer();
    expect(component.playerError).toContain('Invalid player data');
  });

  it('does not send an incomplete or future-dated player', () => {
    service.getFan.and.returnValue(of(fan));
    service.getPlayer.and.returnValue(failure(404));
    component.ngOnInit();
    component.createPlayer();
    component.playerForm.setValue({
      name: 'Ana', lastName: 'Smith', birthDate: '2999-01-01',
      gender: 'OTHER', email: 'ana@example.com', identification: '123',
    });
    component.createPlayer();
    expect(service.createPlayer).not.toHaveBeenCalled();
  });
});
