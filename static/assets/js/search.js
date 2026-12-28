/* Sugestões enquanto digita. Enter sem seleção abre a página de resultados. */
(function () {
  'use strict';
  const { suggestUrl, searchUrl } = document.body.dataset;

  document.querySelectorAll('[data-busca]').forEach((form) => {
    const campo = form.querySelector('input');
    const lista = form.querySelector('[role=listbox]');
    let espera; let controle; let ativo = -1;

    const fechar = () => {
      lista.hidden = true; ativo = -1;
      campo.setAttribute('aria-expanded', 'false');
      campo.removeAttribute('aria-activedescendant');
    };
    const opcoes = () => [...lista.querySelectorAll('[role=option]')];
    const marcar = (n) => {
      const o = opcoes();
      if (!o.length) return;
      ativo = (n + o.length) % o.length;
      o.forEach((el, i) => el.setAttribute('aria-selected', String(i === ativo)));
      campo.setAttribute('aria-activedescendant', o[ativo].id);
      o[ativo].scrollIntoView({ block: 'nearest' });
    };

    function mostrar(d) {
      const id = (n) => `${lista.id}-${n}`;
      let n = 0;
      const item = 'flex items-center gap-3 rounded-controle p-2 text-ink hover:bg-cream-100 aria-selected:bg-cream-200';
      let html = d.corrected ? `<p class="px-2 pb-1 pt-2 text-sm">Resultados para <strong>${OP.esc(d.corrected)}</strong></p>` : '';
      html += d.categories.map((c) => `<a role="option" id="${id(n++)}" class="${item}" href="${OP.esc(c.url)}" tabindex="-1"><i class="bi bi-grid w-12 text-center" aria-hidden="true"></i>Ver tudo em ${OP.esc(c.name)}</a>`).join('');
      html += d.suggestions.map((s) => `<a role="option" id="${id(n++)}" class="${item}" href="${OP.esc(s.url)}" tabindex="-1"><span class="h-12 w-12 shrink-0 overflow-hidden rounded-controle bg-cream-200">${s.image ? `<img src="${OP.esc(s.image)}" alt="" class="h-full w-full object-cover">` : ''}</span><span class="min-w-0 flex-1"><span class="block truncate font-medium">${OP.esc(s.name)}</span><span class="text-sm text-ink/70">${OP.esc(s.price)}</span></span></a>`).join('');
      if (d.total > d.suggestions.length) html += `<a role="option" id="${id(n++)}" class="${item} justify-center font-medium" href="${searchUrl}?q=${encodeURIComponent(d.query)}" tabindex="-1">Ver os ${d.total} resultados</a>`;
      if (!n) html = '<p class="p-3 text-sm">Nenhuma peça com essas palavras.</p>';
      lista.innerHTML = html;
      lista.hidden = false; ativo = -1;
      campo.setAttribute('aria-expanded', 'true');
    }

    campo.addEventListener('input', () => {
      clearTimeout(espera);
      const q = campo.value.trim();
      if (q.length < 2) { controle?.abort(); fechar(); return; }
      espera = setTimeout(async () => {
        controle?.abort();
        controle = new AbortController();
        try {
          const r = await fetch(`${suggestUrl}?q=${encodeURIComponent(q)}`, { signal: controle.signal });
          if (r.ok && document.activeElement === campo) mostrar(await r.json());
        } catch { /* cancelada ou sem rede: a busca completa continua valendo */ }
      }, 180);
    });
    campo.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !lista.hidden) { e.preventDefault(); fechar(); }
      if (lista.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); marcar(ativo + 1); }
      if (e.key === 'ArrowUp') { e.preventDefault(); marcar(ativo < 0 ? -1 : ativo - 1); }
      if (e.key === 'Enter' && ativo >= 0) { e.preventDefault(); opcoes()[ativo].click(); }
    });
    form.addEventListener('focusout', (e) => { if (!form.contains(e.relatedTarget)) setTimeout(fechar, 150); });
    // Sem isto o toque na sugestão tira o foco do campo e fecha a lista antes do clique.
    lista.addEventListener('pointerdown', (e) => e.preventDefault());
    form.addEventListener('submit', (e) => { if (!campo.value.trim()) e.preventDefault(); });
  });
})();
