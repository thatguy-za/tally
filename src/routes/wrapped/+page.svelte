<script>
  import { goto } from '$app/navigation';
  import { formatMoney } from '$lib/privacy.svelte.js';
  import { formatMonth } from '$lib/currency.js';
  import { shortDate } from '$lib/dates.js';
  import { toast } from '$lib/toast.svelte.js';
  import { summaryRows, wrappedJpeg, saveJpeg } from '$lib/wrapped-image.js';
  import Icon from '$lib/components/Icon.svelte';
  import MerchantLogo from '$lib/components/MerchantLogo.svelte';

  let { data } = $props();

  let w = $derived({
    ...data.wrapped,
    months: data.wrapped.months && {
      most: { ...data.wrapped.months.most, label: formatMonth(data.wrapped.months.most.ym) },
      least: { ...data.wrapped.months.least, label: formatMonth(data.wrapped.months.least.ym) }
    }
  });
  const money = (v) => formatMoney(v, data.currency);
  const times = (n) => `${n} time${n === 1 ? '' : 's'}`;

  // a slide with nothing to say is left out
  let slides = $derived(
    [
      ['intro', '#0f3d2e', '#14532d'],
      ['flow', '#1e1b4b', '#3730a3'],
      ['kept', '#064e3b', '#0f766e'],
      w.categories.length && ['categories', '#4a1d3f', '#9d174d'],
      ['merchant', '#431407', '#9a3412'],
      w.months && ['months', '#172554', '#1d4ed8'],
      w.budgets && ['budgets', '#3b0764', '#6b21a8'],
      w.household && ['household', '#083344', '#0e7490'],
      ['summary', '#0f3d2e', '#2b1a4a']
    ].filter(Boolean)
  );

  let index = $state(0);
  let slide = $derived(slides[index]);
  const step = (by) => (index = Math.min(slides.length - 1, Math.max(0, index + by)));
  const close = () => goto('/insights');

  function onKey(e) {
    if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'Escape') close();
  }

  let startX = null;
  function onTouchEnd(e) {
    if (startX == null) return;
    const moved = e.changedTouches[0].clientX - startX;
    if (Math.abs(moved) > 50) step(moved < 0 ? 1 : -1);
    startX = null;
  }

  let saving = $state(false);
  async function save() {
    saving = true;
    try {
      await saveJpeg(await wrappedJpeg(w, money), `tally-wrapped-${w.year}.jpg`);
    } catch {
      toast('Couldn’t save the image — try a screenshot instead.', { type: 'info' });
    } finally {
      saving = false;
    }
  }
</script>

