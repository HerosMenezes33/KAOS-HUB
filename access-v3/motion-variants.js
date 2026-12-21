// KAOS HUB — Motion Branding Engine V3.2 (V06 Exploit Choreography + Button Motion)
// Preserves 100% of the original vectorized KA/OS geometry (13 named SVG parts).
// Uses vendored GSAP (/vendor/gsap.min.js) with GPU-composited transform/opacity only.

export const VARIANTS = {
  v01: {
    id: 'v01',
    code: 'V01',
    name: 'Surprise',
    tag: 'V01 · SURPRISE',
    inspiration: 'Reddit / Byter — peeks inesperados, elastic pop & kick no HUB',
    summary: 'O ponto amarelo surge de surpresa, abre os arcos como obturadores, revela K-A-O-S com overshoot elástico e chuta o HUB para o palco.',
  },
  v02: {
    id: 'v02',
    code: 'V02',
    name: 'Magnetic',
    tag: 'V02 · MAGNETIC',
    inspiration: 'Tensão orbital — atração magnética & travamento por mola',
    summary: 'As 13 peças flutuam em suspensão magnética antes de colapsar em vetores curvos com recuo elástico, sincronizando KA/OS e HUB num campo dourado.',
  },
  v03: {
    id: 'v03',
    code: 'V03',
    name: 'Pinball',
    tag: 'V03 · PINBALL',
    inspiration: 'Dribbble Bounce — ricochete cinético, bumpers elásticos & ondas de impacto',
    summary: 'O dot dispara como bola de pinball, ricocheteando em K, A, anéis, S e O com squash-rebound, aciona os slashes como flippers e acende o HUB.',
  },
  v04: {
    id: 'v04',
    code: 'V04',
    name: 'Morph',
    tag: 'V04 · MORPH',
    inspiration: 'Syfy / Byter — emergência geométrica fluida & fitas diagonais',
    summary: 'Os arcos desdobram de um núcleo dourado em rotação harmônica, as letras solidificam com skew líquido e os cortes varrem energia até o HUB.',
  },
  v05: {
    id: 'v05',
    code: 'V05',
    name: 'Retro Cartoon',
    tag: 'V05 · RETRO CARTOON',
    inspiration: '12 Princípios — squash & stretch, antecipação e onda rubber-hose',
    summary: 'Antecipação elástica, salto em onda K → A → O → S com follow-through de desenho retrô, anéis flexíveis, duplo quique do dot e HUB saltitante.',
  },
  v06: {
    id: 'v06',
    code: 'V06',
    name: 'Exploit',
    tag: 'V06 · EXPLOIT',
    inspiration: 'Breach retro-tech + surprise elastic HUB — coreografia integrada com caveira e botões',
    summary: 'Entrada elástica surpresa no HUB sem desaparecimento prolongado, rajada nos 6 cortes, pulso na caveira Exploit e reflexos coordenados nos botões.',
  },
};

const ORIGINS = {
  'ring-top': '541.3 519.2',
  'ring-bottom': '721.7 722.0',
  'slash-t1': '895.0 337.3',
  'slash-t2': '893.0 384.5',
  'slash-t3': '886.3 435.0',
  'slash-b1': '297.2 881.0',
  'slash-b2': '298.7 926.8',
  'slash-b3': '332.8 956.3',
  K: '456.3 503.8',
  A: '714.8 503.8',
  O: '482.0 769.0',
  S: '753.7 768.8',
  dot: '923.0 857.8',
  center: '627 627',
};

let cachedSvgMarkup = null;

async function fetchOriginalSvg() {
  if (cachedSvgMarkup) return cachedSvgMarkup;
  const res = await fetch('/brand/kaos-logo-parts.svg');
  if (!res.ok) throw new Error(`Falha ao carregar SVG original (${res.status})`);
  cachedSvgMarkup = await res.text();
  return cachedSvgMarkup;
}

function getParts(root) {
  const q = (id) => root.querySelector(`#kaos-${id}`);
  const ringTop = q('ring-top');
  const ringBottom = q('ring-bottom');
  const slashTop = [q('slash-t1'), q('slash-t2'), q('slash-t3')].filter(Boolean);
  const slashBottom = [q('slash-b1'), q('slash-b2'), q('slash-b3')].filter(Boolean);
  const slashes = [...slashTop, ...slashBottom];
  const K = q('K');
  const A = q('A');
  const O = q('O');
  const S = q('S');
  const dot = q('dot');
  const letters = [K, A, O, S].filter(Boolean);
  const allSvg = [ringTop, ringBottom, ...slashes, ...letters, dot].filter(Boolean);

  const aura = document.getElementById('kaos-emblem-aura');
  const ripple1 = document.getElementById('kaos-ripple-1');
  const ripple2 = document.getElementById('kaos-ripple-2');
  const bridge = document.getElementById('kaos-brand-bridge');
  const hubLetters = Array.from(document.querySelectorAll('.kaos-wordmark__letter'));
  const kicker = document.querySelector('.kaos-wordmark__kicker');
  const bar = document.querySelector('.kaos-wordmark__bar');
  const sub = document.querySelector('.kaos-wordmark__sub');
  const skull = document.getElementById('kaos-exploit-skull');
  const restricted = document.getElementById('kaos-restricted-seal');
  const signalBars = Array.from(document.querySelectorAll('.kaos-signal-bar'));
  const railPulse = document.getElementById('kaos-gate-rail-pulse');
  const googleBtn = document.getElementById('kaos-google-auth');
  const requestBtn = document.getElementById('kaos-request-access-btn');
  const googleSheen = googleBtn?.querySelector('.kaos-btn-sheen') || null;
  const requestSheen = requestBtn?.querySelector('.kaos-btn-sheen') || null;
  const googleArrow = googleBtn?.querySelector('.kaos-google-btn__arrow') || null;
  const requestIcon = requestBtn?.querySelector('.kaos-request-btn__icon') || null;

  return {
    ringTop,
    ringBottom,
    slashTop,
    slashBottom,
    slashes,
    K,
    A,
    O,
    S,
    dot,
    letters,
    allSvg,
    aura,
    ripple1,
    ripple2,
    bridge,
    hubLetters,
    kicker,
    bar,
    sub,
    skull,
    restricted,
    signalBars,
    railPulse,
    googleBtn,
    requestBtn,
    googleSheen,
    requestSheen,
    googleArrow,
    requestIcon,
  };
}

