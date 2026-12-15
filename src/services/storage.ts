import { openDB, deleteDB } from "idb";
const name = "geoschema-v1";
const open = () =>
  openDB(name, 1, {
    upgrade(db) {
      db.createObjectStore("data");
    },
  });
export async function read<T>(key: string): Promise<T | undefined> {
  const db = await open();
  try {
    return await db.get("data", key);
  } finally {
    db.close();
  }
}
export async function save(values: Record<string, unknown>) {
  const db = await open();
  try {
    const tx = db.transaction("data", "readwrite");
    for (const [k, v] of Object.entries(values)) tx.store.put(v, k);
    await tx.done;
  } finally {
    db.close();
  }
}
export async function clear() {
  await deleteDB(name);
  if ("caches" in window)
    for (const k of await caches.keys())
      if (k.startsWith("geoschema-")) await caches.delete(k);
}
