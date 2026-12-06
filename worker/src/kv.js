export async function readKvJsonBatch(namespace, keyNames) {
  if (!namespace?.get || keyNames.length === 0) return [];

  try {
    const bulkValues = await namespace.get(keyNames, { type: 'json' });
    if (bulkValues && typeof bulkValues.get === 'function') {
      return keyNames.map((keyName) => bulkValues.get(keyName) ?? null);
    }
  } catch {
    // Local and legacy KV adapters may only accept one key at a time.
  }

  const values = [];
  for (const keyName of keyNames) {
    values.push(await namespace.get(keyName, { type: 'json' }));
  }
  return values;
}