function resetAll(gsap, p) {
  const targets = [
    ...p.allSvg,
    p.aura,
    p.ripple1,
    p.ripple2,
    p.bridge,
    ...p.hubLetters,
    p.kicker,
    p.bar,
    p.sub,
    p.skull,
    p.restricted,
    ...p.signalBars,
    p.railPulse,
    p.googleBtn,
    p.requestBtn,
    p.googleSheen,
    p.requestSheen,
    p.googleArrow,
    p.requestIcon,
  ].filter(Boolean);

  gsap.killTweensOf(targets);
  gsap.set(p.allSvg, {
    clearProps: 'all',
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    skewX: 0,
    skewY: 0,
  });
  gsap.set(
    [p.hubLetters, p.bridge, p.kicker, p.bar, p.sub, p.skull, p.restricted, p.googleBtn, p.requestBtn, p.googleArrow, p.requestIcon].filter(Boolean),
    {
      clearProps: 'all',
      opacity: 1,
      x: 0,
      y: 0,
      scale: 1,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      skewX: 0,
    },
  );
  if (p.aura) gsap.set(p.aura, { opacity: 0.72, scale: 1 });
  gsap.set([p.ripple1, p.ripple2].filter(Boolean), { opacity: 0, scale: 0.72 });
  if (p.railPulse) gsap.set(p.railPulse, { x: -180, opacity: 0 });
  gsap.set([p.googleSheen, p.requestSheen].filter(Boolean), { xPercent: -130, opacity: 0 });
}

function buildV01Surprise(gsap, p) {
  const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.25 });

  tl.set(p.ringTop, { svgOrigin: ORIGINS.center, opacity: 0, scale: 0.35, rotation: -125 });
  tl.set(p.ringBottom, { svgOrigin: ORIGINS.center, opacity: 0, scale: 0.35, rotation: 125 });
  tl.set(p.K, { svgOrigin: ORIGINS.K, opacity: 0, y: -210, x: -120, scale: 0.4, rotation: -24 });
  tl.set(p.A, { svgOrigin: ORIGINS.A, opacity: 0, y: 210, x: 110, scale: 0.4, rotation: 22 });
  tl.set(p.O, { svgOrigin: ORIGINS.O, opacity: 0, x: -240, y: 80, scale: 0.3, rotation: -35 });
  tl.set(p.S, { svgOrigin: ORIGINS.S, opacity: 0, x: 240, y: -90, scale: 0.3, rotation: 28 });
  tl.set(p.slashTop, { svgOrigin: ORIGINS['slash-t2'], opacity: 0, x: 220, y: -150, scale: 0.2 });
  tl.set(p.slashBottom, { svgOrigin: ORIGINS['slash-b2'], opacity: 0, x: -220, y: 150, scale: 0.2 });
  tl.set(p.dot, { svgOrigin: ORIGINS.dot, opacity: 0, x: -300, y: -240, scale: 0.15 });
  tl.set(p.bridge, { scaleY: 0, opacity: 0, transformOrigin: 'center center' });
  tl.set(p.hubLetters, { opacity: 0, y: 26, scale: 0.65, rotation: -8 });
  tl.set(p.bar, { scaleX: 0, opacity: 0 });
  tl.set([p.kicker, p.sub], { opacity: 0, x: -10 });

  tl.to(p.dot, { opacity: 1, x: -295, y: -230, scale: 1.55, duration: 0.34, ease: 'back.out(2.8)' })
    .to(p.dot, { scale: 0.9, duration: 0.14, ease: 'power2.in' })
    .to(p.dot, { x: 0, y: 0, scale: 1.25, duration: 0.48, ease: 'elastic.out(1.2, 0.45)' })
    .to([p.ringTop, p.ringBottom], { opacity: 1, scale: 1, rotation: 0, duration: 0.72, stagger: 0.08, ease: 'elastic.out(1.05, 0.52)' }, '-=0.38')
    .to(p.ripple1, { opacity: 0.65, scale: 1.18, duration: 0.45, ease: 'power2.out' }, '-=0.55')
    .to(p.ripple1, { opacity: 0, scale: 1.38, duration: 0.42, ease: 'power2.out' }, '-=0.15');

  tl.to(p.K, { opacity: 1, x: 0, y: 0, scale: 1, rotation: 0, duration: 0.52, ease: 'back.out(2.1)' }, '-=0.52')
    .to(p.A, { opacity: 1, x: 0, y: 0, scale: 1, rotation: 0, duration: 0.52, ease: 'back.out(2.1)' }, '-=0.40')
    .to(p.O, { opacity: 1, x: 0, y: 0, scale: 1, rotation: 0, duration: 0.52, ease: 'back.out(2.1)' }, '-=0.40')
    .to(p.S, { opacity: 1, x: 0, y: 0, scale: 1, rotation: 0, duration: 0.52, ease: 'back.out(2.1)' }, '-=0.40');

  tl.to(p.slashTop, { opacity: 1, x: 0, y: 0, scale: 1, duration: 0.36, stagger: 0.055, ease: 'back.out(2.4)' }, '-=0.34')
    .to(p.slashBottom, { opacity: 1, x: 0, y: 0, scale: 1, duration: 0.36, stagger: 0.055, ease: 'back.out(2.4)' }, '-=0.32');

  tl.to(p.dot, { x: 220, y: -115, scale: 1.35, duration: 0.22, ease: 'power3.out' }, '-=0.06')
    .to(p.bridge, { scaleY: 1, opacity: 1, duration: 0.28, ease: 'back.out(2)' }, '-=0.12')
    .to(p.hubLetters, { opacity: 1, y: 0, scale: 1, rotation: 0, duration: 0.55, stagger: 0.075, ease: 'elastic.out(1.15, 0.48)' }, '-=0.16')
    .to(p.dot, { x: 0, y: 0, scale: 1, duration: 0.58, ease: 'elastic.out(1.25, 0.42)' }, '-=0.42')
    .to(p.bar, { scaleX: 1, opacity: 1, duration: 0.36, ease: 'expo.out' }, '-=0.36')
    .to([p.kicker, p.sub], { opacity: 1, x: 0, duration: 0.34, stagger: 0.06, ease: 'power2.out' }, '-=0.30')
    .to(p.aura, { scale: 1.16, opacity: 0.96, duration: 0.4, ease: 'power2.out' }, '-=0.35')
    .to(p.aura, { scale: 1, opacity: 0.72, duration: 0.8, ease: 'sine.inOut' });

  tl.to({}, { duration: 1.45 })
    .to(p.dot, { y: -42, scale: 1.22, duration: 0.16, ease: 'power2.out' })
    .to(p.dot, { y: 0, scale: 1, duration: 0.42, ease: 'bounce.out' })
    .to({}, { duration: 0.55 });

  tl.to(p.hubLetters, { opacity: 0, y: -16, scale: 0.85, duration: 0.28, stagger: 0.04, ease: 'power2.in' })
    .to([p.bridge, p.bar, p.kicker, p.sub], { opacity: 0, duration: 0.22, ease: 'power2.in' }, '-=0.22')
    .to(p.allSvg, { opacity: 0, scale: 0.75, svgOrigin: ORIGINS.center, duration: 0.32, stagger: 0.015, ease: 'back.in(1.4)' }, '-=0.18');

  return tl;
}

