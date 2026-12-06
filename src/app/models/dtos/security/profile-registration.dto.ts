import { PlayerGender } from '../../business/player.model';

export interface PlayerRegistrationDTO {
  lastName: string;
  birthDate: string;
  gender: PlayerGender;
  identification: string;
}

export type ProfileRegistrationDTO =
  | { profileType: 'FAN'; player?: never }
  | { profileType: 'PLAYER'; player: PlayerRegistrationDTO };
