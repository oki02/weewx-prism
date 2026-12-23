// Shared chart dialog (home page: history of one value, history page: full screen).
// Opens with showModal, closes via X, a click on the backdrop or Esc – each with an
// animation; afterwards the button that opened it gets the focus back.

/** @returns {{ open(opener?: HTMLElement): void, close(): void, el: HTMLDialogElement }} */
export function chartDialog(dialog) {
  let opener = null;

  function close() {
    if (!dialog.open || dialog.classList.contains('is-closing')) return;
    dialog.classList.add('is-closing');
    const done = () => {
      clearTimeout(timer);
      dialog.removeEventListener('animationend', done);
      dialog.classList.remove('is-closing');
      dialog.close();
    };
    // Fallback in case no animation runs (reduced motion, background tab)
    const timer = setTimeout(done, 300);
    dialog.addEventListener('animationend', done);
  }

  dialog.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]') || e.target === dialog) close();
  });
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); // Esc with animation
  dialog.addEventListener('close', () => opener?.focus());

  return {
    el: dialog,
    open(btn = null) {
      opener = btn;
      if (!dialog.open) dialog.showModal();
    },
    close,
  };
}

export const ICON_EXPAND = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
  + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
