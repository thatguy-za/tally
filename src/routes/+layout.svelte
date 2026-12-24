<script>
  import '../app.css';
  import { page } from '$app/stores';
  import { onNavigate } from '$app/navigation';
  import Icon from '$lib/components/Icon.svelte';
  import Toaster from '$lib/components/Toaster.svelte';
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
  import LoadingBar from '$lib/components/LoadingBar.svelte';
  import UserMenu from '$lib/components/UserMenu.svelte';
  import AccountSwitcher from '$lib/components/AccountSwitcher.svelte';
  import OnboardingOverlay from '$lib/components/OnboardingOverlay.svelte';
  import { initTheme } from '$lib/theme.svelte.js';
  import { initPrivacy } from '$lib/privacy.svelte.js';
  import { toast, toasts, dismiss } from '$lib/toast.svelte.js';
  import { dev } from '$app/environment';
  import { peekStash } from '$lib/share-stash.js';
  import InstallHint from '$lib/components/InstallHint.svelte';
  import { splashScreens } from '$lib/splash.js';
  let { data, children } = $props();

  // the household view is only Insights and Transactions: budgets, categories
  // and Ask Tori are each about one real account
  let nav = $derived(
    data.view === 'household'
      ? [
          { href: '/insights', label: 'Insights', icon: 'reports' },
          { href: '/transactions', label: 'Transactions', icon: 'transactions' }
        ]
      : [
          { href: '/insights', label: 'Insights', icon: 'reports' },
          { href: '/transactions', label: 'Transactions', icon: 'transactions' },
          { href: '/budgets', label: 'Budgets', icon: 'budgets' },
          { href: '/categories', label: 'Categories', icon: 'tag' },
          ...(data.aiAvailable ? [{ href: '/chat', label: 'Ask Tori', icon: 'sparkle' }] : [])
        ]
  );

  let current = $derived($page.url.pathname);

  // the full nav list only needs its own dropdown on mobile, where the
  // header row is too narrow for labelled links — see the hamburger below
  let mobileNavOpen = $state(false);

  // during init, not in an effect, so the server's first render is already
  // masked when the preference is on
  // svelte-ignore state_referenced_locally -- the initial value is exactly what is wanted
  initPrivacy(data.hideNumbers);

  $effect(() => {
    initTheme();
  });

  // Offered once per update, never nagging: the new worker has already taken
  // over (it skips waiting), so this is only a nudge to load the matching page
  // code. A worker that keeps reinstalling — a deploy still rolling out, or a
  // proxy serving an old copy of the worker to some requests — must not turn
  // that nudge into a toast that comes back after every reload, so another is
  // held back for a while after one has been shown. Dev restarts constantly
  // and each restart is a "new version", which is just noise there.
  const UPDATE_PROMPT_KEY = 'tally:update-prompted-at';
  const UPDATE_PROMPT_COOLDOWN_MS = 10 * 60 * 1000;
  function promptForUpdate() {
    if (dev || toasts.some((t) => t.type === 'update')) return;
    try {
      const last = Number(localStorage.getItem(UPDATE_PROMPT_KEY)) || 0;
      if (Date.now() - last < UPDATE_PROMPT_COOLDOWN_MS) return;
      localStorage.setItem(UPDATE_PROMPT_KEY, String(Date.now()));
    } catch {
      /* storage blocked — fall through and prompt */
    }
    const id = toast('A new version is ready — tap to refresh.', {
      type: 'update',
      duration: 0,
      dismissible: true,
      onClick: () => {
        dismiss(id);
        location.reload();
      }
    });
  }

  // The service worker only caches its own static assets (see
  // src/service-worker.js) — never pages or data — so registering it is
  // purely about instant asset loads and a branded offline fallback, with
  // no risk of one user on a shared device ever seeing another's cached page.
  $effect(() => {
    if (!('serviceWorker' in navigator)) return;
    // a shared statement nobody picked up (e.g. signed out at the time) is
    // financial data in browser storage — peeking drops it once it has expired
    peekStash().catch(() => {});
    // in dev the worker is served as an ES module; the production build
    // bundles it into a classic script
    navigator.serviceWorker.register('/service-worker.js', { type: dev ? 'module' : 'classic' }).then((reg) => {
      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        installing?.addEventListener('statechange', () => {
          // a controller already existing means this is an update, not the
          // very first install — nothing to announce the first time around
          if (installing.state === 'installed' && navigator.serviceWorker.controller) promptForUpdate();
        });
      });
    });
  });

  onNavigate((navigation) => {
    mobileNavOpen = false;
    if (!document.startViewTransition) return;
    return new Promise((resolve) => {
      document.startViewTransition(async () => {
        resolve();
        await navigation.complete;
      });
    });
  });

  function onMobileNavKey(e) {
    if (e.key === 'Escape') mobileNavOpen = false;
  }
</script>

<svelte:window onkeydown={onMobileNavKey} />

