document.querySelector('.subscribe form')?.addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.target, note = form.parentNode.querySelector('[role=status]'), button = form.querySelector('button');
  button.disabled = true; note.textContent = '';
  try {
    const res = await fetch('/subscribe', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': document.querySelector('meta[name="csrf-token"]').content },
      body: JSON.stringify({ email: form.email.value }),
    });
    const data = await res.json().catch(() => ({}));
    note.textContent = res.ok ? 'Done. The next essay will come to you.' : data.message || 'That did not work. Please try again.';
    if (res.ok) form.reset();
  } catch { note.textContent = 'Could not reach the server. Please try again.'; }
  button.disabled = false;
});
