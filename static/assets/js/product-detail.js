/* Página da peça: fotos, tamanhos e avaliação. */
(function () {
  'use strict';
  const foto = document.getElementById('fotoPrincipal');
  const miniaturas = document.querySelectorAll('[data-foto]');
  miniaturas.forEach((b) => b.addEventListener('click', () => {
    foto.src = b.dataset.foto;
    miniaturas.forEach((o) => o.setAttribute('aria-current', String(o === b)));
  }));
  const zoom = document.getElementById('zoom');
  document.getElementById('abrirZoom')?.addEventListener('click', () => {
    document.getElementById('zoomFoto').src = foto.src;
    zoom.showModal();
  });
  zoom?.addEventListener('click', (e) => { if (e.target.id !== 'zoomFoto') zoom.close(); });
  document.getElementById('abrirMedidas')?.addEventListener('click', () => document.getElementById('medidas').showModal());

  // O tamanho escolhido entra na mensagem, para a conversa já começar completa.
  const zap = document.querySelector('[data-whatsapp-peca]');
  const mensagem = zap && new URL(zap.href).searchParams.get('text');
  document.querySelectorAll('input[name=tamanho]').forEach((r) => r.addEventListener('change', () => {
    if (zap) zap.href = `${zap.href.split('?')[0]}?text=${encodeURIComponent(`${mensagem}\nTamanho: ${r.value}`)}`;
    const n = Number(r.dataset.estoque);
    document.getElementById('avisoTamanho').textContent = n > 3 ? '' : (n === 1 ? 'Última unidade neste tamanho.' : `Últimas ${n} unidades neste tamanho.`);
  }));

  const form = document.getElementById('avaliar');
  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const aviso = document.getElementById('avaliarAviso');
    const botao = form.querySelector('button');
    botao.disabled = true;
    try {
      const r = await OP.post(form.action, new FormData(form));
      aviso.textContent = 'Obrigado! Sua avaliação foi publicada.';
      document.getElementById('mediaTexto').textContent = `${r.avg_rating.toLocaleString('pt-BR')} de 5, em ${r.review_count} ${r.review_count === 1 ? 'avaliação' : 'avaliações'}`;
    } catch (erro) {
      aviso.textContent = erro.message;
    }
    botao.disabled = false;
  });
})();