<svelte:head><title>Wrapped {data.wrapped.year} · Tally</title></svelte:head>
<svelte:window onkeydown={onKey} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="fixed inset-0 z-[60] flex flex-col overflow-hidden text-white"
  style="background:linear-gradient(160deg, {slide[1]}, {slide[2]})"
  ontouchstart={(e) => (startX = e.touches[0].clientX)} ontouchend={onTouchEnd}>
  <div class="mx-auto flex h-full w-full max-w-md flex-col px-5"
    style="padding-top:calc(1rem + env(safe-area-inset-top));padding-bottom:calc(1rem + env(safe-area-inset-bottom))">
    <div class="flex gap-1" aria-hidden="true">
      {#each slides as s, i (s[0])}
        <span class="h-1 flex-1 rounded-full {i <= index ? 'bg-white' : 'bg-white/30'}"></span>
      {/each}
    </div>
    <div class="mt-3 flex items-center justify-between text-[12px] uppercase tracking-widest text-white/70">
      <span>Tally Wrapped {w.year}</span>
      <button type="button" class="-mr-2 grid h-9 w-9 place-items-center rounded-full hover:bg-white/10" aria-label="Close" onclick={close}>
        <Icon name="x" size={18} />
      </button>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto" aria-live="polite">
      {#key slide[0]}
        <div class="rise flex min-h-full flex-col justify-center gap-5 py-6" style="font-family:var(--font-ui)">
          {#if slide[0] === 'intro'}
            <h1 class="text-6xl leading-tight" style="font-family:var(--font-display)">Your {w.year},<br />in money.</h1>
            <p class="text-lg text-white/80">{w.totals.payments} payments, across all your accounts. Let’s look back.</p>
          {:else if slide[0] === 'flow'}
            <p class="text-lg text-white/80">This year you brought in</p>
            <p class="big">{money(w.totals.in)}</p>
            <p class="text-lg text-white/80">and spent</p>
            <p class="big">{money(w.totals.out)}</p>
          {:else if slide[0] === 'kept'}
            <p class="text-lg text-white/80">{w.totals.kept >= 0 ? 'That leaves you ahead by' : 'You spent more than came in, by'}</p>
            <p class="big">{money(Math.abs(w.totals.kept))}</p>
            {#if w.totals.saved > 0}
              <p class="text-lg text-white/80">and you put <b class="text-white">{money(w.totals.saved)}</b> into savings.</p>
            {/if}
          {:else if slide[0] === 'categories'}
            <h2 class="title">Where it went</h2>
            <ol class="space-y-4">
              {#each w.categories as c, i (c.name)}
                <li>
                  <div class="flex items-baseline justify-between gap-3">
                    <span class="min-w-0 truncate text-lg font-semibold">{i + 1}. {c.name}</span>
                    <span class="tnum shrink-0">{money(c.total)}</span>
                  </div>
                  <div class="mt-1.5 h-2 rounded-full bg-white/20">
                    <div class="h-full rounded-full bg-white" style="width:{Math.round(c.share * 100)}%"></div>
                  </div>
                </li>
              {/each}
            </ol>
          {:else if slide[0] === 'merchant'}
            {#if w.merchant}
              <p class="text-lg text-white/80">Your favourite stop</p>
              <div class="flex items-center gap-3">
                <MerchantLogo domain={w.merchant.domain} color="#ffffff" size={48} />
                <p class="min-w-0 break-words text-3xl" style="font-family:var(--font-display)">{w.merchant.name}</p>
              </div>
              <p class="text-lg text-white/80">{times(w.merchant.visits)}, {money(w.merchant.total)} in all.</p>
              <hr class="border-white/20" />
            {/if}
            <p class="text-lg text-white/80">Your biggest one-off</p>
            <p class="big">{money(w.biggest.amount)}</p>
            <p class="break-words text-lg text-white/80">{w.biggest.description}, {shortDate(w.biggest.date, data.dateFormat)}</p>
          {:else if slide[0] === 'months'}
            <p class="text-lg text-white/80">Your most expensive month was</p>
            <p class="title">{w.months.most.label}</p>
            <p class="big">{money(w.months.most.total)}</p>
            <hr class="border-white/20" />
            <p class="text-lg text-white/80">The quietest was <b class="text-white">{w.months.least.label}</b>, at {money(w.months.least.total)}.</p>
          {:else if slide[0] === 'budgets'}
            <p class="text-lg text-white/80">You stayed within budget</p>
            <p class="big">{w.budgets.within} of {w.budgets.checks}</p>
            <p class="text-lg text-white/80">times, counting each budget each month.</p>
            {#if w.budgets.best}
              <p class="text-lg text-white/80">Your steadiest was <b class="text-white">{w.budgets.best.name}</b>: {w.budgets.best.within} of {w.budgets.best.months} months.</p>
            {/if}
            <p class="text-[12px] text-white/60">Measured against today’s targets.</p>
          {:else if slide[0] === 'household'}
            <p class="text-lg text-white/80">{w.household.name} shared</p>
            <p class="big">{money(w.household.total)}</p>
            <ul class="space-y-2">
              {#each w.household.members as m}
                <li class="flex justify-between gap-3 text-lg">
                  <span class="min-w-0 truncate">{m.you ? 'You' : m.username}</span>
                  <span class="tnum shrink-0">{money(m.total)}</span>
                </li>
              {/each}
            </ul>
          {:else}
            <h2 class="title">Your {w.year}</h2>
            <dl class="divide-y divide-white/15">
              {#each summaryRows(w, money) as [label, value] (label)}
                <div class="flex items-baseline justify-between gap-4 py-2.5">
                  <dt class="shrink-0 text-white/70">{label}</dt>
                  <dd class="tnum min-w-0 truncate text-lg font-semibold">{value}</dd>
                </div>
              {/each}
            </dl>
            <button type="button" class="btn w-full justify-center !border-0 !bg-white !text-black" onclick={save} disabled={saving}>
              <Icon name="download" size={14} /> {saving ? 'Saving…' : 'Save as JPEG'}
            </button>
          {/if}
        </div>
      {/key}
    </div>

    <div class="flex items-center justify-between gap-3 pt-2">
      <button type="button" class="rounded-full px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-30" disabled={index === 0} onclick={() => step(-1)}>Back</button>
      {#if index < slides.length - 1}
        <button type="button" class="rounded-full bg-white px-6 py-2 text-sm font-semibold text-black" onclick={() => step(1)}>Next</button>
      {:else}
        <button type="button" class="rounded-full bg-white/15 px-6 py-2 text-sm font-semibold" onclick={close}>Done</button>
      {/if}
    </div>
  </div>
</div>

<style>
  .big {
    font-family: var(--font-display);
    font-size: clamp(2.5rem, 13vw, 3.75rem);
    line-height: 1.05;
    overflow-wrap: anywhere;
  }
  .title {
    font-family: var(--font-display);
    font-size: 2.25rem;
  }
</style>
