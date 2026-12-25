import type { ModelFactory } from '../../kit';
import { BuildingType } from '../../../constants';
import { bunker } from '../structures/terran/bunker';
import { commandCenter, orbitalCommand, planetaryFortress } from '../structures/terran/commandCenter';
import { supplyDepot } from '../structures/terran/supplyDepot';
import { barracks } from '../structures/terran/barracks';
import { refinery } from '../structures/terran/refinery';
import { factory } from '../structures/terran/factory';
import { starport } from '../structures/terran/starport';
import { engineeringBay } from '../structures/terran/engineeringBay';
import { missileTurret } from '../structures/terran/missileTurret';
import { sensorTower } from '../structures/terran/sensorTower';
import { armory } from '../structures/terran/armory';
import { ghostAcademy } from '../structures/terran/ghostAcademy';
import { fusionCore } from '../structures/terran/fusionCore';

export const TERRAN_STRUCTURES: Partial<Record<number, ModelFactory>> = {
  [BuildingType.Bunker]: bunker,
  [BuildingType.CommandCenter]: commandCenter,
  [BuildingType.OrbitalCommand]: orbitalCommand,
  [BuildingType.PlanetaryFortress]: planetaryFortress,
  [BuildingType.SupplyDepot]: supplyDepot,
  [BuildingType.Barracks]: barracks,
  [BuildingType.Refinery]: refinery,
  [BuildingType.Factory]: factory,
  [BuildingType.Starport]: starport,
  [BuildingType.EngineeringBay]: engineeringBay,
  [BuildingType.MissileTurret]: missileTurret,
  [BuildingType.SensorTower]: sensorTower,
  [BuildingType.Armory]: armory,
  [BuildingType.GhostAcademy]: ghostAcademy,
  [BuildingType.FusionCore]: fusionCore,
};
