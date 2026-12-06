import { createProfileRegistrationForm, getProfileRegistration } from './profile-registration.component';

describe('profile registration', () => {
  it('requires an exclusive profile selection and omits player data for fans', () => {
    const form = createProfileRegistrationForm();
    expect(form.invalid).toBeTrue();

    form.controls.profileType.setValue('FAN');
    expect(form.valid).toBeTrue();
    expect(getProfileRegistration(form)).toEqual({ profileType: 'FAN' });
  });

  it('requires valid player data and does not send it after switching to fan', () => {
    const form = createProfileRegistrationForm();
    form.controls.profileType.setValue('PLAYER');
    expect(form.invalid).toBeTrue();

    form.controls.player.setValue({
      lastName: ' Smith ',
      birthDate: '2000-01-01',
      gender: 'OTHER',
      identification: ' 123 ',
    });
    expect(getProfileRegistration(form)).toEqual({
      profileType: 'PLAYER',
      player: {
        lastName: 'Smith',
        birthDate: '2000-01-01',
        gender: 'OTHER',
        identification: '123',
      },
    });

    form.controls.player.controls.birthDate.setValue('2999-01-01');
    expect(form.invalid).toBeTrue();
    form.controls.profileType.setValue('FAN');
    expect(getProfileRegistration(form)).toEqual({ profileType: 'FAN' });
  });
});
