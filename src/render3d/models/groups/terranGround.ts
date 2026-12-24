import { autoTurret } from '../terran/autoTurret';
import type { ModelFactory } from '../../kit';
import { UnitType } from '../../../constants';
import { cyclone } from '../terran/cyclone';
import { ghost } from '../terran/ghost';
import { hellion } from '../terran/hellion';
import { marauder } from '../terran/marauder';
import { marine } from '../terran/marine';
import { reaper } from '../terran/reaper';
import { mule } from '../terran/mule';
import { scv } from '../terran/scv';
import { siegeTank } from '../terran/siegeTank';
import { thor } from '../terran/thor';
import { widowMine } from '../terran/widowMine';

export const TERRAN_GROUND: Partial<Record<number, ModelFactory>> = {
  [UnitType.SCV]: scv,
  [UnitType.MULE]: mule,
  [UnitType.Marine]: marine,
  [UnitType.Marauder]: marauder,
  [UnitType.Reaper]: reaper,
  [UnitType.Ghost]: ghost,
  [UnitType.SiegeTank]: siegeTank,
  [UnitType.WidowMine]: widowMine,
  [UnitType.Cyclone]: cyclone,
  [UnitType.Thor]: thor,
  [UnitType.AutoTurret]: autoTurret,
  [UnitType.Hellion]: hellion,
};
