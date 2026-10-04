import { describe, expect, it } from 'vitest';
import { addEntity, createWorld, entityExists, removeEntity } from '../../src/ecs/world';
import { addUnitComponents } from '../../src/ecs/components';
import { classifyKnownFailure } from '../fixtures/revival';

describe('revival integration: entity lifetime', () => {
  it('[E03] reproduces stale raw EID alias after allocator reuse (EXPECTED_FAILURE)', () => {
    const world = createWorld();
    const formerActor = addEntity(world);
    addUnitComponents(world, formerActor);
    const staleReference = formerActor;

    removeEntity(world, formerActor);
    const replacement = addEntity(world);
    addUnitComponents(world, replacement);

    const reproduction = classifyKnownFailure({
      id: 'lifecycle.entity-generation', owner: 'E03',
      defect: 'the new actor aliases a stale numeric entity reference',
      observed: { id: replacement, staleResolvesToLiveEntity: entityExists(world, staleReference) },
      knownBad: { id: staleReference, staleResolvesToLiveEntity: true },
      desired: { id: replacement, staleResolvesToLiveEntity: false },
    });
    expect(reproduction.status).toBe('EXPECTED_FAILURE');
  });

  it.todo('[E03] generation-stamped references reject stale actor, target, and group members');
  it.todo('[E03] logical death immediately excludes an entity from production and commands');
});
