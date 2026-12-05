import { HttpErrorResponse } from '@angular/common/http';
import { Component, Input, OnInit } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { MaterialModule } from 'src/app/material.module';
import { PlayerGender } from 'src/app/models/business/player.model';
import { AuthSession } from 'src/app/models/security/auth-response.model';
import { BusinessProfileService } from 'src/app/services/business/profile.service';

@Component({
  selector: 'app-business-profiles',
  standalone: true,
  imports: [MaterialModule, ReactiveFormsModule],
  templateUrl: './business-profiles.component.html',
})
export class BusinessProfilesComponent implements OnInit {
  @Input({ required: true }) public session!: AuthSession;

  public isFan: boolean | null = null;
  public isPlayer: boolean | null = null;
  public fanBusy = false;
  public playerBusy = false;
  public fanError = '';
  public playerError = '';
  public showPlayerForm = false;
  public readonly today = this.localToday();
  public readonly playerForm = this.formBuilder.nonNullable.group({
    name: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    lastName: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    birthDate: ['', Validators.required],
    gender: this.formBuilder.nonNullable.control<PlayerGender | ''>('', Validators.required),
    email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
    identification: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(30)]],
  });

  constructor(
    private readonly formBuilder: FormBuilder,
    private readonly businessProfileService: BusinessProfileService
  ) {}

  public ngOnInit(): void {
    this.playerForm.patchValue({ name: this.session.name, email: this.session.email });
    this.loadFan();
    this.loadPlayer();
  }

  public loadFan(): void {
    this.fanBusy = true;
    this.fanError = '';
    this.businessProfileService.getFan().pipe(finalize(() => (this.fanBusy = false))).subscribe({
      next: () => (this.isFan = true),
      error: (error: HttpErrorResponse) => {
        this.isFan = error.status === 404 ? false : null;
        if (error.status !== 404) this.fanError = 'Could not load your fan profile. Please retry.';
      },
    });
  }

  public loadPlayer(): void {
    this.playerBusy = true;
    this.playerError = '';
    this.businessProfileService.getPlayer().pipe(finalize(() => (this.playerBusy = false))).subscribe({
      next: () => (this.isPlayer = true),
      error: (error: HttpErrorResponse) => {
        this.isPlayer = error.status === 404 ? false : null;
        if (error.status !== 404) this.playerError = 'Could not load your player profile. Please retry.';
      },
    });
  }

  public createFan(): void {
    if (this.fanBusy || this.isFan !== false) return;
    this.fanBusy = true;
    this.fanError = '';
    this.businessProfileService.createFan().pipe(finalize(() => (this.fanBusy = false))).subscribe({
      next: () => (this.isFan = true),
      error: (error: HttpErrorResponse) => {
        this.fanError = this.errorMessage(error, 'Could not activate your fan profile.');
      },
    });
  }

  public createPlayer(): void {
    if (this.playerBusy || this.isPlayer !== false) return;
    if (this.playerForm.invalid || this.playerForm.controls.birthDate.value > this.today) {
      if (this.playerForm.controls.birthDate.value > this.today) {
        this.playerForm.controls.birthDate.setErrors({ futureDate: true });
      }
      this.playerForm.markAllAsTouched();
      return;
    }

    const value = this.playerForm.getRawValue();
    if (!value.gender) return;
    this.playerBusy = true;
    this.playerError = '';
    this.businessProfileService.createPlayer({
      name: value.name.trim(),
      lastName: value.lastName.trim(),
      birthDate: value.birthDate,
      gender: value.gender,
      email: value.email.trim(),
      identification: value.identification.trim(),
    }).pipe(finalize(() => (this.playerBusy = false))).subscribe({
      next: () => {
        this.isPlayer = true;
        this.showPlayerForm = false;
      },
      error: (error: HttpErrorResponse) => {
        this.playerError = this.errorMessage(error, 'Could not create your player profile.');
      },
    });
  }

  private errorMessage(error: HttpErrorResponse, fallback: string): string {
    const message = error.error?.message;
    const detail = Array.isArray(message)
      ? message.join(' ')
      : typeof message === 'string' ? message : '';
    if (error.status === 409) {
      return detail || 'This profile or player email or identification already exists.';
    }
    if (error.status === 400) return detail || 'Please check the profile data.';
    return detail || fallback;
  }

  private localToday(): string {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  }
}
