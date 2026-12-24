import { broodling, locust } from '../zerg/broods';
import type { ModelFactory } from '../../kit';
import { UnitType } from '../../../constants';
import { baneling } from '../zerg/baneling';
import { drone } from '../zerg/drone';
import { hydralisk } from '../zerg/hydralisk';
import { lurker } from '../zerg/lurker';
import { infestor } from '../zerg/infestor';
import { queen } from '../zerg/queen';
import { ravager } from '../zerg/ravager';
import { roach } from '../zerg/roach';
import { swarmhost } from '../zerg/swarmhost';
import { ultralisk } from '../zerg/ultralisk';
import { zergling } from '../zerg/zergling';

export const ZERG_GROUND: Partial<Record<number, ModelFactory>> = {
  [UnitType.Drone]: drone,
  [UnitType.Zergling]: zergling,
  [UnitType.Baneling]: baneling,
  [UnitType.Hydralisk]: hydralisk,
  [UnitType.Roach]: roach,
  [UnitType.Ultralisk]: ultralisk,
  [UnitType.Infestor]: infestor,
  [UnitType.SwarmHost]: swarmhost,
  [UnitType.Ravager]: ravager,
  [UnitType.Queen]: queen,
  [UnitType.Locust]: locust,
  [UnitType.Broodling]: broodling,
  [UnitType.Lurker]: lurker,
};
