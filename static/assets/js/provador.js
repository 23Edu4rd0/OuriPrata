/* Provador virtual. Tudo acontece neste aparelho: a foto é desenhada num
   <canvas> e nunca é enviada. */
(function () {
  'use strict';
  const raiz = document.getElementById('provador');
  if (!raiz) return;
  const $ = (id) => document.getElementById(id);
  const tela = $('tela');
  const ctx = tela.getContext('2d');
  const L = 800; const A = 1000; // área lógica, na proporção dos desenhos
  tela.width = L * 1.5; tela.height = A * 1.5;

  const TIPOS = { anel: 'Anéis', brinco: 'Brincos', colar: 'Colares', pulseira: 'Pulseiras' };
  // Posição (x, y) e largura inicial em % da tela, para cada desenho.
  const INICIO = {
    anel: { modelo: 'mao', x: 458, y: 462, escala: 11, giro: 5 },
    brinco: { modelo: 'busto', x: 254, y: 408, escala: 7, giro: 0 },
    colar: { modelo: 'busto', x: 400, y: 662, escala: 25, giro: 0 },
    pulseira: { modelo: 'mao', x: 411, y: 868, escala: 31, giro: 0 },
  };
  const e = { fundo: null, proprio: false, peca: null, img: null, tipo: '', x: L / 2, y: A / 2, escala: 30, giro: 0 };
  const desenhos = {};
  const imagens = {};

  const aviso = (t) => { $('provadorAviso').textContent = t; };
  const carregar = (src) => new Promise((ok, erro) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => erro(new Error('imagem'));
    i.src = src;
  });

  // --- Desenho ----------------------------------------------------------------
  function pecaEm(x, y, espelho) {
    const w = (L * e.escala) / 100;
    const h = (w * e.img.naturalHeight) / e.img.naturalWidth;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(((espelho ? -e.giro : e.giro) * Math.PI) / 180);
    if (espelho) ctx.scale(-1, 1);
    const parte = $('parte').value;
    if (parte) {
      // Folga nas laterais e na borda visível para não cortar a sombra.
      ctx.beginPath();
      ctx.rect(-w, parte === 'cima' ? -h : 0, w * 2, h);
      ctx.clip();
    }
    if (e.peca.dataset.recortada) {
      ctx.shadowColor = 'rgba(40,20,10,.38)';
      ctx.shadowBlur = 10; ctx.shadowOffsetY = 6;
    } else {
      // Foto com fundo claro: multiplicar faz o branco sumir.
      ctx.globalCompositeOperation = 'multiply';
    }
    ctx.drawImage(e.img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  function desenhar() {
    ctx.setTransform(tela.width / L, 0, 0, tela.height / A, 0, 0);
    ctx.clearRect(0, 0, L, A);
    if (e.fundo) {
      const f = Math.max(L / e.fundo.width, A / e.fundo.height); // cobre a tela
      const w = e.fundo.width * f; const h = e.fundo.height * f;
      ctx.drawImage(e.fundo, (L - w) / 2, (A - h) / 2, w, h);
    }
    if (!e.img) return;
    pecaEm(e.x, e.y, false);
    // No modelo, o brinco aparece nas duas orelhas.
    if (e.tipo === 'brinco' && !e.proprio) pecaEm(L - e.x, e.y, true);
  }
  const pintar = () => requestAnimationFrame(desenhar);

  async function modelo() {
    const nome = (INICIO[e.tipo] || INICIO.colar).modelo;
    const tom = document.querySelector('[name=tom]:checked').value;
    const chave = nome + tom;
    if (!desenhos[chave]) {
      const svg = (await (await fetch(raiz.dataset[nome])).text()).replaceAll('#cf9a72', tom);
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      desenhos[chave] = await carregar(url);
      URL.revokeObjectURL(url);
    }
    if (e.proprio) return; // trocou para foto enquanto carregava
    e.fundo = desenhos[chave];
    pintar();
  }

  // --- Peça -------------------------------------------------------------------
  const sincronizar = () => { $('escala').value = e.escala; $('rotacao').value = e.giro; };
  function recentrar() {
    const i = INICIO[e.tipo];
    Object.assign(e, { x: i.x, y: i.y, escala: i.escala, giro: i.giro });
    if (e.proprio) Object.assign(e, { x: L / 2, y: A / 2 });
    $('parte').value = '';
    sincronizar();
    pintar();
  }
  async function escolher(b) {
    let img;
    try {
      img = imagens[b.dataset.imagem] ||= await carregar(b.dataset.imagem);
    } catch { aviso('Não conseguimos abrir a imagem desta peça.'); return; }
    const mudou = b.dataset.tipo !== e.tipo;
    e.peca = b; e.img = img; e.tipo = b.dataset.tipo;
    document.querySelectorAll('[data-peca]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    $('pecaAtual').hidden = false;
    $('pecaNome').textContent = b.dataset.nome;
    $('pecaPreco').textContent = b.dataset.preco;
    $('pecaLink').href = b.dataset.url;
    if (mudou) recentrar();
    if (!e.proprio) await modelo();
    pintar();
  }

  // --- Foto própria -------------------------------------------------------------
  function usarFoto(img) {
    e.proprio = true; e.fundo = img;
    $('usarModelo').setAttribute('aria-pressed', 'false');
    $('tons').hidden = true;
    aviso('Arraste a peça até o lugar certo. Com dois dedos você aumenta e gira.');
    recentrar();
  }
  $('usarModelo').addEventListener('click', () => {
    e.proprio = false;
    $('usarModelo').setAttribute('aria-pressed', 'true');
    $('tons').hidden = false;
    aviso('');
    modelo().then(recentrar);
  });
  $('arquivo').addEventListener('change', async (ev) => {
    const [arq] = ev.target.files;
    if (!arq) return;
    try {
      usarFoto(await createImageBitmap(arq, { imageOrientation: 'from-image' }));
    } catch { aviso('Não conseguimos abrir essa foto. Tente uma imagem JPG ou PNG.'); }
    ev.target.value = '';
  });
  let fluxo;
  const fechar = () => {
    fluxo?.getTracks().forEach((t) => t.stop());
    fluxo = null;
    $('video').hidden = true; $('controleCamera').hidden = true;
  };
  $('abrirCamera').addEventListener('click', async () => {
    try {
      fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 } } });
    } catch { aviso('Não conseguimos usar a câmera. Confira a permissão do navegador ou envie uma foto.'); return; }
    $('video').srcObject = fluxo;
    $('video').hidden = false; $('controleCamera').hidden = false;
    await $('video').play();
    $('tirarFoto').focus();
  });
  $('fecharCamera').addEventListener('click', fechar);
  $('tirarFoto').addEventListener('click', () => {
    const v = $('video');
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    const k = c.getContext('2d');
    k.translate(c.width, 0); k.scale(-1, 1); // como num espelho
    k.drawImage(v, 0, 0);
    fechar();
    usarFoto(c);
  });
  window.addEventListener('pagehide', fechar);

  // --- Arrastar, pinça, roda e teclado --------------------------------------------
  const dedos = new Map();
  let base;
  const ponto = (ev) => {
    const r = tela.getBoundingClientRect();
    return { x: ((ev.clientX - r.left) / r.width) * L, y: ((ev.clientY - r.top) / r.height) * A };
  };
  const par = () => {
    const [a, b] = [...dedos.values()];
    return { d: Math.hypot(b.x - a.x, b.y - a.y), g: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
  };
  const limitar = () => {
    e.escala = Math.min(90, Math.max(4, e.escala));
    e.giro = ((e.giro + 540) % 360) - 180;
    e.x = Math.min(L, Math.max(0, e.x)); e.y = Math.min(A, Math.max(0, e.y));
    sincronizar(); pintar();
  };
  tela.addEventListener('pointerdown', (ev) => {
    tela.setPointerCapture(ev.pointerId);
    dedos.set(ev.pointerId, ponto(ev));
    if (dedos.size === 2) base = { ...par(), escala: e.escala, giro: e.giro };
  });
  tela.addEventListener('pointermove', (ev) => {
    const antes = dedos.get(ev.pointerId);
    if (!antes) return;
    const agora = ponto(ev);
    dedos.set(ev.pointerId, agora);
    e.x += (agora.x - antes.x) / dedos.size; e.y += (agora.y - antes.y) / dedos.size;
    if (dedos.size === 2) {
      const p = par();
      e.escala = (base.escala * p.d) / base.d;
      e.giro = base.giro + p.g - base.g;
    }
    limitar();
  });
  ['pointerup', 'pointercancel'].forEach((t) => tela.addEventListener(t, (ev) => dedos.delete(ev.pointerId)));
  tela.addEventListener('wheel', (ev) => {
    if (document.activeElement !== tela) return; // não sequestra a rolagem da página
    ev.preventDefault();
    e.escala *= ev.deltaY < 0 ? 1.05 : 0.95; limitar();
  }, { passive: false });
  tela.addEventListener('keydown', (ev) => {
    const acao = {
      ArrowLeft: () => { e.x -= 8; }, ArrowRight: () => { e.x += 8; }, ArrowUp: () => { e.y -= 8; }, ArrowDown: () => { e.y += 8; },
      '+': () => { e.escala *= 1.05; }, '=': () => { e.escala *= 1.05; }, '-': () => { e.escala *= 0.95; },
      '[': () => { e.giro -= 3; }, ']': () => { e.giro += 3; },
    }[ev.key];
    if (acao) { ev.preventDefault(); acao(); limitar(); }
  });
  $('escala').addEventListener('input', (ev) => { e.escala = Number(ev.target.value); pintar(); });
  $('rotacao').addEventListener('input', (ev) => { e.giro = Number(ev.target.value); pintar(); });
  $('parte').addEventListener('change', pintar);
  $('recentrar').addEventListener('click', recentrar);
  document.querySelectorAll('[name=tom]').forEach((r) => r.addEventListener('change', modelo));
  $('baixar').addEventListener('click', () => tela.toBlob((b) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = `provador-${e.peca?.dataset.peca || 'joia'}.jpg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, 'image/jpeg', 0.92));

  // --- Lista ------------------------------------------------------------------
  const botoes = [...document.querySelectorAll('[data-peca]')];
  const existentes = Object.keys(TIPOS).filter((t) => botoes.some((b) => b.dataset.tipo === t));
  function filtrar(tipo) {
    botoes.forEach((b) => { b.hidden = b.dataset.tipo !== tipo; });
    [...$('tipos').children].forEach((c) => {
      c.classList.toggle('op-chip--on', c.dataset.t === tipo);
      c.setAttribute('aria-pressed', String(c.dataset.t === tipo));
    });
  }
  $('tipos').innerHTML = existentes.map((t) => `<button type="button" class="op-chip" data-t="${t}">${TIPOS[t]}</button>`).join('');
  $('tipos').addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-t]')?.dataset.t;
    if (!t) return;
    filtrar(t);
    escolher(botoes.find((b) => b.dataset.tipo === t));
  });
  $('pecas').addEventListener('click', (ev) => { const b = ev.target.closest('[data-peca]'); if (b) escolher(b); });

  const inicial = botoes.find((b) => b.dataset.peca === raiz.dataset.selecionada) || botoes[0];
  filtrar(inicial.dataset.tipo);
  escolher(inicial);
})();