function buildV02Magnetic(gsap, p) {
  const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.2 });

  tl.set(p.ringTop, { svgOrigin: ORIGINS.center, x: -135, y: -120, rotation: -38, scale: 0.88, opacity: 0.35 });
  tl.set(p.ringBottom, { svgOrigin: ORIGINS.center, x: 135, y: 120, rotation: 38, scale: 0.88, opacity: 0.35 });
  tl.set(p.K, { svgOrigin: ORIGINS.K, x: -240, y: -165, rotation: -18, opacity: 0.25 });
  tl.set(p.A, { svgOrigin: ORIGINS.A, x: 225, y: -175, rotation: 16, opacity: 0.25 });
  tl.set(p.O, { svgOrigin: ORIGINS.O, x: -215, y: 175, rotation: 15, opacity: 0.25 });
  tl.set(p.S, { svgOrigin: ORIGINS.S, x: 230, y: 165, rotation: -18, opacity: 0.25 });
  tl.set(p.slashTop, { svgOrigin: ORIGINS['slash-t2'], x: 250, y: -195, rotation: 24, opacity: 0.15 });
  tl.set(p.slashBottom, { svgOrigin: ORIGINS['slash-b2'], x: -250, y: 195, rotation: -24, opacity: 0.15 });
  tl.set(p.dot, { svgOrigin: ORIGINS.dot, x: 260, y: 140, scale: 0.5, opacity: 0.25 });
  tl.set(p.bridge, { scaleY: 0.15, opacity: 0.15, transformOrigin: 'center center' });
  tl.set(p.hubLetters, { x: 46, opacity: 0.18 });
  tl.set(p.bar, { scaleX: 0, opacity: 0 });
  tl.set([p.kicker, p.sub], { opacity: 0.25, x: 18 });

  tl.to(p.aura, { scale: 1.28, opacity: 0.92, duration: 0.55, ease: 'sine.inOut' })
    .to([p.ringTop, p.ringBottom], { rotation: (i) => (i === 0 ? -52 : 52), duration: 0.45, ease: 'sine.inOut' }, '<')
    .to(p.letters, { scale: 1.06, opacity: 0.72, duration: 0.45, ease: 'sine.inOut' }, '<');

  tl.to([p.ringTop, p.ringBottom], { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, duration: 0.85, ease: 'elastic.out(1.05, 0.46)' })
    .to(p.letters, { x: 0, y: 0, rotation: 0, scale: 1, opacity: 1, duration: 0.78, stagger: 0.045, ease: 'elastic.out(1.1, 0.44)' }, '-=0.74')
    .to([...p.slashTop, ...p.slashBottom], { x: 0, y: 0, rotation: 0, opacity: 1, duration: 0.68, stagger: 0.035, ease: 'back.out(2.2)' }, '-=0.66')
    .to(p.dot, { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.72, ease: 'elastic.out(1.3, 0.4)' }, '-=0.62');

  tl.to(p.ripple1, { opacity: 0.75, scale: 1.24, duration: 0.52, ease: 'power3.out' }, '-=0.65')
    .to(p.ripple1, { opacity: 0, scale: 1.48, duration: 0.45, ease: 'power2.out' }, '-=0.18')
    .to(p.bridge, { scaleY: 1, opacity: 1, duration: 0.42, ease: 'back.out(1.8)' }, '-=0.72')
    .to(p.hubLetters, { x: 0, opacity: 1, duration: 0.68, stagger: 0.06, ease: 'elastic.out(1.0, 0.5)' }, '-=0.68')
    .to(p.bar, { scaleX: 1, opacity: 1, duration: 0.42, ease: 'expo.out' }, '-=0.52')
    .to([p.kicker, p.sub], { opacity: 1, x: 0, duration: 0.4, stagger: 0.06, ease: 'power2.out' }, '-=0.48')
    .to(p.aura, { scale: 1, opacity: 0.74, duration: 0.6, ease: 'sine.out' }, '-=0.4');

  tl.to(p.ringTop, { rotation: 3.5, duration: 0.9, ease: 'sine.inOut' })
    .to(p.ringBottom, { rotation: -3.5, duration: 0.9, ease: 'sine.inOut' }, '<')
    .to([p.ringTop, p.ringBottom], { rotation: 0, duration: 0.9, ease: 'sine.inOut' });

  tl.to(p.ringTop, { x: -135, y: -120, rotation: -38, scale: 0.88, opacity: 0.35, duration: 0.55, ease: 'power3.inOut' })
    .to(p.ringBottom, { x: 135, y: 120, rotation: 38, scale: 0.88, opacity: 0.35, duration: 0.55, ease: 'power3.inOut' }, '<')
    .to(p.K, { x: -240, y: -165, rotation: -18, opacity: 0.25, duration: 0.5, ease: 'power2.inOut' }, '<')
    .to(p.A, { x: 225, y: -175, rotation: 16, opacity: 0.25, duration: 0.5, ease: 'power2.inOut' }, '<')
    .to(p.O, { x: -215, y: 175, rotation: 15, opacity: 0.25, duration: 0.5, ease: 'power2.inOut' }, '<')
    .to(p.S, { x: 230, y: 165, rotation: -18, opacity: 0.25, duration: 0.5, ease: 'power2.inOut' }, '<')
    .to(p.slashTop, { x: 250, y: -195, rotation: 24, opacity: 0.15, duration: 0.45, ease: 'power2.in' }, '<')
    .to(p.slashBottom, { x: -250, y: 195, rotation: -24, opacity: 0.15, duration: 0.45, ease: 'power2.in' }, '<')
    .to(p.dot, { x: 260, y: 140, scale: 0.5, opacity: 0.25, duration: 0.45, ease: 'power2.in' }, '<')
    .to(p.hubLetters, { x: 46, opacity: 0.18, duration: 0.45, stagger: 0.03, ease: 'power2.in' }, '<')
    .to([p.bridge, p.bar], { opacity: 0.15, duration: 0.4, ease: 'power2.in' }, '<');

  return tl;
}

