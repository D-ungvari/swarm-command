import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

interface ProofEntry {
  id: string;
  label: string;
  panel: number;
  kind: 'unit' | 'structure' | 'resource' | 'terrain';
}

export interface ProofManifest {
  schemaVersion: number;
  status: string;
  rulesetCertification: string;
  contactSheet: {
    file: string;
    width: number;
    height: number;
    columns: number;
    rows: number;
    measuredBytes: number;
    developmentOnly: boolean;
  };
  proofs: ProofEntry[];
  capacityScenario: {
    label: string;
    forms: number;
    directions: number;
    framesPerForm: number;
    highFramePixels: number;
    lowFramePixels: number;
    estimatedPackedBytesPerFrame: number;
    estimatedMenuBytes: number;
    estimateBasis: string;
    menuEstimateBasis: string;
    budgetsMiB: {
      highDecodedWithMipmaps: number;
      lowDecodedWithMipmaps: number;
      matchDownload: number;
      menuDownload: number;
    };
  };
}

export interface CapacityEstimate {
  totalFrames: number;
  highDecodedMiB: number;
  lowDecodedMiB: number;
  matchDownloadMiB: number;
  menuDownloadMiB: number;
  feasible: boolean;
  exceededBudgets: string[];
}

export interface ProofValidation {
  errors: string[];
  contactSheet: { width: number; height: number; bytes: number };
  capacity: CapacityEstimate;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isSafePngName(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.png$/i.test(value);
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!);
}

function decodedMipBytes(edge: number): number {
  // RGBA8 mip levels through 1x1 sum to approximately four thirds of base-level storage.
  return edge * edge * 4 * (4 / 3);
}

export function estimateCapacity(manifest: ProofManifest): CapacityEstimate {
  const scenario = manifest?.capacityScenario;
  if (!isRecord(scenario)
      || !isPositiveInteger(scenario.forms)
      || !isPositiveInteger(scenario.directions)
      || !isPositiveInteger(scenario.framesPerForm)
      || !isPositiveInteger(scenario.highFramePixels)
      || !isPositiveInteger(scenario.lowFramePixels)
      || !isPositiveInteger(scenario.estimatedPackedBytesPerFrame)
      || !isNonNegativeInteger(scenario.estimatedMenuBytes)
      || !isRecord(scenario.budgetsMiB)
      || !(['highDecodedWithMipmaps', 'lowDecodedWithMipmaps', 'matchDownload', 'menuDownload'] as const).every((key) => isPositiveFinite(scenario.budgetsMiB[key]))) {
    return {
      totalFrames: 0, highDecodedMiB: 0, lowDecodedMiB: 0, matchDownloadMiB: 0, menuDownloadMiB: 0,
      feasible: false, exceededBudgets: ['invalid capacity scenario'],
    };
  }
  const totalFrames = scenario.forms * scenario.directions * scenario.framesPerForm;
  const highDecodedMiB = totalFrames * decodedMipBytes(scenario.highFramePixels) / (1024 * 1024);
  const lowDecodedMiB = totalFrames * decodedMipBytes(scenario.lowFramePixels) / (1024 * 1024);
  const matchDownloadMiB = totalFrames * scenario.estimatedPackedBytesPerFrame / (1024 * 1024);
  const menuDownloadMiB = scenario.estimatedMenuBytes / (1024 * 1024);
  const budgets = scenario.budgetsMiB;
  const exceededBudgets: string[] = [];
  if (highDecodedMiB > budgets.highDecodedWithMipmaps) exceededBudgets.push('high decoded texture memory');
  if (lowDecodedMiB > budgets.lowDecodedWithMipmaps) exceededBudgets.push('low decoded texture memory');
  if (matchDownloadMiB > budgets.matchDownload) exceededBudgets.push('match download');
  if (menuDownloadMiB > budgets.menuDownload) exceededBudgets.push('menu download');

  return {
    totalFrames,
    highDecodedMiB,
    lowDecodedMiB,
    matchDownloadMiB,
    menuDownloadMiB,
    feasible: exceededBudgets.length === 0,
    exceededBudgets,
  };
}

