const buttons = document.querySelectorAll('.buy-btn');

buttons.forEach((btn) => {
  btn.addEventListener('click', async () => {
    const bookId = btn.dataset.bookId;
    btn.disabled = true;
    const originalText = btn.textContent;
    btn.textContent = 'Conectando con Mercado Pago...';

    try {
      const response = await fetch('/create-preference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookId })
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'No se pudo iniciar el pago.');
      }

      if (payload.initPoint) {
        window.location.href = payload.initPoint;
        return;
      }

      throw new Error('Mercado Pago no devolvió un enlace de pago.');
    } catch (error) {
      alert(error.message);
      btn.disabled = false;
      btn.textContent = originalText;
    }
  });
});

const contactForm = document.getElementById('contactForm');
const whatsappBtn = document.getElementById('whatsappBtn');

if (contactForm && whatsappBtn) {
  whatsappBtn.addEventListener('click', () => {
    const name = document.getElementById('contactName')?.value.trim();
    const email = document.getElementById('contactEmail')?.value.trim();
    const book = document.getElementById('contactBook')?.value.trim();
    const comment = document.getElementById('contactComment')?.value.trim();

    if (!name || !email || !book || !comment) {
      alert('Completá nombre, mail, libro y comentario para continuar por WhatsApp.');
      return;
    }

    const rawNumber = whatsappBtn.dataset.whatsappNumber || '';
    const phone = rawNumber.replace(/\D/g, '');

    const message = [
      'Hola, quiero hacer una consulta desde la web.',
      `Nombre: ${name}`,
      `Mail: ${email}`,
      `Libro: ${book}`,
      `Comentario: ${comment}`
    ].join('\n');

    const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  });
}
