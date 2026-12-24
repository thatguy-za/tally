/**
 * Draws the Wrapped summary as a portrait JPEG, in the browser — the figures
 * never leave the device unless the user sends the picture somewhere.
 * `money` is the caller's formatter, so "Hide numbers" carries into the image.
 */
const W = 1080;
const H = 1920;

/** The summary's lines, shared by the last slide and the saved picture. */
export function summaryRows(w, money) {
  return [
    ['Money in', money(w.totals.in)],
    ['Money out', money(w.totals.out)],
    ['Saved', money(w.totals.saved)],
    ['Top category', w.categories[0]?.name],
    ['Favourite stop', w.merchant?.name],
    ['Biggest month', w.months?.most.label],
    ['Within budget', w.budgets ? `${w.budgets.within} of ${w.budgets.checks}` : null]
  ].filter(([, value]) => value);
}

/** Cut `text` with an ellipsis so it fits `width` in the current font. */
function fit(g, text, width) {
  if (g.measureText(text).width <= width) return text;
  let s = text;
  while (s && g.measureText(`${s}…`).width > width) s = s.slice(0, -1);
  return `${s}…`;
}

export async function wrappedJpeg(w, money) {
  // canvas does not wait for web fonts by itself
  await Promise.all([document.fonts.load('600 120px Fraunces'), document.fonts.load('500 44px Inter')]).catch(() => {});
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');

  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0f3d2e');
  bg.addColorStop(1, '#2b1a4a');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  g.fillStyle = '#ffffff';
  g.font = '600 120px Fraunces, serif';
  g.fillText(`Your ${w.year}`, 90, 250);
  g.font = '500 44px Inter, sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.fillText('Tally Wrapped', 90, 330);

  let y = 500;
  for (const [label, value] of summaryRows(w, money)) {
    g.font = '500 36px Inter, sans-serif';
    g.fillStyle = 'rgba(255,255,255,0.65)';
    g.fillText(label.toUpperCase(), 90, y);
    g.font = '600 68px Fraunces, serif';
    g.fillStyle = '#ffffff';
    g.fillText(fit(g, value, W - 180), 90, y + 82);
    y += 180;
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not draw the image.'))), 'image/jpeg', 0.92)
  );
}

/**
 * Phones get the share sheet, which is how a picture reaches Photos (an
 * installed iOS app can't download); everything else downloads the file.
 */
export async function saveJpeg(blob, name) {
  const file = new File([blob], name, { type: 'image/jpeg' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if (e.name !== 'AbortError') throw e; // closing the sheet is not a failure
    }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