<svelte:head>
  <!-- launch images, so an installed iOS app doesn't flash white on start -->
  {#each splashScreens() as s (s.file + s.media)}
    <link rel="apple-touch-startup-image" href={s.file} media={s.media} />
  {/each}
</svelte:head>

<LoadingBar />
<Toaster />
<ConfirmDialog />
{#if data.onboarding}
  <OnboardingOverlay onboarding={data.onboarding} />
{/if}

{#if data.user}
  <div class="shell flex min-h-full flex-col">
    <header class="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--paper)]/85 backdrop-blur-md">
      <div class="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
        <button
          type="button"
          class="grid h-8 w-8 shrink-0 place-items-center rounded-[var(--radius-sm)] text-[var(--ink-soft)] transition-colors hover:bg-[var(--paper-sunk)] sm:hidden"
          aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileNavOpen}
          onclick={() => (mobileNavOpen = !mobileNavOpen)}
        >
          <Icon name={mobileNavOpen ? 'x' : 'menu'} size={19} />
        </button>

        <a href="/insights" class="flex shrink-0 items-center gap-2.5">
          <img src="/icon.svg" alt="" class="h-8 w-8" />
          <span class="text-[17px] font-medium tracking-tight" style="font-family:var(--font-display)">Tally</span>
        </a>

        <nav class="ml-1 hidden flex-1 items-center gap-0.5 overflow-x-auto sm:ml-2 sm:flex">
          {#each nav as item}
            {@const active = current.startsWith(item.href)}
            <a
              href={item.href}
              aria-label={item.label}
              class="group flex items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-sm)] px-2.5 py-2 text-[13px] font-medium transition-colors sm:py-1.5
                {active ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)] hover:text-[var(--ink-soft)]'}"
              style={active ? 'background:var(--paper-sunk)' : ''}
            >
              <Icon name={item.icon} size={15} stroke={active ? 2 : 1.75} class={active ? 'text-[var(--accent)]' : ''} />
              <span class="hidden sm:inline">{item.label}</span>
            </a>
          {/each}
        </nav>

        <div class="flex-1 sm:hidden"></div>

        {#if data.accounts}
          <div class="hidden sm:block">
            <AccountSwitcher accounts={data.accounts} accountId={data.accountId} household={data.household} view={data.view} />
          </div>
        {/if}

        <UserMenu user={data.user} wrapped={data.wrapped} />
      </div>

      {#if mobileNavOpen}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class="fixed inset-0 z-30 bg-black/40 sm:hidden"
          onclick={() => (mobileNavOpen = false)}
        ></div>
        <nav
          class="menu-pop absolute left-0 top-full z-40 w-[67%] max-h-[calc(100dvh-4rem)] overflow-y-auto rounded-br-[var(--radius)] border-b border-r border-[var(--border)] bg-[var(--surface-raised)] px-4 py-2 shadow-[var(--shadow-lg)] sm:hidden"
          style="transform-origin:top left"
        >
          {#each nav as item}
            {@const active = current.startsWith(item.href)}
            <a
              href={item.href}
              class="flex items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2.5 text-[14px] font-medium transition-colors
                {active ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)] hover:text-[var(--ink-soft)]'}"
              style={active ? 'background:var(--paper-sunk)' : ''}
            >
              <Icon name={item.icon} size={16} stroke={active ? 2 : 1.75} class={active ? 'text-[var(--accent)]' : ''} />
              {item.label}
            </a>
          {/each}
          {#if data.accounts}
            <div class="my-1 border-t border-[var(--border)]"></div>
            <AccountSwitcher
              accounts={data.accounts}
              accountId={data.accountId}
              household={data.household}
              view={data.view}
              variant="inline"
              onSwitched={() => (mobileNavOpen = false)}
            />
          {/if}
        </nav>
      {/if}
    </header>

    <InstallHint />

    {#if data.wrapped && current === '/insights'}
      <div class="mx-auto w-full max-w-5xl px-4 pt-4">
        <a href="/wrapped" class="flex items-center justify-between gap-3 rounded-[var(--radius)] px-4 py-3 text-white"
          style="background:linear-gradient(110deg, #0f3d2e, #2b1a4a)">
          <span class="flex items-center gap-2.5">
            <Icon name="sparkle" size={16} />
            <span><b>Your {data.wrapped} Wrapped is ready.</b> <span class="hidden text-white/75 sm:inline">A look back at your year, until 31 December.</span></span>
          </span>
          <Icon name="arrowRight" size={16} class="shrink-0" />
        </a>
      </div>
    {/if}

    <main class="mx-auto w-full max-w-5xl flex-1 px-4 py-9">
      {@render children()}
    </main>

    <footer class="mx-auto w-full max-w-5xl px-4 py-6 text-[11px] text-[var(--ink-faint)]">
      Tally · self-hosted budgeting · v{__APP_VERSION__}
    </footer>
  </div>
{:else}
  <div class="shell flex min-h-full items-center justify-center p-4">
    {@render children()}
  </div>
{/if}