function buildV03Pinball(gsap, p) {
  const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.25 });

  tl.set(p.allSvg, { opacity: 0.22 });
  tl.set(p.dot, { svgOrigin: ORIGINS.dot, opacity: 1, x: -760, y: -560, scale: 1.45 });
  tl.set(p.hubLetters, { opacity: 0.28, y: 0, scale: 1 });
  tl.set(p.bar, { scaleX: 0.2, opacity: 0.35 });

  const bumperHit = (el, origin, dx, dy, rot, at) => {
    tl.to(el, { svgOrigin: origin, opacity: 1, x: dx, y: dy, scaleX: 1.18, scaleY: 0.86, rotation: rot, duration: 0.11, ease: 'power2.out' }, at)
      .to(el, { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, duration: 0.48, ease: 'elastic.out(1.3, 0.38)' });
  };

  tl.to(p.dot, { x: -465, y: -350, scaleX: 1.32, scaleY: 0.78, duration: 0.24, ease: 'power2.in' });
  bumperHit(p.K, ORIGINS.K, -26, -18, -11, '-=0.02');

  tl.to(p.dot, { x: -205, y: -355, scaleX: 1.28, scaleY: 0.82, duration: 0.2, ease: 'power1.inOut' }, '-=0.45');
  bumperHit(p.A, ORIGINS.A, 24, -22, 12, '-=0.02');

  tl.to(p.dot, { x: -28, y: -495, scaleX: 0.82, scaleY: 1.3, duration: 0.18, ease: 'power1.inOut' }, '-=0.44')
    .to(p.ringTop, { svgOrigin: ORIGINS.center, opacity: 1, scale: 1.05, rotation: 6, duration: 0.13, ease: 'power2.out' }, '-=0.02')
    .to(p.ringTop, { scale: 1, rotation: 0, duration: 0.5, ease: 'elastic.out(1.2, 0.42)' })
    .to(p.slashTop, { svgOrigin: ORIGINS['slash-t2'], opacity: 1, x: 34, y: -22, duration: 0.14, stagger: 0.03, ease: 'power2.out' }, '-=0.52')
    .to(p.slashTop, { x: 0, y: 0, duration: 0.44, stagger: 0.03, ease: 'elastic.out(1.2, 0.4)' }, '-=0.38')
    .fromTo(p.ripple1, { opacity: 0.8, scale: 0.85 }, { opacity: 0, scale: 1.38, duration: 0.55, ease: 'power2.out' }, '-=0.52');

  tl.to(p.dot, { x: -445, y: -85, scaleX: 1.3, scaleY: 0.8, duration: 0.22, ease: 'power1.inOut' }, '-=0.44');
  bumperHit(p.O, ORIGINS.O, -30, 18, -14, '-=0.02');

  tl.to(p.dot, { x: -610, y: 75, duration: 0.17, ease: 'power1.inOut' }, '-=0.42')
    .to(p.slashBottom, { svgOrigin: ORIGINS['slash-b2'], opacity: 1, x: -34, y: 24, duration: 0.13, stagger: 0.03, ease: 'power2.out' }, '-=0.02')
    .to(p.slashBottom, { x: 0, y: 0, duration: 0.44, stagger: 0.03, ease: 'elastic.out(1.2, 0.4)' })
    .to(p.ringBottom, { svgOrigin: ORIGINS.center, opacity: 1, scale: 1.05, rotation: -6, duration: 0.13, ease: 'power2.out' }, '-=0.48')
    .to(p.ringBottom, { scale: 1, rotation: 0, duration: 0.5, ease: 'elastic.out(1.2, 0.42)' }, '-=0.36');

  tl.to(p.dot, { x: -165, y: -88, scaleX: 1.35, scaleY: 0.78, duration: 0.2, ease: 'power2.inOut' }, '-=0.46');
  bumperHit(p.S, ORIGINS.S, 24, 14, 11, '-=0.02');

  tl.to(p.dot, { x: 250, y: -150, scale: 1.32, duration: 0.22, ease: 'power2.out' }, '-=0.40')
    .to(p.hubLetters, { opacity: 1, y: -14, scaleY: 1.18, scaleX: 0.9, duration: 0.16, stagger: 0.065, ease: 'power2.out' }, '-=0.14')
    .to(p.hubLetters, { y: 0, scaleY: 1, scaleX: 1, duration: 0.52, stagger: 0.065, ease: 'elastic.out(1.25, 0.4)' }, '-=0.06')
    .to(p.bar, { scaleX: 1, opacity: 1, duration: 0.34, ease: 'back.out(1.8)' }, '-=0.42')
    .fromTo(p.ripple2, { opacity: 0.7, scale: 0.92 }, { opacity: 0, scale: 1.44, duration: 0.55, ease: 'power2.out' }, '-=0.48');

  tl.to(p.dot, { x: 0, y: -48, scale: 1.1, duration: 0.22, ease: 'power2.out' }, '-=0.46')
    .to(p.dot, { x: 0, y: 0, scaleX: 1, scaleY: 1, scale: 1, duration: 0.52, ease: 'bounce.out' })
    .to(p.aura, { scale: 1.18, opacity: 0.96, duration: 0.25, ease: 'power2.out' }, '-=0.48')
    .to(p.aura, { scale: 1, opacity: 0.72, duration: 0.7, ease: 'sine.inOut' });

  tl.to({}, { duration: 1.85 });

  tl.to(p.allSvg, { opacity: 0.22, duration: 0.35, ease: 'power2.inOut' })
    .to(p.hubLetters, { opacity: 0.28, duration: 0.35, ease: 'power2.inOut' }, '<');

  return tl;
}

