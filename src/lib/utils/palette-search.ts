interface PaletteItem {
  label: string;
  detail?: string;
}

const MAX_FOLDERS = 20;

/** 0 = label starts with the query, 1 = a word in it does, 2 = label contains it, 3 = only the path does. */
function rank(item: PaletteItem, query: string): number {
  const label = item.label.toLowerCase();
  if (label.startsWith(query)) return 0;
  const at = label.indexOf(query);
  if (at > 0) return label.split(/[\s._-]+/).some((word) => word.startsWith(query)) ? 1 : 2;
  return item.detail?.toLowerCase().includes(query) ? 3 : -1;
}

/** Commands and folders matching the query, best first. Folders need a query. */
export function searchPalette<T extends PaletteItem>(commands: T[], folders: T[], text: string): T[] {
  const query = text.trim().toLowerCase();
  if (!query) return commands;
  const matches = (items: T[]) => items
    .map((item) => ({ item, rank: rank(item, query) }))
    .filter((match) => match.rank >= 0)
    .sort((a, b) => a.rank - b.rank);
  return [...matches(commands), ...matches(folders).slice(0, MAX_FOLDERS)]
    .sort((a, b) => a.rank - b.rank)
    .map((match) => match.item);
}
