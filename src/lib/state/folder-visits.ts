const KEY = 'folder-visits';
const MAX_FOLDERS = 200;
const DAY = 86_400_000;

type Visits = Record<string, { count: number; last: number }>;

function read(): Visits {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

function write(visits: Visits) {
  try {
    localStorage.setItem(KEY, JSON.stringify(visits));
  } catch {
    // Suggestions are optional; never let them break navigation.
  }
}

/** Often and recently used folders first. */
function ranked(visits: Visits, now: number): string[] {
  const score = ({ count, last }: Visits[string]) => count / (1 + (now - last) / DAY);
  return Object.keys(visits).sort((a, b) => score(visits[b]) - score(visits[a]));
}

/** Local folders the user opened, for suggestions in the command palette. */
export const folderVisits = {
  record(path: string, now = Date.now()) {
    const visits = read();
    visits[path] = { count: (visits[path]?.count ?? 0) + 1, last: now };
    for (const old of ranked(visits, now).slice(MAX_FOLDERS)) delete visits[old];
    write(visits);
  },
  forget(path: string) {
    const visits = read();
    delete visits[path];
    write(visits);
  },
  list(now = Date.now()): string[] {
    return ranked(read(), now);
  },
};
