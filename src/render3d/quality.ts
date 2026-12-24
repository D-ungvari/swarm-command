/** The saved graphics setting. Kept apart from the renderer so that the menu does not have to load Three.js. */
export type QualityLevel = 'low' | 'medium' | 'high' | 'ultra';
export type QualitySetting = QualityLevel | 'auto';

const STORAGE_KEY = 'swarm-quality';

export function getQualitySetting(): QualitySetting {
  const fromUrl = new URLSearchParams(location.search).get('quality');
  const value = fromUrl ?? localStorage.getItem(STORAGE_KEY);
  return value === 'low' || value === 'medium' || value === 'high' || value === 'ultra' ? value : 'auto';
}

export function setQualitySetting(setting: QualitySetting): void { localStorage.setItem(STORAGE_KEY, setting); }
