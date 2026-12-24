import { Color } from 'three';
import { Faction } from '../constants';

const linear = (hex: number): [number, number, number] => {
  const c = new Color(hex);
  return [c.r, c.g, c.b];
};

const TERRAN = linear(0x1f5fc8);
const ZERG = linear(0xc4283c);
const NEUTRAL = linear(0x8a8478);

export function teamColor(faction: number): readonly [number, number, number] {
  return faction === Faction.Terran ? TERRAN : faction === Faction.Zerg ? ZERG : NEUTRAL;
}
