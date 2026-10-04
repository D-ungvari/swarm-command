import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { estimateCapacity, renderProofHtml, validateProofManifest, type ProofManifest } from '../../tools/assets/proof-preview';

const proofDirectory = resolve('assets/proof');
const manifest = JSON.parse(readFileSync(resolve(proofDirectory, 'manifest.json'), 'utf8')) as ProofManifest;

describe('art direction proof', () => {
  it('validates an eight-panel, explicitly non-certifying contact sheet', () => {
    const result = validateProofManifest(manifest, proofDirectory);

    expect(result.errors).toEqual([]);
    expect(result.contactSheet).toEqual({ width: 1774, height: 887, bytes: 2025470 });
    expect(manifest.status).toBe('DRAFT_NON_CERTIFYING');
    expect(manifest.rulesetCertification).toBe('NONE');
    expect(manifest.proofs.map((proof) => proof.id)).toEqual([
      'marine', 'zergling', 'siege-tank', 'medivac', 'terran-command-center', 'zerg-hatchery', 'resources', 'plains-terrain',
    ]);
  });

  it('detects an illustrative full-art stress case exceeding memory and match-download limits', () => {
    const estimate = estimateCapacity(manifest);

    expect(estimate.totalFrames).toBe(6144);
    expect(estimate.highDecodedMiB).toBeCloseTo(512, 0);
    expect(estimate.lowDecodedMiB).toBeCloseTo(128, 0);
    expect(estimate.matchDownloadMiB).toBeCloseTo(144, 0);
    expect(estimate.feasible).toBe(false);
    expect(estimate.exceededBudgets).toEqual([
      'high decoded texture memory', 'low decoded texture memory', 'match download',
    ]);
    // Development proof artwork is not counted in shipped menu bytes.
    expect(estimate.menuDownloadMiB).toBeCloseTo(4, 0);
  });

  it('builds a read-only proof review page with all requested zoom checks', () => {
    const html = renderProofHtml(manifest);

    expect(html).toContain('DRAFT · NON-CERTIFYING');
    expect(html).toContain('Marine concept');
    expect(html).toContain('Zerg Hatchery concept');
    expect(html).toContain('0.4x');
    expect(html).toContain('1x');
    expect(html).toContain('2x');
    expect(html).not.toContain('<script');
  });

  it('rejects unsafe paths and malformed numeric capacity without reporting feasibility', () => {
    const unsafePath = structuredClone(manifest);
    unsafePath.contactSheet.file = '../private.png';
    expect(validateProofManifest(unsafePath, proofDirectory).errors).toContain('Contact-sheet file must be a safe PNG basename.');

    const invalidCapacity = structuredClone(manifest);
    invalidCapacity.capacityScenario.highFramePixels = Number.NaN;
    const validation = validateProofManifest(invalidCapacity, proofDirectory);
    expect(validation.errors).toContain('Capacity highFramePixels must be a positive safe integer.');
    expect(validation.capacity.feasible).toBe(false);
    expect(validation.capacity.exceededBudgets).toContain('invalid capacity scenario');
  });

  it('escapes untrusted proof labels in visible text and accessibility attributes', () => {
    const hostile = structuredClone(manifest);
    hostile.proofs[0].label = '<img src=x onerror=alert(1)>';
    const html = renderProofHtml(hostile);

    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).not.toContain('aria-label="<img');
  });
});
