import { AddonType, BuildingType, BuildState } from '../constants';
import { isAddon } from '../data/mobileStructures';
import { addonEid, addonHost, addonPending, addonType, buildingType, buildState, hpCurrent } from './components';

/**
 * Tech Labs and Reactors are structures of their own from their first second on. This ties them to the Barracks, Factory or
 * Starport they work for, and lets go of them again; nobody else writes `addonEid`, `addonHost`, `addonType` and `addonPending`.
 */

const kindOf = (addon: number): AddonType => (buildingType[addon] === BuildingType.TechLab ? AddonType.TechLab : AddonType.Reactor);

/** Make an add-on part of a structure. One that is still going up keeps it from working. */
export function tieAddon(host: number, addon: number): void {
  addonEid[host] = addon;
  addonHost[addon] = host;
  const finished = buildState[addon] === BuildState.Complete;
  addonType[host] = finished ? kindOf(addon) : AddonType.None;
  addonPending[host] = finished ? AddonType.None : kindOf(addon);
}

/** Let go of the add-on of a structure, which goes on standing there. Returns it, or 0. */
export function untieAddon(host: number): number {
  const addon = addonEid[host];
  addonEid[host] = addonHost[addon] = 0;
  addonType[host] = addonPending[host] = AddonType.None;
  return addon;
}

/** One of the two has died: a finished add-on outlives its structure and waits for the next one, half of one goes down with it. */
export function partFromAddon(eid: number): void {
  if (isAddon(buildingType[eid])) {
    if (addonHost[eid] > 0) untieAddon(addonHost[eid]);
  } else if (addonEid[eid] > 0) {
    const addon = untieAddon(eid);
    if (buildState[addon] === BuildState.UnderConstruction) hpCurrent[addon] = 0;
  }
}
