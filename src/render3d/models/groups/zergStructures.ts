import { creepTumor } from '../structures/zerg/creepTumor';
import type { ModelFactory } from '../../kit';
import { BuildingType } from '../../../constants';
import { hydraliskDen, lurkerDen, spire, ultraliskCavern } from '../structures/zerg/dens';
import { greaterSpire } from '../structures/zerg/greaterSpire';
import { hatchery, hive, lair } from '../structures/zerg/hatchery';
import { evolutionChamber, extractor, infestationPit, spineCrawler, sporeCrawler } from '../structures/zerg/organs';
import { banelingNest, roachWarren, spawningPool } from '../structures/zerg/pools';

export const ZERG_STRUCTURES: Partial<Record<number, ModelFactory>> = {
  [BuildingType.CreepTumor]: creepTumor,
  [BuildingType.Hatchery]: hatchery,
  [BuildingType.Lair]: lair,
  [BuildingType.Hive]: hive,
  [BuildingType.SpawningPool]: spawningPool,
  [BuildingType.EvolutionChamber]: evolutionChamber,
  [BuildingType.Extractor]: extractor,
  [BuildingType.RoachWarren]: roachWarren,
  [BuildingType.HydraliskDen]: hydraliskDen,
  [BuildingType.Spire]: spire,
  [BuildingType.GreaterSpire]: greaterSpire,
  [BuildingType.InfestationPit]: infestationPit,
  [BuildingType.SpineCrawler]: spineCrawler,
  [BuildingType.SporeCrawler]: sporeCrawler,
  [BuildingType.BanelingNest]: banelingNest,
  [BuildingType.UltraliskCavern]: ultraliskCavern,
  [BuildingType.LurkerDen]: lurkerDen,
};
