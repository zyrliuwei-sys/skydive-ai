import { r2FromSettings, StorageManager } from '@/core/storage';
import { getAllConfigs } from '@/modules/config/service';

export async function isStorageConfigured(): Promise<boolean> {
  return Boolean(r2FromSettings(await getAllConfigs()));
}

/** Unconfigured sites can fall back to local storage. A broken binding must fail. */
export async function getStorage(): Promise<StorageManager | null> {
  const provider = r2FromSettings(await getAllConfigs());
  if (!provider) return null;
  const manager = new StorageManager();
  manager.addProvider(provider, true);
  return manager;
}
