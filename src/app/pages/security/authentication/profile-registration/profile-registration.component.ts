import { Component, Input } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MaterialModule } from 'src/app/material.module';
import { PlayerGender } from 'src/app/models/business/player.model';
import { ProfileRegistrationDTO } from 'src/app/models/dtos/security/profile-registration.dto';

type PlayerFields = {
  lastName: FormControl<string>;
  birthDate: FormControl<string>;
  gender: FormControl<PlayerGender | ''>;
  identification: FormControl<string>;
};

export type ProfileRegistrationForm = FormGroup<{
  profileType: FormControl<'FAN' | 'PLAYER' | ''>;
  player: FormGroup<PlayerFields>;
}>;

function pastDate(control: AbstractControl): ValidationErrors | null {
  const value = control.value;
  if (typeof value !== 'string' || !value) return null;
  const date = new Date(`${value}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Number.isNaN(date.getTime()) || date.getTime() >= today.getTime()
    ? { pastDate: true }
    : null;
}

export function createProfileRegistrationForm(): ProfileRegistrationForm {
  const player = new FormGroup<PlayerFields>({
    lastName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)],
    }),
    birthDate: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, pastDate],
    }),
    gender: new FormControl<PlayerGender | ''>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    identification: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(30)],
    }),
  });
  player.disable();
  const form = new FormGroup({
    profileType: new FormControl<'FAN' | 'PLAYER' | ''>('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    player,
  });
  form.controls.profileType.valueChanges.subscribe((type) => {
    if (type === 'PLAYER') {
      player.enable();
    } else {
      player.disable();
    }
  });
  return form;
}

export function getProfileRegistration(form: ProfileRegistrationForm): ProfileRegistrationDTO {
  const { profileType, player } = form.getRawValue();
  if (profileType === 'FAN' && form.valid) return { profileType };
  if (profileType === 'PLAYER' && form.valid && player.gender) {
    return {
      profileType,
      player: {
        lastName: player.lastName.trim(),
        birthDate: player.birthDate,
        gender: player.gender,
        identification: player.identification.trim(),
      },
    };
  }
  throw new Error('A valid profile selection is required.');
}

@Component({
  selector: 'app-profile-registration',
  standalone: true,
  imports: [MaterialModule, ReactiveFormsModule],
  templateUrl: './profile-registration.component.html',
})
export class ProfileRegistrationComponent {
  @Input({ required: true }) public form!: ProfileRegistrationForm;
}