function buildV04Morph(gsap, p) {
  const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.2 });

  tl.set(p.ringTop, { svgOrigin: ORIGINS.center, scale: 0.14, rotation: -180, opacity: 0 });
  tl.set(p.ringBottom, { svgOrigin: ORIGINS.center, scale: 0.14, rotation: 180, opacity: 0 });
  tl.set(p.letters, { svgOrigin: ORIGINS.center, scaleX: 0.08, scaleY: 1.55, skewX: 28, opacity: 0 });
  tl.set(p.slashTop, { svgOrigin: ORIGINS['slash-t2'], scaleX: 0.05, x: -160, y: 110, opacity: 0 });
  tl.set(p.slashBottom, { svgOrigin: ORIGINS['slash-b2'], scaleX: 0.05, x: 160, y: -110, opacity: 0 });
  tl.set(p.dot, { svgOrigin: ORIGINS.center, scale: 0.1, rotation: -180, opacity: 0 });
  tl.set(p.bridge, { scaleY: 0, opacity: 0, transformOrigin: 'top center' });
  tl.set(p.hubLetters, { opacity: 0, scaleX: 0.15, skewX: -22, x: -18 });
  tl.set(p.bar, { scaleX: 0, opacity: 0 });
  tl.set([p.kicker, p.sub], { opacity: 0, y: 8 });

  tl.to(p.aura, { scale: 1.32, opacity: 0.95, duration: 0.75, ease: 'power2.inOut' })
    .to([p.ringTop, p.ringBottom], { scale: 1, rotation: 0, opacity: 1, duration: 1.05, ease: 'expo.out' }, '<')
    .fromTo(p.ripple1, { opacity: 0.7, scale: 0.4 }, { opacity: 0, scale: 1.34, duration: 0.95, ease: 'expo.out' }, '<');

  tl.to(p.letters, { scaleX: 1, scaleY: 1, skewX: 0, opacity: 1, duration: 0.82, stagger: 0.08, ease: 'power4.out' }, '-=0.72')
    .to(p.dot, { scale: 1, rotation: 0, opacity: 1, duration: 0.7, ease: 'back.out(1.8)' }, '-=0.52');

  tl.to(p.slashTop, { scaleX: 1, x: 0, y: 0, opacity: 1, duration: 0.62, stagger: 0.07, ease: 'expo.out' }, '-=0.56')
    .to(p.slashBottom, { scaleX: 1, x: 0, y: 0, opacity: 1, duration: 0.62, stagger: 0.07, ease: 'expo.out' }, '-=0.58')
    .to(p.bridge, { scaleY: 1, opacity: 1, duration: 0.55, ease: 'expo.out' }, '-=0.45')
    .to(p.hubLetters, { opacity: 1, scaleX: 1, skewX: 0, x: 0, duration: 0.72, stagger: 0.08, ease: 'power4.out' }, '-=0.46')
    .to(p.bar, { scaleX: 1, opacity: 1, duration: 0.52, ease: 'expo.out' }, '-=0.45')
    .to([p.kicker, p.sub], { opacity: 1, y: 0, duration: 0.45, stagger: 0.08, ease: 'power3.out' }, '-=0.42')
    .to(p.aura, { scale: 1, opacity: 0.7, duration: 0.75, ease: 'sine.inOut' }, '-=0.35');

  tl.to(p.ringTop, { rotation: 8, scale: 1.025, duration: 1.05, ease: 'sine.inOut' })
    .to(p.ringBottom, { rotation: -8, scale: 1.025, duration: 1.05, ease: 'sine.inOut' }, '<')
    .to([p.ringTop, p.ringBottom], { rotation: 0, scale: 1, duration: 1.05, ease: 'sine.inOut' });

  tl.to(p.hubLetters, { opacity: 0, scaleX: 0.25, skewX: 18, x: 14, duration: 0.42, stagger: 0.04, ease: 'power3.in' })
    .to([p.bridge, p.bar, p.kicker, p.sub], { opacity: 0, duration: 0.35, ease: 'power2.in' }, '<')
    .to([...p.slashTop, ...p.slashBottom], { opacity: 0, scaleX: 0.1, duration: 0.38, ease: 'power2.in' }, '-=0.3')
    .to([...p.letters, p.dot], { opacity: 0, scaleX: 0.1, skewX: -24, duration: 0.42, ease: 'power3.in' }, '-=0.32')
    .to([p.ringTop, p.ringBottom], { scale: 0.18, rotation: (i) => (i === 0 ? 150 : -150), opacity: 0, duration: 0.52, ease: 'power3.in' }, '-=0.32');

  return tl;
}

function buildV05RetroCartoon(gsap, p) {
  const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.22 });

  tl.set(p.K, { svgOrigin: ORIGINS.K });
  tl.set(p.A, { svgOrigin: ORIGINS.A });
  tl.set(p.O, { svgOrigin: ORIGINS.O });
  tl.set(p.S, { svgOrigin: ORIGINS.S });
  tl.set(p.dot, { svgOrigin: ORIGINS.dot });
  tl.set([p.ringTop, p.ringBottom], { svgOrigin: ORIGINS.center });

  tl.to(p.allSvg, { scaleX: 1.18, scaleY: 0.78, y: 42, duration: 0.24, ease: 'power2.in' })
    .to(p.hubLetters, { scaleX: 1.14, scaleY: 0.8, y: 6, duration: 0.24, ease: 'power2.in' }, '<');

  tl.to(p.ringTop, { scaleX: 0.9, scaleY: 1.14, y: -32, rotation: -14, duration: 0.24, ease: 'power2.out' })
    .to(p.ringBottom, { scaleX: 0.9, scaleY: 1.14, y: -18, rotation: 14, duration: 0.24, ease: 'power2.out' }, '<')
    .to([p.ringTop, p.ringBottom], { scaleX: 1, scaleY: 1, y: 0, rotation: 0, duration: 0.78, ease: 'elastic.out(1.35, 0.36)' });

  const letterHop = (el, tilt, at) => {
    tl.to(el, { y: -135, scaleX: 0.78, scaleY: 1.28, rotation: tilt, duration: 0.22, ease: 'power2.out' }, at)
      .to(el, { y: 18, scaleX: 1.22, scaleY: 0.8, rotation: -tilt * 0.45, duration: 0.16, ease: 'power2.in' })
      .to(el, { y: 0, scaleX: 1, scaleY: 1, rotation: 0, duration: 0.58, ease: 'elastic.out(1.4, 0.34)' });
  };

  letterHop(p.K, -14, '-=0.98');
  letterHop(p.A, 13, '-=0.84');
  letterHop(p.O, -12, '-=0.72');
  letterHop(p.S, 14, '-=0.60');

  tl.to(p.slashTop, { svgOrigin: ORIGINS['slash-t2'], x: 42, y: -34, scale: 1.18, rotation: 10, duration: 0.18, stagger: 0.04, ease: 'back.out(2.5)' }, '-=0.68')
    .to(p.slashTop, { x: 0, y: 0, scale: 1, rotation: 0, duration: 0.56, stagger: 0.04, ease: 'elastic.out(1.2, 0.38)' }, '-=0.46')
    .to(p.slashBottom, { svgOrigin: ORIGINS['slash-b2'], x: -42, y: 34, scale: 1.18, rotation: -10, duration: 0.18, stagger: 0.04, ease: 'back.out(2.5)' }, '-=0.64')
    .to(p.slashBottom, { x: 0, y: 0, scale: 1, rotation: 0, duration: 0.56, stagger: 0.04, ease: 'elastic.out(1.2, 0.38)' }, '-=0.42');

  tl.to(p.dot, { y: -155, scaleX: 0.8, scaleY: 1.32, duration: 0.22, ease: 'power2.out' }, '-=0.58')
    .to(p.dot, { y: 0, scaleX: 1.24, scaleY: 0.76, duration: 0.26, ease: 'bounce.out' })
    .to(p.dot, { scaleX: 1, scaleY: 1, duration: 0.35, ease: 'elastic.out(1.3, 0.4)' });

  tl.to(p.hubLetters, { y: -18, scaleX: 0.84, scaleY: 1.26, rotation: (i) => (i % 2 === 0 ? -7 : 7), duration: 0.2, stagger: 0.075, ease: 'power2.out' }, '-=0.68')
    .to(p.hubLetters, { y: 0, scaleX: 1, scaleY: 1, rotation: 0, duration: 0.65, stagger: 0.075, ease: 'elastic.out(1.35, 0.36)' }, '-=0.42')
    .to(p.bar, { scaleX: 1.18, duration: 0.18, ease: 'power2.out' }, '-=0.55')
    .to(p.bar, { scaleX: 1, duration: 0.45, ease: 'elastic.out(1.2, 0.4)' }, '-=0.37');

  tl.to({}, { duration: 1.55 });
  return tl;
}

