<script lang="ts">
  import ErrorNotice from './ErrorNotice.svelte';
  import type { SortDirection, TablePreview } from '#lib/types/index.js';
  import { previewTable } from '#lib/services/tauri.js';
  import { arrangeRows } from '#lib/utils/table.js';
  import { onMount } from 'svelte';

  interface Props {
    path: string;
    onClose: () => void;
    onShowText: () => void;
  }

  let { path, onClose, onShowText }: Props = $props();

  const ROW_HEIGHT = 24;
  const BUFFER_ROWS = 10;

  let preview = $state.raw<TablePreview | null>(null);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let filter = $state('');
  let sortColumn = $state<number | null>(null);
  let sortDirection = $state<SortDirection>('asc');
  let scrollTop = $state(0);
  let viewportHeight = $state(0);
  let overlayEl: HTMLDivElement | undefined = $state(undefined);
  let contentEl: HTMLDivElement | undefined = $state(undefined);
  let filterEl: HTMLInputElement | undefined = $state(undefined);
  let generation = 0;

  const fileName = $derived(path.split('/').pop() ?? path);
  const isText = $derived(/\.(csv|tsv)$/i.test(path));
  const rows = $derived(preview ? arrangeRows(preview.rows, filter, sortColumn, sortDirection) : []);
  // shortcut: only rows are drawn on demand, do the same for columns if very wide tables feel slow
  const start = $derived(Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - BUFFER_ROWS));
  const end = $derived(Math.min(rows.length, Math.ceil((scrollTop + viewportHeight) / ROW_HEIGHT) + BUFFER_ROWS));
  // Fixed widths keep columns still while rows scroll in and out.
  const widths = $derived(
    preview?.columns.map((column, i) => {
      const longest = preview!.rows.slice(0, 200).reduce(
        (max, row) => Math.max(max, row[i]?.length ?? 0),
        column.name.length + (column.kind ? column.kind.length + 1 : 0) + 2,
      );
      return Math.min(Math.max(longest, 4), 40) + 3;
    }) ?? [],
  );
  const rowSummary = $derived.by(() => {
    if (!preview) return '';
    const shown = preview.rows.length.toLocaleString();
    const matches = filter ? `${rows.length.toLocaleString()} matching, ` : '';
    if (!preview.truncated) return `${matches}${shown} rows`;
    const total = preview.total_rows === null ? '' : ` of ${preview.total_rows.toLocaleString()}`;
    return `${matches}first ${shown}${total} rows; sort and filter cover only these`;
  });

  async function load(table?: string) {
    const current = ++generation;
    loading = true;
    error = null;
    try {
      const result = await previewTable(path, table);
      if (current !== generation) return;
      preview = result;
      sortColumn = null;
      filter = '';
      contentEl?.scrollTo(0, 0);
    } catch (err: unknown) {
      if (current !== generation) return;
      error = err instanceof Error ? err.message : String(err);
    } finally {
      if (current === generation) loading = false;
    }
  }

  onMount(() => {
    overlayEl?.focus();
    load();
    return () => { generation++; };
  });

  /** Ascending, then descending, then back to file order. */
  function sortBy(column: number) {
    if (sortColumn !== column) {
      sortColumn = column;
      sortDirection = 'asc';
    } else if (sortDirection === 'asc') {
      sortDirection = 'desc';
    } else {
      sortColumn = null;
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (target === filterEl) {
        filter = '';
        overlayEl?.focus();
      } else {
        onClose();
      }
      return;
    }
    if ((e.key === 'f' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && target !== filterEl)) {
      e.preventDefault();
      e.stopPropagation();
      filterEl?.focus();
      filterEl?.select();
      return;
    }
    if (target.closest('input, select') || e.metaKey || e.ctrlKey || !contentEl) return;
    if (e.key === ' ' && target.closest('button')) return;

    const page = contentEl.clientHeight - 2 * ROW_HEIGHT;
    const moves: Record<string, () => void> = {
      q: onClose,
      Q: onClose,
      ArrowDown: () => contentEl!.scrollBy(0, ROW_HEIGHT),
      ArrowUp: () => contentEl!.scrollBy(0, -ROW_HEIGHT),
      ArrowRight: () => contentEl!.scrollBy(80, 0),
      ArrowLeft: () => contentEl!.scrollBy(-80, 0),
      PageDown: () => contentEl!.scrollBy(0, page),
      ' ': () => contentEl!.scrollBy(0, page),
      PageUp: () => contentEl!.scrollBy(0, -page),
      Home: () => contentEl!.scrollTo(contentEl!.scrollLeft, 0),
      End: () => contentEl!.scrollTo(contentEl!.scrollLeft, contentEl!.scrollHeight),
    };
    if (moves[e.key]) {
      e.preventDefault();
      e.stopPropagation();
      moves[e.key]();
    }
  }
