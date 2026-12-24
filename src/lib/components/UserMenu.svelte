<script>
  import { page } from '$app/stores';
  import Icon from './Icon.svelte';
  import { theme, toggleTheme } from '$lib/theme.svelte.js';
  import { privacy, toggleHideNumbers } from '$lib/privacy.svelte.js';
  /** @type {{ user: { username: string, is_admin: number }, wrapped?: number|null }} */
  let { user, wrapped = null } = $props();

  let open = $state(false);
  let root = $state(null);

  function onWindow(e) {
    if (open && root && !root.contains(e.target)) open = false;
  }
  function onKey(e) {
    if (e.key === 'Escape') open = false;
  }

  let current = $derived($page.url.pathname);
  let effectiveDark = $derived(
    theme.value === 'dark' ||
      (theme.value === 'system' &&
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches)
  );
</script>

<svelte:window onclick={onWindow} onkeydown={onKey} />

<div class="relative" bind:this={root}>
  <button
    onclick={() => (open = !open)}
    class="flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2 py-1.5 text-[13px] text-[var(--ink-soft)] transition-colors hover:bg-[var(--paper-sunk)]"
    aria-haspopup="menu"
    aria-expanded={open}
  >
    <span class="grid h-6 w-6 place-items-center rounded-full text-[11px] font-semibold"
      style="background:var(--accent-wash);color:var(--accent-strong)">
      {user.username[0]?.toUpperCase() ?? '?'}
    </span>
    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8"
      stroke-linecap="round" class="text-[var(--ink-faint)] transition-transform {open ? 'rotate-180' : ''}">
      <path d="M4 6l4 4 4-4" />
    </svg>
  </button>

  {#if open}
    <div
      class="menu-pop absolute right-0 z-40 mt-1.5 w-56 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-raised)] py-1 shadow-[var(--shadow-lg)]"
      role="menu"
    >
      <p class="truncate px-3 py-1.5 text-[11px] text-[var(--ink-faint)]">{user.username}</p>
      {#if wrapped}
        <a
          href="/wrapped"
          role="menuitem"
          onclick={() => (open = false)}
          class="flex items-center gap-2.5 px-3 py-2 text-[13px] text-[var(--ink-soft)] transition-colors hover:bg-[var(--paper-sunk)]"
        >
          <Icon name="calendar" size={15} class="text-[var(--ink-faint)]" /> {wrapped} Wrapped
        </a>
      {/if}
      <a
        href="/settings"
        role="menuitem"
        onclick={() => (open = false)}
        class="flex items-center gap-2.5 px-3 py-2 text-[13px] transition-colors hover:bg-[var(--paper-sunk)]
          {current === '/settings' ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)]'}"
      >
        <Icon name="settings" size={15} class="text-[var(--ink-faint)]" /> Settings
      </a>
      {#if user.is_admin}
        <a
          href="/settings/server"
          role="menuitem"
          onclick={() => (open = false)}
          class="flex items-center gap-2.5 px-3 py-2 text-[13px] transition-colors hover:bg-[var(--paper-sunk)]
            {current.startsWith('/settings/server') ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)]'}"
        >
          <Icon name="sparkle" size={15} class="text-[var(--ink-faint)]" /> Server settings
        </a>
      {/if}
      <div class="my-1 border-t border-[var(--border)]"></div>
      <button
        type="button"
        role="menuitem"
        onclick={toggleHideNumbers}
        class="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] text-[var(--ink-soft)] transition-colors hover:bg-[var(--paper-sunk)]"
      >
        <Icon name={privacy.hideNumbers ? 'eye' : 'eyeOff'} size={15} class="text-[var(--ink-faint)]" />
        {privacy.hideNumbers ? 'Show numbers' : 'Hide numbers'}
      </button>
      <button
        type="button"
        role="menuitem"
        onclick={toggleTheme}
        class="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] text-[var(--ink-soft)] transition-colors hover:bg-[var(--paper-sunk)]"
      >
        <Icon name={effectiveDark ? 'sun' : 'moon'} size={15} class="text-[var(--ink-faint)]" />
        {effectiveDark ? 'Light mode' : 'Dark mode'}
      </button>
      <div class="my-1 border-t border-[var(--border)]"></div>
      <form method="POST" action="/logout">
        <button
          role="menuitem"
          class="flex w-full items-center gap-2.5 px-3 py-2 text-left text-[13px] text-[var(--ink-soft)] transition-colors hover:bg-[var(--paper-sunk)]"
        >
          <Icon name="logout" size={15} class="text-[var(--ink-faint)]" /> Sign out
        </button>
      </form>
    </div>
  {/if}
</div>
