<script lang="ts">
  import type { ArchiveOptions } from '#lib/types/index.js';
  import { archiveFileName } from '#lib/utils/archive.js';
  import { revealSecret } from '#lib/utils/reveal-secret.js';
  import { onMount } from 'svelte';

  interface Props {
    fileName: string;
    /** Returns a message to show, or null when the dialog is done. */
    onSubmit: (options: ArchiveOptions) => Promise<string | null>;
    onCancel: () => void;
  }

  let { fileName, onSubmit, onCancel }: Props = $props();

  // svelte-ignore state_referenced_locally
  let name = $state(fileName);
  let level = $state(5);
  let password = $state('');
  let repeated = $state('');
  let message = $state('');
  let busy = $state(false);
  let nameEl: HTMLInputElement | undefined = $state(undefined);

  // The file name is the only place the format is kept, so the two cannot disagree.
  const format = $derived(archiveFileName(name).endsWith('.7z') ? '7z' : 'zip');

  onMount(() => {
    nameEl?.focus();
    nameEl?.setSelectionRange(0, name.lastIndexOf('.'));
  });

  function setFormat(next: string) {
    name = archiveFileName(name).replace(/\.(zip|7z)$/, `.${next}`);
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    if (!name.trim() || name.includes('/')) {
      message = 'Enter a file name without "/".';
    } else if (password !== repeated) {
      message = 'The passwords do not match.';
    } else if (format === 'zip' && !/^[ -~]*$/.test(password)) {
      message = 'Zip passwords can use only unaccented letters, digits and symbols. Use 7z for others.';
    } else {
      busy = true;
      message = (await onSubmit({ fileName: name, level, password: password || undefined })) ?? '';
      busy = false;
    }
  }

  function handleKeydown(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      onCancel();
    }
  }
</script>

<div
  class="dialog-overlay no-select"
  role="dialog"
  aria-modal="true"
  aria-label="Create archive"
  tabindex="-1"
  onkeydown={handleKeydown}
>
  <div class="dialog-box">
    <div class="dialog-title">Create Archive</div>
    <form class="dialog-body" onsubmit={submit}>
      <label>Name
        <input class="dialog-input" bind:value={name} bind:this={nameEl} spellcheck="false" autocomplete="off" />
      </label>
      <div class="row">
        <label>Format
          <select class="dialog-input" value={format} onchange={(e) => setFormat(e.currentTarget.value)}>
            <option value="zip">zip</option>
            <option value="7z">7z</option>
          </select>
        </label>
        <label>Compression
          <select class="dialog-input" bind:value={level}>
            <option value={0}>Store (none)</option>
            <option value={1}>Fast</option>
            <option value={5}>Normal</option>
            <option value={9}>Maximum</option>
          </select>
        </label>
      </div>
      <label>Password (optional)
        <input type="password" {@attach revealSecret()} class="dialog-input" bind:value={password} autocomplete="new-password" />
      </label>
      {#if password}
        <label>Repeat password
          <input type="password" {@attach revealSecret()} class="dialog-input" bind:value={repeated} autocomplete="new-password" />
        </label>
        <p class="hint">
          {format === 'zip'
            ? 'File names stay visible in a zip. Choose 7z to hide them.'
            : 'File names are hidden too.'}
          A forgotten password cannot be recovered.
        </p>
      {/if}
      {#if message}<p class="error" role="alert">{message}</p>{/if}
      <div class="dialog-buttons">
        <button type="submit" class="dialog-btn primary" disabled={busy}>Create</button>
        <button type="button" class="dialog-btn" onclick={onCancel}>Cancel</button>
      </div>
    </form>
  </div>
</div>

<style>
  .dialog-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
    z-index: 100;
  }

  .dialog-box {
    background: var(--dialog-bg);
    border: 1px solid var(--dialog-border);
    border-radius: var(--radius-lg);
    width: 60ch;
    max-width: 90vw;
    box-shadow: var(--shadow-dialog);
    overflow: hidden;
  }

  .dialog-title {
    background: transparent;
    color: var(--dialog-title-text);
    text-align: center;
    padding: 12px 16px;
    font-weight: 600;
    font-size: 14px;
    border-bottom: 1px solid var(--dialog-border);
  }

  .dialog-body {
    padding: 20px 24px;
  }

  .dialog-input {
    width: 100%;
    background: var(--bg-primary);
    color: var(--text-primary);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm);
    padding: 10px 12px;
    font-family: inherit;
    font-size: 14px;
  }

  label {
    display: block;
    margin-bottom: 12px;
    font-size: 13px;
    color: var(--text-secondary);
  }

  label .dialog-input { margin-top: 4px; }

  .row { display: flex; gap: 12px; }
  .row label { flex: 1; }

  .hint { margin: 0 0 12px; font-size: 12px; color: var(--text-secondary); }
  .error { margin: 0 0 12px; font-size: 13px; color: var(--error-color); }

  .dialog-btn:disabled { opacity: 0.5; cursor: default; }

  .dialog-input:focus {
    border-color: var(--border-active);
    box-shadow: 0 0 0 1px rgba(110,168,254,0.3);
  }

  .dialog-buttons {
    display: flex;
    justify-content: center;
    gap: 10px;
  }

  .dialog-btn {
    padding: 8px 24px;
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm);
    background: var(--bg-surface);
    color: var(--text-primary);
    cursor: pointer;
    font-size: 13px;
    transition: background var(--transition-fast), border-color var(--transition-fast);
  }

  .dialog-btn:hover {
    background: var(--bg-hover);
    border-color: var(--text-accent);
  }

  .dialog-btn.primary {
    background: rgba(110,168,254,0.2);
    border-color: var(--border-active);
    color: var(--text-accent);
  }

  .dialog-btn.primary:hover {
    background: rgba(110,168,254,0.3);
  }
</style>
