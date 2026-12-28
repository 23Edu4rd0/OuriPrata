/* Envio de fotos no painel. A foto é reduzida aqui, antes de sair: o plano
   grátis não tem tempo de processador para isso no servidor. */
(function () {
  'use strict';
  const ENVIO = '/painel/fotos/';
  const media = (chave) => `/media/${chave}`;
  let enviando = 0;

  const paraBlob = (tela, tipo) => new Promise((ok) => { tela.toBlob(ok, tipo, 0.84); });
  function desenhar(img, lado) {
    const [w, h] = [img.width, img.height];
    const f = Math.min(1, lado / Math.max(w, h));
    const tela = document.createElement('canvas');
    tela.width = Math.max(1, Math.round(w * f));
    tela.height = Math.max(1, Math.round(h * f));
    tela.getContext('2d').drawImage(img, 0, 0, tela.width, tela.height);
    return tela;
  }
  const transparente = (tela) => {
    const { data } = tela.getContext('2d').getImageData(0, 0, tela.width, tela.height);
    for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
    return false;
  };
  async function comprimir(tela, vazada) {
    const webp = await paraBlob(tela, 'image/webp');
    // Navegador que não grava WebP devolve PNG, pesado demais para foto comum.
    return webp.type === 'image/webp' ? webp : paraBlob(tela, vazada ? 'image/png' : 'image/jpeg');
  }
  async function postar(url, corpo) {
    const r = await fetch(url, { method: 'POST', body: corpo }).catch(() => { throw new Error('Sem conexão. Tente de novo.'); });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.chave) throw new Error(d.erro || 'A foto não foi enviada. Atualize a página e tente de novo.');
    return d.chave;
  }
  /** Envia a versão grande e a miniatura. Devolve a chave da grande. */
  async function enviar(fonte) {
    const grande = desenhar(fonte, 1800);
    const vazada = transparente(desenhar(fonte, 200));
    const chave = await postar(ENVIO, await comprimir(grande, vazada));
    await postar(`${ENVIO}?de=${chave}`, await comprimir(desenhar(fonte, 640), vazada));
    return chave;
  }
  function preencher(caixa, chave) {
    const campo = caixa.querySelector('input[type=hidden]');
    const previa = caixa.querySelector('[data-previa]');
    campo.value = chave;
    previa.src = chave ? media(chave) : '';
    previa.hidden = !chave;
    caixa.querySelector('[data-vazia]').hidden = Boolean(chave);
    const remover = caixa.querySelector('[data-remover-foto]');
    if (remover) remover.hidden = !chave;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  }
  async function trabalhar(estado, texto, tarefa) {
    enviando++;
    estado.textContent = texto;
    try { estado.textContent = await tarefa(); } catch (erro) { estado.textContent = erro.message; } finally { enviando--; }
  }

  document.addEventListener('change', (e) => {
    const caixa = e.target.type === 'file' && e.target.closest('[data-foto-campo]');
    const arquivo = caixa && e.target.files[0];
    if (!arquivo) return;
    trabalhar(caixa.querySelector('[data-estado]'), 'Enviando a foto…', async () => {
      const img = await createImageBitmap(arquivo).catch(() => { throw new Error('Não consegui abrir esta foto. Use JPG, PNG ou WebP.'); });
      preencher(caixa, await enviar(img));
      e.target.value = '';
      return 'Foto pronta. Falta salvar.';
    });
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-remover-foto]');
    if (!b) return;
    const caixa = b.closest('[data-foto-campo]');
    preencher(caixa, '');
    caixa.querySelector('[data-estado]').textContent = 'A imagem sai do site quando você salvar.';
  });
  // Salvar no meio do envio perderia a foto.
  document.addEventListener('submit', (e) => {
    if (!enviando) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    window.OP.aviso('Espere a foto terminar de enviar');
  }, true);

  // --- Tirar o fundo -----------------------------------------------------------
  /** Apaga, a partir das bordas, tudo que é parecido com a cor da borda. */
  function recortar(tela) {
    const { width: w, height: h } = tela;
    const ctx = tela.getContext('2d');
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const cantos = [0, w - 1, (h - 1) * w, h * w - 1];
    const fundo = [0, 1, 2].map((c) => cantos.map((p) => d[p * 4 + c]).sort((a, b) => a - b)[1]);
    const parecido = (p) => Math.hypot(d[p * 4] - fundo[0], d[p * 4 + 1] - fundo[1], d[p * 4 + 2] - fundo[2]) < 34;
    const visto = new Uint8Array(w * h);
    const pilha = [];
    const ver = (p) => { if (!visto[p] && parecido(p)) { visto[p] = 1; pilha.push(p); } };
    for (let x = 0; x < w; x++) { ver(x); ver((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { ver(y * w); ver(y * w + w - 1); }
    while (pilha.length) {
      const p = pilha.pop();
      const x = p % w;
      if (x) ver(p - 1);
      if (x < w - 1) ver(p + 1);
      if (p >= w) ver(p - w);
      if (p < w * (h - 1)) ver(p + w);
    }
    let [sobra, x0, y0, x1, y1] = [0, w, h, 0, 0];
    for (let p = 0; p < visto.length; p++) {
      if (visto[p]) { d[p * 4 + 3] = 0; continue; }
      sobra++;
      const [x, y] = [p % w, Math.floor(p / w)];
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const parte = sobra / visto.length;
    if (parte < 0.005 || parte > 0.7) return null;
    ctx.putImageData(img, 0, 0);
    const saida = document.createElement('canvas');
    saida.width = x1 - x0 + 1;
    saida.height = y1 - y0 + 1;
    saida.getContext('2d').drawImage(tela, -x0, -y0);
    return saida;
  }
  document.getElementById('gerarRecorte')?.addEventListener('click', () => {
    const chave = document.querySelector('input[name=image]').value;
    const estado = document.getElementById('recorteEstado');
    if (!chave) { estado.textContent = 'Envie a foto principal primeiro.'; return; }
    trabalhar(estado, 'Separando a peça do fundo…', async () => {
      const r = await fetch(media(chave));
      if (!r.ok) throw new Error('Não consegui abrir a foto principal.');
      const recorte = recortar(desenhar(await createImageBitmap(await r.blob()), 900));
      if (!recorte) throw new Error('O fundo desta foto não é liso o bastante. Envie um PNG sem fundo.');
      preencher(document.querySelector('input[name=tryOnImage]').closest('[data-foto-campo]'), await enviar(recorte));
      return 'Pronto. Confira a imagem acima e salve a peça.';
    });
  });
})();