// ==========================================================================
// V06 EXPLOIT — CHOREOGRAPHED ENTRANCE + CONTINUOUS LIVING LOOP (NO DISAPPEAR)
// ==========================================================================
function buildV06Exploit(gsap, p) {
  const master = gsap.timeline();

  // Set exact SVG pivots once
  gsap.set([p.ringTop, p.ringBottom], { svgOrigin: ORIGINS.center });
  gsap.set(p.K, { svgOrigin: ORIGINS.K });
  gsap.set(p.A, { svgOrigin: ORIGINS.A });
  gsap.set(p.O, { svgOrigin: ORIGINS.O });
  gsap.set(p.S, { svgOrigin: ORIGINS.S });
  gsap.set(p.dot, { svgOrigin: ORIGINS.dot });
  gsap.set(p.slashTop, { svgOrigin: ORIGINS['slash-t2'] });
  gsap.set(p.slashBottom, { svgOrigin: ORIGINS['slash-b2'] });

  // ----- PHASE 1: SYFY ~45s INSPIRED CHUNKY ELASTIC ENTRANCE (RUNS ONCE ON LOAD) -----
  const intro = gsap.timeline();
  intro.set(p.ringTop, { opacity: 0, x: -64, rotation: -24, scale: 0.82 });
  intro.set(p.ringBottom, { opacity: 0, x: 64, rotation: 24, scale: 0.82 });
  intro.set([p.K, p.S], { opacity: 0, y: -38, x: -32, rotation: -10 });
  intro.set([p.A, p.O], { opacity: 0, y: 38, x: 32, rotation: 10 });
  intro.set(p.slashTop, { opacity: 0, x: 90, y: -54, scale: 0.72 });
  intro.set(p.slashBottom, { opacity: 0, x: -90, y: 54, scale: 0.72 });
  intro.set(p.dot, { opacity: 0, scale: 0.18, y: -56 });
  if (p.bridge) intro.set(p.bridge, { scaleY: 0, opacity: 0, transformOrigin: 'top center' });
  intro.set(p.hubLetters, { opacity: 0, y: -34, scaleX: 1.24, scaleY: 0.68, rotation: (i) => (i % 2 === 0 ? -9 : 9) });
  if (p.bar) intro.set(p.bar, { scaleX: 0, opacity: 0 });
  intro.set([p.kicker, p.sub].filter(Boolean), { opacity: 0, x: -12 });
  if (p.restricted) intro.set(p.restricted, { opacity: 0, x: 16, scale: 0.94 });
  if (p.googleBtn) intro.set(p.googleBtn, { opacity: 0, y: 14, scale: 0.96 });
  if (p.requestBtn) intro.set(p.requestBtn, { opacity: 0, y: 14, scaleX: 0.96, scaleY: 1.04 });

  // 1. SYFY kinetic drop & elastic slam on KA/OS
  intro
    .to([p.ringTop, p.ringBottom], { opacity: 1, x: 0, rotation: 0, scale: 1, duration: 0.36, stagger: 0.04, ease: 'back.out(1.7)' }, 0)
    .fromTo(p.ripple1, { opacity: 0.65, scale: 0.84 }, { opacity: 0, scale: 1.34, duration: 0.44, ease: 'expo.out' }, 0.02)
    .to([p.K, p.A, p.O, p.S], { opacity: 1, x: 0, y: 0, rotation: 0, duration: 0.32, stagger: 0.035, ease: 'back.out(1.9)' }, 0.08)
    .to(p.dot, { opacity: 1, scale: 1, y: 0, duration: 0.36, ease: 'bounce.out' }, 0.16)
    .to(p.slashTop, { opacity: 1, x: 0, y: 0, scale: 1, duration: 0.24, stagger: 0.03, ease: 'back.out(2.1)' }, 0.16)
    .to(p.slashBottom, { opacity: 1, x: 0, y: 0, scale: 1, duration: 0.24, stagger: 0.03, ease: 'back.out(2.1)' }, 0.18);

  // 2. Vertical SYFY beam drop on bridge + Heavy Elastic Surprise Slam on HUB!
  if (p.bridge) intro.to(p.bridge, { scaleY: 1, opacity: 1, duration: 0.22, ease: 'expo.out' }, 0.14);
  intro
    .to(p.hubLetters, { opacity: 1, y: 4, scaleX: 1.18, scaleY: 0.78, rotation: 0, duration: 0.16, stagger: 0.04, ease: 'power3.in' }, 0.18)
    .to(p.hubLetters, { y: 0, scaleX: 1, scaleY: 1, duration: 0.46, stagger: 0.04, ease: 'elastic.out(1.25, 0.4)' }, 0.34);
  if (p.bar) intro.to(p.bar, { scaleX: 1, opacity: 1, duration: 0.28, ease: 'expo.out' }, 0.24);
  const wordMeta = [p.kicker, p.sub].filter(Boolean);
  if (wordMeta.length) intro.to(wordMeta, { opacity: 1, x: 0, duration: 0.26, stagger: 0.04, ease: 'power2.out' }, 0.22);

  // 3. Integrated ACCESS RESTRICTED + Exploit Skull synchronized pulse
  if (p.restricted) {
    intro.to(p.restricted, { opacity: 1, x: 0, scale: 1, duration: 0.34, ease: 'back.out(1.6)' }, 0.2);
  }
  if (p.skull) {
    intro
      .to(p.skull, { scale: 1.2, rotation: -8, duration: 0.14, ease: 'power2.out' }, 0.36)
      .to(p.skull, { scale: 1, rotation: 0, duration: 0.42, ease: 'elastic.out(1.2, 0.42)' }, 0.5);
  }

  // 4. Rail energy sweep + Coordinated Buttons Entrance (Google -> Request Access)
  if (p.railPulse) {
    intro.fromTo(p.railPulse, { x: -180, opacity: 0.9 }, { x: 740, opacity: 0, duration: 0.58, ease: 'power2.inOut' }, 0.24);
  }
  if (p.googleBtn) {
    intro.to(p.googleBtn, {
      opacity: 1,
      y: 0,
      scale: 1,
      duration: 0.42,
      ease: 'back.out(1.65)',
      clearProps: 'scale',
    }, 0.26);
  }
  if (p.requestBtn) {
    intro.to(p.requestBtn, {
      opacity: 1,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      duration: 0.42,
      ease: 'back.out(1.65)',
      clearProps: 'scaleX,scaleY',
    }, 0.345);
  }

  // ----- PHASE 2: LIVING CONTINUOUS LOOP (LOGO & HUB ALWAYS VISIBLE & BONDED) -----
  const loop = gsap.timeline({ repeat: -1, repeatDelay: 0.55 });

  // Hold calmly first so entrance breathes
  loop.to({}, { duration: 1.3 });

  // Beat A: Anticipation recoil on slashes & rings + elastic snap + aura pulse
  loop
    .to(p.slashTop, { x: 24, y: -16, duration: 0.14, stagger: 0.025, ease: 'power2.in' })
    .to(p.slashBottom, { x: -24, y: 16, duration: 0.14, stagger: 0.025, ease: 'power2.in' }, '<')
    .to(p.ringTop, { rotation: -4, scale: 0.97, duration: 0.16, ease: 'power2.in' }, '<')
    .to(p.ringBottom, { rotation: 4, scale: 0.97, duration: 0.16, ease: 'power2.in' }, '<')
    .to([...p.slashTop, ...p.slashBottom], { x: 0, y: 0, duration: 0.44, stagger: 0.02, ease: 'elastic.out(1.2, 0.44)' })
    .to([p.ringTop, p.ringBottom], { rotation: 0, scale: 1, duration: 0.52, ease: 'elastic.out(1.1, 0.46)' }, '<')
    .fromTo(p.ripple1, { opacity: 0.52, scale: 0.88 }, { opacity: 0, scale: 1.32, duration: 0.58, ease: 'power2.out' }, '<')
    .to(p.aura, { scale: 1.14, opacity: 0.92, duration: 0.25, ease: 'power2.out' }, '<')
    .to(p.aura, { scale: 1, opacity: 0.7, duration: 0.65, ease: 'sine.inOut' });

  // Beat B: Surprise HUB Elastic Pop (dot hops -> energy crosses bridge -> H-U-B squash & spring!)
  loop
    .to(p.dot, { y: -38, scaleX: 0.86, scaleY: 1.2, duration: 0.15, ease: 'power2.out' }, '-=0.52')
    .to(p.dot, { y: 0, scaleX: 1, scaleY: 1, duration: 0.44, ease: 'bounce.out' })
    .to(p.bridge, { scaleY: 1.14, opacity: 1, duration: 0.14, ease: 'power2.out' }, '-=0.44')
    .to(p.bridge, { scaleY: 1, opacity: 0.9, duration: 0.34, ease: 'elastic.out(1.1, 0.48)' })
    .to(p.hubLetters, { y: 4, scaleX: 1.16, scaleY: 0.8, duration: 0.11, stagger: 0.04, ease: 'power2.in' }, '-=0.48')
    .to(p.hubLetters, { y: -10, scaleX: 0.92, scaleY: 1.14, duration: 0.16, stagger: 0.045, ease: 'power2.out' })
    .to(p.hubLetters, { y: 0, scaleX: 1, scaleY: 1, duration: 0.54, stagger: 0.045, ease: 'elastic.out(1.25, 0.4)' });
  if (p.bar) {
    loop
      .to(p.bar, { scaleX: 1.18, duration: 0.16, ease: 'power2.out' }, '-=0.58')
      .to(p.bar, { scaleX: 1, duration: 0.44, ease: 'elastic.out(1.15, 0.44)' }, '-=0.42');
  }

  // Beat C: Exploit Skull micro-nod + Signal bars ripple
  if (p.skull) {
    loop
      .to(p.skull, { scale: 1.15, rotation: -6, duration: 0.15, ease: 'power2.out' }, '-=0.54')
      .to(p.skull, { scale: 1, rotation: 0, duration: 0.46, ease: 'elastic.out(1.2, 0.45)' });
  }
  if (p.signalBars.length > 0) {
    loop
      .to(p.signalBars, { scaleX: 1.35, opacity: 1, duration: 0.16, stagger: 0.05, ease: 'power2.out' }, '-=0.52')
      .to(p.signalBars, { scaleX: 1, opacity: (i) => [0.72, 0.55, 0.35][i] ?? 0.5, duration: 0.36, stagger: 0.05, ease: 'sine.out' }, '-=0.34');
  }

  // Beat D: Rail pulse -> Synchronized Button Idle Micro-Sheen (stable hitbox, zero layout shift)
  if (p.railPulse) {
    loop.fromTo(p.railPulse, { x: -180, opacity: 0.88 }, { x: 860, opacity: 0, duration: 0.78, ease: 'power2.inOut' }, '-=0.36');
  }
  if (p.googleSheen) {
    loop.fromTo(p.googleSheen, { xPercent: -130, opacity: 0.9 }, { xPercent: 340, opacity: 0, duration: 0.72, ease: 'power2.inOut' }, '-=0.52');
  }
  if (p.googleArrow) {
    loop
      .to(p.googleArrow, { x: 4, duration: 0.18, ease: 'power2.out' }, '-=0.58')
      .to(p.googleArrow, { x: 0, duration: 0.36, ease: 'elastic.out(1.1, 0.5)' }, '-=0.4');
  }
  if (p.requestSheen) {
    loop.fromTo(p.requestSheen, { xPercent: -130, opacity: 0.85 }, { xPercent: 340, opacity: 0, duration: 0.72, ease: 'power2.inOut' }, '-=0.54');
  }
  if (p.requestIcon) {
    loop
      .to(p.requestIcon, { rotation: -10, scale: 1.1, duration: 0.16, ease: 'power2.out' }, '-=0.58')
      .to(p.requestIcon, { rotation: 0, scale: 1, duration: 0.42, ease: 'elastic.out(1.2, 0.45)' }, '-=0.42');
  }

  // Beat E: Calm hold + signature subtle Exploit signal-shift snap (WCAG 2.3.1 safe, no flash)
  loop
    .to({}, { duration: 1.1 })
    .to([p.K, p.S], { x: 18, duration: 0.085, ease: 'power2.inOut' })
    .to([p.A, p.O], { x: -16, duration: 0.085, ease: 'power2.inOut' }, '<')
    .to([p.K, p.A, p.O, p.S], { x: 0, duration: 0.28, ease: 'expo.out' })
    .to({}, { duration: 0.85 });

  master.add(intro).add(loop, '+=0.05');
  return master;
}