</script>

<div
  class="table-viewer no-select"
  onkeydown={handleKeydown}
  tabindex="0"
  bind:this={overlayEl}
  role="dialog"
  aria-modal="true"
  aria-label={fileName}
>
  <div class="header">
    <span class="filename">{fileName}</span>
    {#if preview && preview.tables.length > 0}
      <select
        value={preview.table}
        onchange={(e) => load(e.currentTarget.value)}
        aria-label="Table"
      >
        {#each preview.tables as name (name)}
          <option value={name}>{name}</option>
        {/each}
      </select>
    {/if}
    <input bind:this={filterEl} bind:value={filter} oninput={() => contentEl?.scrollTo(0, 0)} placeholder="Filter rows" aria-label="Filter rows" spellcheck="false" />
    {#if isText || error}
      <button onclick={onShowText}>View as text</button>
    {/if}
    <span class="summary" aria-live="polite">{loading ? 'Loading...' : error ? '' : rowSummary}</span>
  </div>

  <div
    class="content"
    bind:this={contentEl}
    bind:clientHeight={viewportHeight}
    onscroll={(e) => { scrollTop = e.currentTarget.scrollTop; }}
  >
    {#if error}
      <div class="message"><ErrorNotice {error} context="Could not open table" /></div>
    {:else if preview && preview.columns.length === 0}
      <div class="message">No data in this file</div>
    {:else if preview}
      <table style="width: {widths.reduce((sum, width) => sum + width, 0)}ch" aria-rowcount={rows.length + 1}>
        <colgroup>
          {#each widths as width, i (i)}<col style="width: {width}ch" />{/each}
        </colgroup>
        <thead>
          <tr>
            {#each preview.columns as column, i (i)}
              <th
                scope="col"
                aria-sort={sortColumn !== i ? 'none' : sortDirection === 'asc' ? 'ascending' : 'descending'}
              >
                <button onclick={() => sortBy(i)} title="{column.name} {column.kind}">
                  {column.name}{#if sortColumn === i}{sortDirection === 'asc' ? ' ▲' : ' ▼'}{/if}
                  <span class="kind">{column.kind}</span>
                </button>
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          <tr aria-hidden="true" style="height: {start * ROW_HEIGHT}px"></tr>
          {#each rows.slice(start, end) as row, i (start + i)}
            <tr aria-rowindex={start + i + 2} style="height: {ROW_HEIGHT}px">
              {#each preview.columns as _, c (c)}
                <td class={{ null: row[c] === null }} title={row[c]}>{row[c] === null ? 'NULL' : row[c]}</td>
              {/each}
            </tr>
          {/each}
          <tr aria-hidden="true" style="height: {Math.max(0, rows.length - end) * ROW_HEIGHT}px"></tr>
        </tbody>
      </table>
    {/if}
  </div>
</div>

<style>
  .table-viewer {
    position: fixed;
    inset: 0;
    z-index: 200;
    display: flex;
    flex-direction: column;
    background: var(--bg-primary);
    color: var(--text-primary);
    outline: none;
  }

  .header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    padding: 8px 16px;
    background: var(--bg-header);
    border-bottom: 1px solid var(--border-subtle);
  }

  .filename { font-weight: 600; }

  .header select,
  .header input,
  .header button {
    max-width: 260px;
    padding: 4px 8px;
    border: 1px solid var(--border-subtle);
    border-radius: 4px;
    background: var(--bg-surface);
    color: var(--text-primary);
    font: inherit;
    font-size: 12px;
  }

  .summary {
    margin-left: auto;
    font-size: 12px;
    color: var(--text-secondary);
  }

  .content {
    flex: 1 1 0;
    overflow: auto;
    user-select: text;
    -webkit-user-select: text;
  }

  .message { padding: 16px; color: var(--text-secondary); }

  table {
    table-layout: fixed;
    border-collapse: separate;
    border-spacing: 0;
    font-family: 'Menlo', 'Consolas', 'Courier New', monospace;
    font-size: 12px;
  }

  th,
  td {
    box-sizing: border-box;
    height: inherit;
    padding: 0 1ch;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: left;
    border-right: 1px solid var(--border-subtle);
    border-bottom: 1px solid var(--border-subtle);
  }

  th {
    position: sticky;
    top: 0;
    padding: 0;
    background: var(--bg-header);
  }

  th button {
    width: 100%;
    padding: 5px 1ch;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    text-align: left;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .kind { font-weight: 400; color: var(--text-secondary); }
  .null { color: var(--text-secondary); font-style: italic; }
</style>
