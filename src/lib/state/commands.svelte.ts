export interface Command {
  id: string;
  label: string;
  /** Secondary text, such as a folder's path. Also searched. */
  detail?: string;
  shortcut?: string;
  category: 'File' | 'Navigation' | 'Panel' | 'Terminal' | 'Connection' | 'S3' | 'Search' | 'Display' | 'Folder';
  execute: () => void;
  enabled?: () => boolean;
}

export const commandRegistry: Command[] = $state([]);