const BUILDERS = {
  v01: buildV01Surprise,
  v02: buildV02Magnetic,
  v03: buildV03Pinball,
  v04: buildV04Morph,
  v05: buildV05RetroCartoon,
  v06: buildV06Exploit,
};

// ==========================================================================
// BUTTON HOVER (MAGNETIC + ELASTIC) & CLICK (SQUASH & STRETCH) ENGINE
// ==========================================================================
function attachButtonInteractions(gsap, getIsPaused) {
  const buttons = [
    document.getElementById('kaos-google-auth'),
    document.getElementById('kaos-request-access-btn'),
  ].filter(Boolean);

  if (!gsap || buttons.length === 0) return;
  const finePointer = window.matchMedia('(pointer: fine)');

  for (const btn of buttons) {
    if (btn.dataset.motionBound === '1') continue;
    btn.dataset.motionBound = '1';

    const pulseRing = btn.querySelector('.kaos-btn-pulse');
    const sheen = btn.querySelector('.kaos-btn-sheen');
    const quickX = gsap.quickTo(btn, 'x', { duration: 0.26, ease: 'power3.out' });
    const quickY = gsap.quickTo(btn, 'y', { duration: 0.26, ease: 'power3.out' });

    btn.addEventListener('pointerenter', () => {
      if (getIsPaused() || btn.disabled) return;
      gsap.to(btn, { scale: 1.018, duration: 0.26, ease: 'back.out(2.2)', overwrite: 'auto' });
      if (sheen) {
        gsap.fromTo(sheen, { xPercent: -130, opacity: 0.9 }, { xPercent: 340, opacity: 0, duration: 0.56, ease: 'power2.out', overwrite: true });
      }
    });

    btn.addEventListener('pointermove', (e) => {
      if (getIsPaused() || btn.disabled || !finePointer.matches) return;
      const rect = btn.getBoundingClientRect();
      const relX = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
      const relY = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
      quickX(Math.max(-3.5, Math.min(3.5, relX * 3.5)));
      quickY(Math.max(-2, Math.min(2, relY * 2)));
    });

    btn.addEventListener('pointerleave', () => {
      quickX(0);
      quickY(0);
      if (!getIsPaused()) {
        gsap.to(btn, { scale: 1, scaleX: 1, scaleY: 1, duration: 0.42, ease: 'elastic.out(1.1, 0.5)', overwrite: 'auto' });
      } else {
        gsap.set(btn, { x: 0, y: 0, scale: 1, scaleX: 1, scaleY: 1 });
      }
    });

    const isGoogleBtn = btn.id === 'kaos-google-auth';

    btn.addEventListener('pointerdown', () => {
      if (getIsPaused() || btn.disabled) return;
      if (isGoogleBtn) {
        // Uniform scale preserves the official 4-color Google logo geometry without distortion
        gsap.to(btn, { scale: 0.975, duration: 0.08, ease: 'power2.out', overwrite: 'auto' });
      } else {
        gsap.to(btn, { scaleX: 1.032, scaleY: 0.93, duration: 0.08, ease: 'power2.out', overwrite: 'auto' });
      }
      if (pulseRing) {
        gsap.fromTo(pulseRing, { opacity: 0.78, scale: 0.98 }, { opacity: 0, scale: 1.045, duration: 0.38, ease: 'power2.out', overwrite: true });
      }
    });

    btn.addEventListener('pointerup', () => {
      if (getIsPaused()) return;
      if (isGoogleBtn) {
        gsap.to(btn, { scale: 1.01, duration: 0.44, ease: 'elastic.out(1.2, 0.45)', overwrite: 'auto' });
      } else {
        gsap.to(btn, { scaleX: 1, scaleY: 1, scale: 1.01, duration: 0.46, ease: 'elastic.out(1.25, 0.42)', overwrite: 'auto' });
      }
    });
  }
}

