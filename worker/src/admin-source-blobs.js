let bundled = {};

export function installAdminSourceBlobs(blobs) {
  bundled = blobs;
}

export function bundledAdminSource(path, entry) {
  if (entry?.type !== 'file' || entry.path !== path || !/^[0-9a-f]{40}$/.test(entry.sha)) return null;
  const content = bundled[entry.sha];
  return typeof content === 'string' ? { ok: true, path, sha: entry.sha, content } : null;
}
