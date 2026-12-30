import { getPlatformProxy, unstable_readConfig } from 'wrangler';

/** Use the Worker's DB from Node without falling back to local SQLite. */
export async function connectDevD1() {
  const configPath = 'wrangler.jsonc';
  const config = unstable_readConfig({ config: configPath });
  const db = config.d1_databases.find(
    (entry: { binding: string }) => entry.binding === 'DB'
  );
  if (
    !db?.remote ||
    !db.database_id ||
    (db.preview_database_id && db.preview_database_id !== db.database_id)
  ) {
    throw new Error(
      'Set remote: true on the DB binding in wrangler.jsonc and use the same D1 database ID for development and production.'
    );
  }

  const proxy = await getPlatformProxy({
    configPath,
    envFiles: [],
    persist: false,
  });
  import.meta.hot?.dispose(() => proxy.dispose());
  console.info(`[D1] Using remote database ${db.database_name}`);
  return { DB: proxy.env.DB };
}