export async function mountKaosMotion({ containerId = 'kaos-emblem-slot', initialVariant = 'v06' } = {}) {
  const container = document.getElementById(containerId);
  if (!container) throw new Error(`Container #${containerId} não encontrado.`);

  const svgMarkup = await fetchOriginalSvg();
  container.innerHTML = svgMarkup;
  const svgEl = container.querySelector('svg');
  if (svgEl) {
    svgEl.classList.add('kaos-emblem-svg');
    svgEl.setAttribute('role', 'img');
    svgEl.setAttribute('aria-label', 'Logotipo oficial KAOS');
  }

  const gsap = window.gsap;
  const parts = getParts(container);
  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const toggleBtn = document.getElementById('kaos-motion-toggle');
  const toggleLabel = document.getElementById('kaos-motion-toggle-label');
  const variantTagEl = document.getElementById('kaos-variant-tag');

  let currentId = VARIANTS[initialVariant] ? initialVariant : 'v06';
  let timeline = null;
  let userPaused = false;
  let externallyPaused = false;
  let reducedMotion = mqReduce.matches;

  const isMotionPaused = () => userPaused || reducedMotion || externallyPaused;

  function syncToggleUI() {
    const paused = userPaused || reducedMotion;
    document.body.classList.toggle('motion-paused', paused);
    if (toggleLabel) {
      toggleLabel.textContent = paused ? 'Reproduzir animação' : 'Pausar animação';
    }
  }

  function applyVariant(id) {
    const key = VARIANTS[id] ? id : 'v06';
    currentId = key;
    document.documentElement.dataset.motionVariant = key;

    if (variantTagEl) {
      variantTagEl.textContent = `MOTION // ${VARIANTS[key].tag}`;
    }

    if (timeline) {
      timeline.kill();
      timeline = null;
    }

    if (!gsap) {
      syncToggleUI();
      return;
    }

    resetAll(gsap, parts);

    if (reducedMotion) {
      syncToggleUI();
      return;
    }

    const builder = BUILDERS[key] || buildV06Exploit;
    timeline = builder(gsap, parts);
    if (isMotionPaused() || document.hidden) {
      timeline.pause();
    }
    syncToggleUI();
  }

  function setPaused(paused) {
    userPaused = Boolean(paused);
    if (timeline) {
      if (isMotionPaused()) timeline.pause();
      else if (!document.hidden) timeline.play();
    }
    syncToggleUI();
  }

  function setExternalPause(paused) {
    externallyPaused = Boolean(paused);
    if (timeline) {
      if (isMotionPaused()) timeline.pause();
      else if (!document.hidden) timeline.play();
    }
  }

  function replay() {
    if (reducedMotion) return;
    userPaused = false;
    if (timeline) timeline.restart(true);
    else applyVariant(currentId);
    syncToggleUI();
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      if (reducedMotion) {
        reducedMotion = false;
        userPaused = false;
        applyVariant(currentId);
        return;
      }
      setPaused(!userPaused);
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (!timeline) return;
    if (document.hidden) timeline.pause();
    else if (!isMotionPaused()) timeline.play();
  });

  mqReduce.addEventListener?.('change', (e) => {
    reducedMotion = e.matches;
    applyVariant(currentId);
  });

  attachButtonInteractions(gsap, isMotionPaused);
  applyVariant(currentId);

  return {
    getVariant: () => currentId,
    setVariant: applyVariant,
    pause: () => setPaused(true),
    play: () => setPaused(false),
    setExternalPause,
    replay,
    isReduced: () => reducedMotion,
  };
}