function pngDimensions(bytes: Buffer): { width: number; height: number } | null {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 24 || !signature.every((value, index) => bytes[index] === value)) return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

export function validateProofManifest(manifest: ProofManifest, proofDirectory: string): ProofValidation {
  const errors: string[] = [];
  if (!isRecord(manifest)) {
    return {
      errors: ['Manifest must be a JSON object.'],
      contactSheet: { width: 0, height: 0, bytes: 0 },
      capacity: estimateCapacity({} as ProofManifest),
    };
  }
  const contact = isRecord(manifest.contactSheet) ? manifest.contactSheet : null;
  const proofs = Array.isArray(manifest.proofs) ? manifest.proofs : [];
  const scenario = isRecord(manifest.capacityScenario) ? manifest.capacityScenario : null;
  if (manifest.schemaVersion !== 1) errors.push('Manifest schemaVersion must be 1.');
  if (!contact) errors.push('Manifest contactSheet must be an object.');
  if (!scenario) errors.push('Manifest capacityScenario must be an object.');
  if (!Array.isArray(manifest.proofs)) errors.push('Manifest proofs must be an array.');

  const file = contact?.file;
  if (!isSafePngName(file)) errors.push('Contact-sheet file must be a safe PNG basename.');
  const imagePath = isSafePngName(file) ? join(proofDirectory, file) : null;
  let imageBytes: Buffer;
  try {
    if (!imagePath) throw new Error('Unsafe path');
    imageBytes = readFileSync(imagePath);
  } catch {
    imageBytes = Buffer.alloc(0);
    if (isSafePngName(file)) errors.push(`Missing contact sheet: ${file}`);
  }

  const dimensions = pngDimensions(imageBytes);
  if (!dimensions) errors.push('Contact sheet is not a readable PNG.');
  if (contact && (!isPositiveInteger(contact.width) || !isPositiveInteger(contact.height) || !isPositiveInteger(contact.columns) || !isPositiveInteger(contact.rows) || !isPositiveInteger(contact.measuredBytes))) {
    errors.push('Contact-sheet dimensions, grid, and measuredBytes must be positive safe integers.');
  }
  if (dimensions && contact && (dimensions.width !== contact.width || dimensions.height !== contact.height)) {
    errors.push(`Contact-sheet dimensions disagree with the manifest (${dimensions.width}x${dimensions.height}).`);
  }
  if (contact && imageBytes.length !== contact.measuredBytes) errors.push('Contact-sheet measured byte count is stale.');
  if (manifest.status !== 'DRAFT_NON_CERTIFYING') errors.push('Proof status must remain DRAFT_NON_CERTIFYING.');
  if (manifest.rulesetCertification !== 'NONE') errors.push('Proofs cannot certify ruleset or roster coverage.');
  if (contact?.developmentOnly !== true) errors.push('Contact sheet must be marked development-only.');
  if (contact && contact.columns * contact.rows !== proofs.length) errors.push('Proof count must match the contact-sheet grid.');
  for (const [index, proof] of proofs.entries()) {
    if (!isRecord(proof)) {
      errors.push(`Proof ${index} must be an object.`);
      continue;
    }
    if (typeof proof.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(proof.id)) errors.push(`Proof ${index} ID must use lowercase letters, digits, and hyphens.`);
    if (typeof proof.label !== 'string' || proof.label.trim().length === 0 || proof.label.length > 120) errors.push(`Proof ${index} label must be 1-120 characters.`);
    if (!['unit', 'structure', 'resource', 'terrain'].includes(String(proof.kind))) errors.push(`Proof ${index} kind is invalid.`);
    if (!Number.isSafeInteger(proof.panel) || (proof.panel as number) < 0) errors.push(`Proof ${index} panel must be a non-negative safe integer.`);
  }
  const validProofs = proofs.filter(isRecord);
  const panels = validProofs.map((proof) => proof.panel).filter((panel): panel is number => Number.isSafeInteger(panel) && (panel as number) >= 0).sort((a, b) => a - b);
  if (panels.some((panel, index) => panel !== index)) errors.push('Proof panel indexes must be unique and contiguous from zero.');
  if (new Set(validProofs.map((proof) => proof.id)).size !== validProofs.length) errors.push('Proof IDs must be unique.');

  if (scenario) {
    for (const field of ['forms', 'directions', 'framesPerForm', 'highFramePixels', 'lowFramePixels', 'estimatedPackedBytesPerFrame'] as const) {
      if (!isPositiveInteger(scenario[field])) errors.push(`Capacity ${field} must be a positive safe integer.`);
    }
    if (!isNonNegativeInteger(scenario.estimatedMenuBytes)) errors.push('Capacity estimatedMenuBytes must be a non-negative safe integer.');
    if (typeof scenario.label !== 'string' || scenario.label.length === 0 || scenario.label.length > 120) errors.push('Capacity label must be 1-120 characters.');
    if (typeof scenario.estimateBasis !== 'string' || typeof scenario.menuEstimateBasis !== 'string') errors.push('Capacity estimate basis labels must be strings.');
    const budgets = isRecord(scenario.budgetsMiB) ? scenario.budgetsMiB : null;
    if (!budgets) errors.push('Capacity budgetsMiB must be an object.');
    else for (const field of ['highDecodedWithMipmaps', 'lowDecodedWithMipmaps', 'matchDownload', 'menuDownload'] as const) {
      if (!isPositiveFinite(budgets[field])) errors.push(`Capacity budget ${field} must be a positive finite number.`);
    }
  }

  return {
    errors,
    contactSheet: { width: dimensions?.width ?? 0, height: dimensions?.height ?? 0, bytes: imageBytes.length },
    capacity: estimateCapacity(manifest),
  };
}

