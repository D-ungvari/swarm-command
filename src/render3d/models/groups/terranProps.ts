import type { ModelFactory } from '../../kit';
import { bunkerScaffold, rallyFlag, reactor, techLab } from '../structures/terran/addons';

export const TERRAN_PROPS: Record<string, ModelFactory> = {
  techLab,
  reactor,
  rallyFlag,
  bunkerScaffold,
};
