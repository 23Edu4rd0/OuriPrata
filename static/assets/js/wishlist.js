/* Favoritos: ficam no aparelho e, com a conta aberta, também no servidor. */
(function () {
  'use strict';
  const CHAVE = 'op_wishlist';
  const { userAuthenticated: logado, toggleWishlistUrl, syncWishlistUrl } = document.body.dataset;
  const ler = () => {
    const v = OP.ler(CHAVE, []);
    // O formato antigo guardava objetos com nome, preço e foto.
    return Array.isArray(v) ? [...new Set(v.map((i) => (typeof i === 'string' ? i : i?.slug)).filter(Boolean))] : [];
  };

  function pintar() {
    const lista = ler();
    OP.contador('[data-wishlist-count]', lista.length);
    document.querySelectorAll('[data-wishlist-toggle]').forEach((b) => {
      const ativo = lista.includes(b.dataset.slug);
      b.setAttribute('aria-pressed', String(ativo));
      b.querySelector('i').className = `bi ${ativo ? 'bi-heart-fill' : 'bi-heart'}`;
      const rotulo = b.querySelector('[data-wishlist-label]');
      if (rotulo) rotulo.textContent = ativo ? 'Nos seus favoritos' : 'Guardar nos favoritos';
    });
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-wishlist-toggle]');
    if (!b) return;
    e.preventDefault();
    const { slug } = b.dataset;
    const lista = ler();
    const ativar = !lista.includes(slug);
    OP.gravar(CHAVE, ativar ? [slug, ...lista] : lista.filter((s) => s !== slug));
    pintar();
    if (logado) {
      const f = new FormData();
      f.append('slug', slug);
      f.append('active', ativar ? '1' : '0');
      OP.post(toggleWishlistUrl, f).catch((erro) => OP.aviso(erro.message));
    }
    if (pagina && !ativar) { b.closest('article').remove(); vazio(); }
  });

  // --- Página de favoritos --------------------------------------------------
  const pagina = document.getElementById('favoritos');
  const vazio = () => { document.getElementById('favoritosVazio').hidden = pagina.children.length > 0; };
  async function carregar() {
    if (!pagina) return;
    const lista = ler();
    if (lista.length) {
      const r = await fetch(`${pagina.dataset.url}?slugs=${encodeURIComponent(lista.slice(0, 60).join(','))}`);
      if (r.ok) pagina.innerHTML = await r.text();
    }
    vazio();
    pintar();
  }

  async function iniciar() {
    pintar();
    // Uma vez por sessão do navegador: junta o aparelho com a conta.
    let feito = true;
    try { feito = sessionStorage.getItem('op_sync') === '1'; } catch { /* sem sessão */ }
    if (logado && !feito) {
      const f = new FormData();
      f.append('slugs', JSON.stringify(ler()));
      try {
        const d = await OP.post(syncWishlistUrl, f);
        OP.gravar(CHAVE, d.slugs);
        sessionStorage.setItem('op_sync', '1');
      } catch { /* tenta de novo na próxima página */ }
    }
    if (!logado) { try { sessionStorage.removeItem('op_sync'); } catch { /* idem */ } }
    pintar();
    carregar();
  }
  iniciar();
})();
