import type { JsonLoader } from './tiled';

export interface CampaignLevel {
  title: string;
  mapUrl: string;
}

/** Reads the list of levels, which lets new ones be added without touching the code. */
export async function loadCampaign(url: string, loadJson: JsonLoader): Promise<CampaignLevel[]> {
  const json = (await loadJson(url)) as { levels?: unknown } | null;
  const levels = json?.levels;
  if (!Array.isArray(levels) || levels.length === 0) {
    throw new Error(`${url} must list at least one level`);
  }
  const directory = url.slice(0, url.lastIndexOf('/') + 1);
  return levels.map((level: { title?: unknown; map?: unknown } | null) => {
    if (typeof level?.title !== 'string' || typeof level.map !== 'string') {
      throw new Error(`Every level in ${url} needs a "title" and a "map"`);
    }
    return { title: level.title, mapUrl: directory + level.map };
  });
}