export function renderProofHtml(manifest: ProofManifest): string {
  const { columns, rows, file } = manifest.contactSheet;
  if (!isSafePngName(file) || !isPositiveInteger(columns) || !isPositiveInteger(rows)) throw new Error('Cannot render an unsafe contact-sheet path or grid.');
  const cards = manifest.proofs.map((proof) => {
    const label = escapeHtml(proof.label);
    const kind = escapeHtml(proof.kind);
    const col = proof.panel % columns;
    const row = Math.floor(proof.panel / columns);
    const x = columns === 1 ? 0 : col * 100 / (columns - 1);
    const y = rows === 1 ? 0 : row * 100 / (rows - 1);
    const imageStyle = `background-image:url('${file}');background-size:${columns * 100}% ${rows * 100}%;background-position:${x}% ${y}%;`;
    const previews = [0.4, 1, 2].map((scale) => `
      <div class="scale-stage"><div class="crop" role="img" aria-label="${label} at ${scale}x" style="${imageStyle}transform:scale(${scale})"></div></div>
      <span>${scale}x</span>`).join('');
    return `<article class="proof-card"><h2>${label}</h2><p>${kind} · proof only</p><div class="scale-row">${previews}</div></article>`;
  }).join('\n');

  const estimate = estimateCapacity(manifest);
  const budgets = manifest.capacityScenario.budgetsMiB;
  const status = estimate.feasible ? 'Within illustrative budgets' : `Illustrative plan exceeds: ${estimate.exceededBudgets.join(', ')}`;
  const safeScenarioLabel = escapeHtml(manifest.capacityScenario.label);
  const safeEstimateBasis = escapeHtml(manifest.capacityScenario.estimateBasis);
  const safeMenuEstimateBasis = escapeHtml(manifest.capacityScenario.menuEstimateBasis);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Swarm Command proof art</title>
<style>
  :root{color-scheme:dark;font:16px/1.45 system-ui,sans-serif;background:#111820;color:#e7edf1}body{margin:0;padding:2rem;max-width:1500px;margin-inline:auto}
  .draft{display:inline-block;padding:.3rem .65rem;border:1px solid #f0b45b;color:#ffd28d;border-radius:999px;font-weight:700;letter-spacing:.04em}
  h1{margin:.8rem 0 .25rem;font-size:clamp(1.7rem,3vw,2.4rem)}.muted{color:#a9b6bf}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:1rem;margin:1.5rem 0}
  .proof-card{padding:1rem;background:#1c2731;border:1px solid #33424d;border-radius:12px}.proof-card h2{margin:0;font-size:1.1rem}.proof-card p{margin:.25rem 0 1rem;color:#9aabb7;text-transform:capitalize}
  .scale-row{display:grid;grid-template-columns:repeat(3,1fr);gap:.5rem;text-align:center;color:#b9c4cb;font-size:.85rem}.scale-stage{height:130px;background:#161d23;border:1px solid #2b3943;border-radius:8px;display:grid;place-items:center;overflow:hidden}
  .crop{width:100px;height:100px;background-repeat:no-repeat;transform-origin:center;image-rendering:auto}.budget{padding:1rem;border-left:4px solid ${estimate.feasible ? '#64c995' : '#e59b53'};background:#1b252e}.budget strong{color:${estimate.feasible ? '#8be0b0' : '#ffc27b'}}
  footer{margin-top:2rem;padding-top:1rem;border-top:1px solid #33424d;color:#9aabb7;font-size:.9rem}
</style></head><body>
  <span class="draft">DRAFT · NON-CERTIFYING</span><h1>Original RTS art direction proof</h1>
  <p class="muted">Contact sheet subjects at 0.4x, 1x, and 2x for silhouette review. These are concepts, not production sprites or a complete roster.</p>
  <section class="grid">${cards}</section>
  <section class="budget"><strong>${escapeHtml(status)}</strong><p>Illustrative stress case only: ${safeScenarioLabel}. ${estimate.totalFrames.toLocaleString()} frames; high ${estimate.highDecodedMiB.toFixed(1)} / ${budgets.highDecodedWithMipmaps} MiB; low ${estimate.lowDecodedMiB.toFixed(1)} / ${budgets.lowDecodedWithMipmaps} MiB; match download ${estimate.matchDownloadMiB.toFixed(1)} / ${budgets.matchDownload} MiB; menu estimate ${estimate.menuDownloadMiB.toFixed(2)} / ${budgets.menuDownload} MiB (${safeMenuEstimateBasis}). Match estimate basis: ${safeEstimateBasis}. Estimates need a frozen catalog and measured V02 packing before production.</p></section>
  <footer>Read-only review page. It has no ECS, simulation, input, or gameplay code. Contact sheet: ${escapeHtml(file)} (${manifest.contactSheet.width}x${manifest.contactSheet.height}, ${manifest.contactSheet.measuredBytes.toLocaleString()} bytes; development-only).</footer>
</body></html>`;
}

function main(): number {
  const proofDirectory = resolve('assets/proof');
  const manifest = JSON.parse(readFileSync(join(proofDirectory, 'manifest.json'), 'utf8')) as ProofManifest;
  const report = validateProofManifest(manifest, proofDirectory);
  const args = process.argv.slice(2);
  console.log(JSON.stringify(report, null, 2));
  if (report.errors.length > 0) {
    console.error('INVALID: proof files or metadata do not match.');
    return 1;
  }
  if (args.includes('--preview')) {
    const output = join(proofDirectory, 'preview.html');
    writeFileSync(output, renderProofHtml(manifest));
    console.log(`Preview written: ${output}`);
  }
  if (!report.capacity.feasible) console.log('CAPACITY WARNING: stress scenario is infeasible; revise the measured full-catalog asset plan before V03-V05.');
  return 0;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/proof-preview.ts')) process.exit(main());
