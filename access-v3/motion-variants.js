// KAOS HUB — Motion Branding Engine V3 (6 Expressive Continuous Variants)
// Preserves 100% of the original vectorized KA/OS geometry (13 named SVG parts).
// Uses vendored GSAP (/vendor/gsap.min.js) with exact per-part svgOrigin pivots.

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
    inspiration: 'Breach retro-tech — fatiamento de precisão, burst de pacotes & caveira Exploit',
    summary: 'Trava horizontal de sinal sem flash agressivo, rajada sequencial dos 6 cortes diagonais, aquisição criptográfica de KA/OS + HUB e pulso na caveira.',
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
  };
}

function resetAll(gsap, p) {
  gsap.killTweensOf([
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
  ]);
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
  gsap.set([p.hubLetters, p.bridge, p.kicker, p.bar, p.sub, p.skull], {
    clearProps: 'all',
    opacity: 1,
    x: 0,
    y: 0,
    scale: 1,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    skewX: 0,
  });
  gsap.set(p.aura, { opacity: 0.72, scale: 1 });
  gsap.set([p.ripple1, p.ripple2], { opacity: 0, scale: 0.72 });
}

function buildV01Surprise(gsap, p) {
  const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.25 });

  // Prepare surprise staging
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

  // 1. Cheeky dot pops in first, peeks center and triggers shutter rings
  tl.to(p.dot, { opacity: 1, x: -295, y: -230, scale: 1.55, duration: 0.34, ease: 'back.out(2.8)' })
    .to(p.dot, { scale: 0.9, duration: 0.14, ease: 'power2.in' })
    .to(p.dot, { x: 0, y: 0, scale: 1.25, duration: 0.48, ease: 'elastic.out(1.2, 0.45)' })
    .to([p.ringTop, p.ringBottom], {
      opacity: 1,
      scale: 1,
      rotation: 0,
      duration: 0.72,
      stagger: 0.08,
      ease: 'elastic.out(1.05, 0.52)',
    }, '-=0.38')
    .to(p.ripple1, { opacity: 0.65, scale: 1.18, duration: 0.45, ease: 'power2.out' }, '-=0.55')
    .to(p.ripple1, { opacity: 0, scale: 1.38, duration: 0.42, ease: 'power2.out' }, '-=0.15');

  // 2. Surprise letters pop in from playful unexpected vectors
  tl.to(p.K, { opacity: 1, x: 0, y: 0, scale: 1, rotation: 0, duration: 0.52, ease: 'back.out(2.1)' }, '-=0.52')
    .to(p.A, { opacity: 1, x: 0, y: 0, scale: 1, rotation: 0, duration: 0.52, ease: 'back.out(2.1)' }, '-=0.40')
    .to(p.O, { opacity: 1, x: 0, y: 0, scale: 1, rotation: 0, duration: 0.52, ease: 'back.out(2.1)' }, '-=0.40')
    .to(p.S, { opacity: 1, x: 0, y: 0, scale: 1, rotation: 0, duration: 0.52, ease: 'back.out(2.1)' }, '-=0.40');

  // 3. Diagonal slashes shoot out like surprise speed lines
  tl.to(p.slashTop, { opacity: 1, x: 0, y: 0, scale: 1, duration: 0.36, stagger: 0.055, ease: 'back.out(2.4)' }, '-=0.34')
    .to(p.slashBottom, { opacity: 1, x: 0, y: 0, scale: 1, duration: 0.36, stagger: 0.055, ease: 'back.out(2.4)' }, '-=0.32');

  // 4. Surprise fake-out: dot zips right to kick HUB into view, then snaps home!
  tl.to(p.dot, { x: 220, y: -115, scale: 1.35, duration: 0.22, ease: 'power3.out' }, '-=0.06')
    .to(p.bridge, { scaleY: 1, opacity: 1, duration: 0.28, ease: 'back.out(2)' }, '-=0.12')
    .to(p.hubLetters, {
      opacity: 1,
      y: 0,
      scale: 1,
      rotation: 0,
      duration: 0.55,
      stagger: 0.075,
      ease: 'elastic.out(1.15, 0.48)',
    }, '-=0.16')
    .to(p.dot, { x: 0, y: 0, scale: 1, duration: 0.58, ease: 'elastic.out(1.25, 0.42)' }, '-=0.42')
    .to(p.bar, { scaleX: 1, opacity: 1, duration: 0.36, ease: 'expo.out' }, '-=0.36')
    .to([p.kicker, p.sub], { opacity: 1, x: 0, duration: 0.34, stagger: 0.06, ease: 'power2.out' }, '-=0.30')
    .to(p.aura, { scale: 1.16, opacity: 0.96, duration: 0.4, ease: 'power2.out' }, '-=0.35')
    .to(p.aura, { scale: 1, opacity: 0.72, duration: 0.8, ease: 'sine.inOut' });

  // 5. Heroic readable lockup hold (2.0s) with gentle micro-pop peek on dot
  tl.to({}, { duration: 1.45 })
    .to(p.dot, { y: -42, scale: 1.22, duration: 0.16, ease: 'power2.out' })
    .to(p.dot, { y: 0, scale: 1, duration: 0.42, ease: 'bounce.out' })
    .to({}, { duration: 0.55 });

  // 6. Clean playful exit to loop smoothly
  tl.to(p.hubLetters, { opacity: 0, y: -16, scale: 0.85, duration: 0.28, stagger: 0.04, ease: 'power2.in' })
    .to([p.bridge, p.bar, p.kicker, p.sub], { opacity: 0, duration: 0.22, ease: 'power2.in' }, '-=0.22')
    .to(p.allSvg, { opacity: 0, scale: 0.75, svgOrigin: ORIGINS.center, duration: 0.32, stagger: 0.015, ease: 'back.in(1.4)' }, '-=0.18');

  return tl;
}

function buildV02Magnetic(gsap, p) {
  const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.2 });

  // Dispersed magnetic constellation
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
  tl.set(p.hubLetters, { x: 46, opacity: 0.18, letterSpacing: '0.2em' });
  tl.set(p.bar, { scaleX: 0, opacity: 0 });
  tl.set([p.kicker, p.sub], { opacity: 0.25, x: 18 });

  // 1. Magnetic suspension hover & charge-up tension
  tl.to(p.aura, { scale: 1.28, opacity: 0.92, duration: 0.55, ease: 'sine.inOut' })
    .to([p.ringTop, p.ringBottom], { rotation: (i) => (i === 0 ? -52 : 52), duration: 0.45, ease: 'sine.inOut' }, '<')
    .to(p.letters, { scale: 1.06, opacity: 0.72, duration: 0.45, ease: 'sine.inOut' }, '<');

  // 2. Magnetic Snap! Core pulls all parts home with crisp elastic lock
  tl.to([p.ringTop, p.ringBottom], {
    x: 0,
    y: 0,
    rotation: 0,
    scale: 1,
    opacity: 1,
    duration: 0.85,
    ease: 'elastic.out(1.05, 0.46)',
  })
    .to(p.letters, {
      x: 0,
      y: 0,
      rotation: 0,
      scale: 1,
      opacity: 1,
      duration: 0.78,
      stagger: 0.045,
      ease: 'elastic.out(1.1, 0.44)',
    }, '-=0.74')
    .to([...p.slashTop, ...p.slashBottom], {
      x: 0,
      y: 0,
      rotation: 0,
      opacity: 1,
      duration: 0.68,
      stagger: 0.035,
      ease: 'back.out(2.2)',
    }, '-=0.66')
    .to(p.dot, {
      x: 0,
      y: 0,
      scale: 1,
      opacity: 1,
      duration: 0.72,
      ease: 'elastic.out(1.3, 0.4)',
    }, '-=0.62');

  // 3. Magnetic ripple & HUB pulled into tight lockup
  tl.to(p.ripple1, { opacity: 0.75, scale: 1.24, duration: 0.52, ease: 'power3.out' }, '-=0.65')
    .to(p.ripple1, { opacity: 0, scale: 1.48, duration: 0.45, ease: 'power2.out' }, '-=0.18')
    .to(p.bridge, { scaleY: 1, opacity: 1, duration: 0.42, ease: 'back.out(1.8)' }, '-=0.72')
    .to(p.hubLetters, {
      x: 0,
      opacity: 1,
      duration: 0.68,
      stagger: 0.06,
      ease: 'elastic.out(1.0, 0.5)',
    }, '-=0.68')
    .to(p.bar, { scaleX: 1, opacity: 1, duration: 0.42, ease: 'expo.out' }, '-=0.52')
    .to([p.kicker, p.sub], { opacity: 1, x: 0, duration: 0.4, stagger: 0.06, ease: 'power2.out' }, '-=0.48')
    .to(p.aura, { scale: 1, opacity: 0.74, duration: 0.6, ease: 'sine.out' }, '-=0.4');

  // 4. Subtle magnetic equilibrium breath while reading lockup
  tl.to(p.ringTop, { rotation: 3.5, duration: 0.9, ease: 'sine.inOut' })
    .to(p.ringBottom, { rotation: -3.5, duration: 0.9, ease: 'sine.inOut' }, '<')
    .to([p.ringTop, p.ringBottom], { rotation: 0, duration: 0.9, ease: 'sine.inOut' });

  // 5. Magnetic repulsion release into next cycle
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

  // Arena starts dimmed; pinball dot lights up every bumper it strikes!
  tl.set(p.allSvg, { opacity: 0.22 });
  tl.set(p.dot, { svgOrigin: ORIGINS.dot, opacity: 1, x: -760, y: -560, scale: 1.45 });
  tl.set(p.hubLetters, { opacity: 0.28, y: 0, scale: 1 });
  tl.set(p.bar, { scaleX: 0.2, opacity: 0.35 });

  const bumperHit = (el, origin, dx, dy, rot, at) => {
    tl.to(el, {
      svgOrigin: origin,
      opacity: 1,
      x: dx,
      y: dy,
      scaleX: 1.18,
      scaleY: 0.86,
      rotation: rot,
      duration: 0.11,
      ease: 'power2.out',
    }, at).to(el, {
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      duration: 0.48,
      ease: 'elastic.out(1.3, 0.38)',
    });
  };

  // Launch -> strike K
  tl.to(p.dot, { x: -465, y: -350, scaleX: 1.32, scaleY: 0.78, duration: 0.24, ease: 'power2.in' });
  bumperHit(p.K, ORIGINS.K, -26, -18, -11, '-=0.02');

  // Ricochet K -> A
  tl.to(p.dot, { x: -205, y: -355, scaleX: 1.28, scaleY: 0.82, duration: 0.2, ease: 'power1.inOut' }, '-=0.45');
  bumperHit(p.A, ORIGINS.A, 24, -22, 12, '-=0.02');

  // Ricochet A -> top-right slashes + ring-top
  tl.to(p.dot, { x: -28, y: -495, scaleX: 0.82, scaleY: 1.3, duration: 0.18, ease: 'power1.inOut' }, '-=0.44')
    .to(p.ringTop, { svgOrigin: ORIGINS.center, opacity: 1, scale: 1.05, rotation: 6, duration: 0.13, ease: 'power2.out' }, '-=0.02')
    .to(p.ringTop, { scale: 1, rotation: 0, duration: 0.5, ease: 'elastic.out(1.2, 0.42)' })
    .to(p.slashTop, { svgOrigin: ORIGINS['slash-t2'], opacity: 1, x: 34, y: -22, duration: 0.14, stagger: 0.03, ease: 'power2.out' }, '-=0.52')
    .to(p.slashTop, { x: 0, y: 0, duration: 0.44, stagger: 0.03, ease: 'elastic.out(1.2, 0.4)' }, '-=0.38')
    .fromTo(p.ripple1, { opacity: 0.8, scale: 0.85 }, { opacity: 0, scale: 1.38, duration: 0.55, ease: 'power2.out' }, '-=0.52');

  // Drop fast across center -> strike O + bottom-left slashes
  tl.to(p.dot, { x: -445, y: -85, scaleX: 1.3, scaleY: 0.8, duration: 0.22, ease: 'power1.inOut' }, '-=0.44');
  bumperHit(p.O, ORIGINS.O, -30, 18, -14, '-=0.02');

  tl.to(p.dot, { x: -610, y: 75, duration: 0.17, ease: 'power1.inOut' }, '-=0.42')
    .to(p.slashBottom, { svgOrigin: ORIGINS['slash-b2'], opacity: 1, x: -34, y: 24, duration: 0.13, stagger: 0.03, ease: 'power2.out' }, '-=0.02')
    .to(p.slashBottom, { x: 0, y: 0, duration: 0.44, stagger: 0.03, ease: 'elastic.out(1.2, 0.4)' })
    .to(p.ringBottom, { svgOrigin: ORIGINS.center, opacity: 1, scale: 1.05, rotation: -6, duration: 0.13, ease: 'power2.out' }, '-=0.48')
    .to(p.ringBottom, { scale: 1, rotation: 0, duration: 0.5, ease: 'elastic.out(1.2, 0.42)' }, '-=0.36');

  // Flipper launch -> strike S -> ricochet into HUB score bumpers!
  tl.to(p.dot, { x: -165, y: -88, scaleX: 1.35, scaleY: 0.78, duration: 0.2, ease: 'power2.inOut' }, '-=0.46');
  bumperHit(p.S, ORIGINS.S, 24, 14, 11, '-=0.02');

  tl.to(p.dot, { x: 250, y: -150, scale: 1.32, duration: 0.22, ease: 'power2.out' }, '-=0.40')
    .to(p.hubLetters, {
      opacity: 1,
      y: -14,
      scaleY: 1.18,
      scaleX: 0.9,
      duration: 0.16,
      stagger: 0.065,
      ease: 'power2.out',
    }, '-=0.14')
    .to(p.hubLetters, {
      y: 0,
      scaleY: 1,
      scaleX: 1,
      duration: 0.52,
      stagger: 0.065,
      ease: 'elastic.out(1.25, 0.4)',
    }, '-=0.06')
    .to(p.bar, { scaleX: 1, opacity: 1, duration: 0.34, ease: 'back.out(1.8)' }, '-=0.42')
    .fromTo(p.ripple2, { opacity: 0.7, scale: 0.92 }, { opacity: 0, scale: 1.44, duration: 0.55, ease: 'power2.out' }, '-=0.48');

  // Final arc: dot drops home into its socket with authentic bounce
  tl.to(p.dot, { x: 0, y: -48, scale: 1.1, duration: 0.22, ease: 'power2.out' }, '-=0.46')
    .to(p.dot, { x: 0, y: 0, scaleX: 1, scaleY: 1, scale: 1, duration: 0.52, ease: 'bounce.out' })
    .to(p.aura, { scale: 1.18, opacity: 0.96, duration: 0.25, ease: 'power2.out' }, '-=0.48')
    .to(p.aura, { scale: 1, opacity: 0.72, duration: 0.7, ease: 'sine.inOut' });

  // Hold intact brand mark clearly
  tl.to({}, { duration: 1.85 });

  // Smooth dim reset for next pinball shot
  tl.to(p.allSvg, { opacity: 0.22, duration: 0.35, ease: 'power2.inOut' })
    .to(p.hubLetters, { opacity: 0.28, duration: 0.35, ease: 'power2.inOut' }, '<');

  return tl;
}

function buildV04Morph(gsap, p) {
  const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.2 });

  // Core seed compressed state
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

  // 1. Liquid golden ring unfurl
  tl.to(p.aura, { scale: 1.32, opacity: 0.95, duration: 0.75, ease: 'power2.inOut' })
    .to([p.ringTop, p.ringBottom], {
      scale: 1,
      rotation: 0,
      opacity: 1,
      duration: 1.05,
      ease: 'expo.out',
    }, '<')
    .fromTo(p.ripple1, { opacity: 0.7, scale: 0.4 }, { opacity: 0, scale: 1.34, duration: 0.95, ease: 'expo.out' }, '<');

  // 2. Sculptural letter morph solidification
  tl.to(p.letters, {
    scaleX: 1,
    scaleY: 1,
    skewX: 0,
    opacity: 1,
    duration: 0.82,
    stagger: 0.08,
    ease: 'power4.out',
  }, '-=0.72')
    .to(p.dot, {
      scale: 1,
      rotation: 0,
      opacity: 1,
      duration: 0.7,
      ease: 'back.out(1.8)',
    }, '-=0.52');

  // 3. Sweeping parallel diagonal ribbons flow across into HUB
  tl.to(p.slashTop, { scaleX: 1, x: 0, y: 0, opacity: 1, duration: 0.62, stagger: 0.07, ease: 'expo.out' }, '-=0.56')
    .to(p.slashBottom, { scaleX: 1, x: 0, y: 0, opacity: 1, duration: 0.62, stagger: 0.07, ease: 'expo.out' }, '-=0.58')
    .to(p.bridge, { scaleY: 1, opacity: 1, duration: 0.55, ease: 'expo.out' }, '-=0.45')
    .to(p.hubLetters, {
      opacity: 1,
      scaleX: 1,
      skewX: 0,
      x: 0,
      duration: 0.72,
      stagger: 0.08,
      ease: 'power4.out',
    }, '-=0.46')
    .to(p.bar, { scaleX: 1, opacity: 1, duration: 0.52, ease: 'expo.out' }, '-=0.45')
    .to([p.kicker, p.sub], { opacity: 1, y: 0, duration: 0.45, stagger: 0.08, ease: 'power3.out' }, '-=0.42')
    .to(p.aura, { scale: 1, opacity: 0.7, duration: 0.75, ease: 'sine.inOut' }, '-=0.35');

  // 4. Harmonic fluid breathing cycle
  tl.to(p.ringTop, { rotation: 8, scale: 1.025, duration: 1.05, ease: 'sine.inOut' })
    .to(p.ringBottom, { rotation: -8, scale: 1.025, duration: 1.05, ease: 'sine.inOut' }, '<')
    .to([p.ringTop, p.ringBottom], { rotation: 0, scale: 1, duration: 1.05, ease: 'sine.inOut' });

  // 5. Seamless fold back into seed
  tl.to(p.hubLetters, { opacity: 0, scaleX: 0.25, skewX: 18, x: 14, duration: 0.42, stagger: 0.04, ease: 'power3.in' })
    .to([p.bridge, p.bar, p.kicker, p.sub], { opacity: 0, duration: 0.35, ease: 'power2.in' }, '<')
    .to([...p.slashTop, ...p.slashBottom], { opacity: 0, scaleX: 0.1, duration: 0.38, ease: 'power2.in' }, '-=0.3')
    .to([...p.letters, p.dot], { opacity: 0, scaleX: 0.1, skewX: -24, duration: 0.42, ease: 'power3.in' }, '-=0.32')
    .to([p.ringTop, p.ringBottom], { scale: 0.18, rotation: (i) => (i === 0 ? 150 : -150), opacity: 0, duration: 0.52, ease: 'power3.in' }, '-=0.32');

  return tl;
}

function buildV05RetroCartoon(gsap, p) {
  const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.22 });

  // Rubber-hose anticipation squash on the whole mark
  tl.set(p.K, { svgOrigin: ORIGINS.K });
  tl.set(p.A, { svgOrigin: ORIGINS.A });
  tl.set(p.O, { svgOrigin: ORIGINS.O });
  tl.set(p.S, { svgOrigin: ORIGINS.S });
  tl.set(p.dot, { svgOrigin: ORIGINS.dot });
  tl.set([p.ringTop, p.ringBottom], { svgOrigin: ORIGINS.center });

  // 1. Deep comic anticipation crouch
  tl.to(p.allSvg, { scaleX: 1.18, scaleY: 0.78, y: 42, duration: 0.24, ease: 'power2.in' })
    .to(p.hubLetters, { scaleX: 1.14, scaleY: 0.8, y: 6, duration: 0.24, ease: 'power2.in' }, '<');

  // 2. Elastic rubber hoop rebound + playful wave-hop across K -> A -> O -> S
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

  // 3. Cartoon exclamation slashes fan outward!
  tl.to(p.slashTop, {
    svgOrigin: ORIGINS['slash-t2'],
    x: 42,
    y: -34,
    scale: 1.18,
    rotation: 10,
    duration: 0.18,
    stagger: 0.04,
    ease: 'back.out(2.5)',
  }, '-=0.68')
    .to(p.slashTop, { x: 0, y: 0, scale: 1, rotation: 0, duration: 0.56, stagger: 0.04, ease: 'elastic.out(1.2, 0.38)' }, '-=0.46')
    .to(p.slashBottom, {
      svgOrigin: ORIGINS['slash-b2'],
      x: -42,
      y: 34,
      scale: 1.18,
      rotation: -10,
      duration: 0.18,
      stagger: 0.04,
      ease: 'back.out(2.5)',
    }, '-=0.64')
    .to(p.slashBottom, { x: 0, y: 0, scale: 1, rotation: 0, duration: 0.56, stagger: 0.04, ease: 'elastic.out(1.2, 0.38)' }, '-=0.42');

  // 4. Comical double-hop on the dot + stretchy rubber-hose bounce on HUB!
  tl.to(p.dot, { y: -155, scaleX: 0.8, scaleY: 1.32, duration: 0.22, ease: 'power2.out' }, '-=0.58')
    .to(p.dot, { y: 0, scaleX: 1.24, scaleY: 0.76, duration: 0.26, ease: 'bounce.out' })
    .to(p.dot, { scaleX: 1, scaleY: 1, duration: 0.35, ease: 'elastic.out(1.3, 0.4)' });

  tl.to(p.hubLetters, {
    y: -18,
    scaleX: 0.84,
    scaleY: 1.26,
    rotation: (i) => (i % 2 === 0 ? -7 : 7),
    duration: 0.2,
    stagger: 0.075,
    ease: 'power2.out',
  }, '-=0.68')
    .to(p.hubLetters, {
      y: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      duration: 0.65,
      stagger: 0.075,
      ease: 'elastic.out(1.35, 0.36)',
    }, '-=0.42')
    .to(p.bar, { scaleX: 1.18, duration: 0.18, ease: 'power2.out' }, '-=0.55')
    .to(p.bar, { scaleX: 1, duration: 0.45, ease: 'elastic.out(1.2, 0.4)' }, '-=0.37');

  // 5. Joyful idle hold before next bounce cycle
  tl.to({}, { duration: 1.55 });

  return tl;
}

function buildV06Exploit(gsap, p) {
  const tl = gsap.timeline({ repeat: -1, repeatDelay: 0.3 });

  // Precision tactical lock-on (zero >3Hz flashing — WCAG 2.3.1 compliant)
  tl.set(p.ringTop, { svgOrigin: ORIGINS.center, opacity: 0, x: -84, rotation: -22 });
  tl.set(p.ringBottom, { svgOrigin: ORIGINS.center, opacity: 0, x: 84, rotation: 22 });
  tl.set(p.K, { svgOrigin: ORIGINS.K, opacity: 0, x: -72, skewX: -14 });
  tl.set(p.A, { svgOrigin: ORIGINS.A, opacity: 0, x: 72, skewX: 14 });
  tl.set(p.O, { svgOrigin: ORIGINS.O, opacity: 0, x: 64, skewX: -12 });
  tl.set(p.S, { svgOrigin: ORIGINS.S, opacity: 0, x: -64, skewX: 12 });
  tl.set(p.slashTop, { svgOrigin: ORIGINS['slash-t2'], opacity: 0, x: 120, y: -76 });
  tl.set(p.slashBottom, { svgOrigin: ORIGINS['slash-b2'], opacity: 0, x: -120, y: 76 });
  tl.set(p.dot, { svgOrigin: ORIGINS.dot, opacity: 0, scale: 0.2 });
  tl.set(p.bridge, { scaleY: 0, opacity: 0, transformOrigin: 'top center' });
  tl.set(p.hubLetters, { opacity: 0, x: -14, skewX: -12 });
  tl.set(p.bar, { scaleX: 0, opacity: 0 });

  // 1. Tactical perimeter acquisition (rings lock hard)
  tl.to([p.ringTop, p.ringBottom], {
    opacity: 1,
    x: 0,
    rotation: 0,
    duration: 0.48,
    stagger: 0.08,
    ease: 'expo.out',
  })
    .fromTo(p.ripple1, { opacity: 0.65, scale: 0.88 }, { opacity: 0, scale: 1.32, duration: 0.55, ease: 'expo.out' }, '<');

  // 2. Cryptographic horizontal slice acquisition of K-A-O-S
  tl.to([p.K, p.A, p.O, p.S], {
    opacity: 1,
    x: 0,
    skewX: 0,
    duration: 0.38,
    stagger: 0.075,
    ease: 'expo.out',
  }, '-=0.26')
    .to(p.dot, { opacity: 1, scale: 1, duration: 0.34, ease: 'back.out(2.2)' }, '-=0.14');

  // 3. Packet burst on the 6 diagonal slashes
  tl.to(p.slashTop, { opacity: 1, x: 0, y: 0, duration: 0.26, stagger: 0.055, ease: 'power4.out' }, '-=0.22')
    .to(p.slashBottom, { opacity: 1, x: 0, y: 0, duration: 0.26, stagger: 0.055, ease: 'power4.out' }, '-=0.22');

  // 4. Bridge + HUB terminal lock + Exploit Skull synchronized pulse!
  tl.to(p.bridge, { scaleY: 1, opacity: 1, duration: 0.3, ease: 'expo.out' }, '-=0.12')
    .to(p.hubLetters, {
      opacity: 1,
      x: 0,
      skewX: 0,
      duration: 0.36,
      stagger: 0.07,
      ease: 'expo.out',
    }, '-=0.18')
    .to(p.bar, { scaleX: 1, opacity: 1, duration: 0.32, ease: 'expo.out' }, '-=0.22');

  if (p.skull) {
    tl.to(p.skull, { scale: 1.2, rotation: -6, duration: 0.18, ease: 'power2.out' }, '-=0.26')
      .to(p.skull, { scale: 1, rotation: 0, duration: 0.44, ease: 'elastic.out(1.2, 0.45)' });
  }

  // 5. Controlled single signal-shift hiccup mid-hold (gentle, crisp, non-flashing)
  tl.to({}, { duration: 1.15 })
    .to([p.K, p.S], { x: 26, duration: 0.09, ease: 'power2.inOut' })
    .to([p.A, p.O], { x: -24, duration: 0.09, ease: 'power2.inOut' }, '<')
    .to([p.K, p.A, p.O, p.S], { x: 0, duration: 0.26, ease: 'expo.out' })
    .to({}, { duration: 1.05 });

  // 6. Clean horizontal de-sync fade for loop restart
  tl.to(p.hubLetters, { opacity: 0, x: 14, duration: 0.24, stagger: 0.03, ease: 'power2.in' })
    .to([p.bridge, p.bar], { opacity: 0, duration: 0.2, ease: 'power2.in' }, '<')
    .to(p.allSvg, { opacity: 0, x: (i) => (i % 2 === 0 ? -36 : 36), duration: 0.28, ease: 'power2.in' }, '-=0.16');

  return tl;
}

const BUILDERS = {
  v01: buildV01Surprise,
  v02: buildV02Magnetic,
  v03: buildV03Pinball,
  v04: buildV04Morph,
  v05: buildV05RetroCartoon,
  v06: buildV06Exploit,
};

export async function mountKaosMotion({ containerId = 'kaos-emblem-slot', initialVariant = 'v01' } = {}) {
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

  let currentId = VARIANTS[initialVariant] ? initialVariant : 'v01';
  let timeline = null;
  let userPaused = false;
  let reducedMotion = mqReduce.matches;

  function syncToggleUI() {
    const paused = userPaused || reducedMotion;
    document.body.classList.toggle('motion-paused', paused);
    if (toggleLabel) {
      toggleLabel.textContent = paused ? 'Reproduzir animação' : 'Pausar animação';
    }
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-label', paused ? 'Reproduzir animação da marca' : 'Pausar animação da marca');
    }
  }

  function applyVariant(id) {
    const key = VARIANTS[id] ? id : 'v01';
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

    const builder = BUILDERS[key] || buildV01Surprise;
    timeline = builder(gsap, parts);
    if (userPaused || document.hidden) {
      timeline.pause();
    }
    syncToggleUI();
  }

  function setPaused(paused) {
    userPaused = Boolean(paused);
    if (timeline) {
      if (userPaused) timeline.pause();
      else if (!reducedMotion && !document.hidden) timeline.play();
    }
    syncToggleUI();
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
    else if (!userPaused && !reducedMotion) timeline.play();
  });

  mqReduce.addEventListener?.('change', (e) => {
    reducedMotion = e.matches;
    applyVariant(currentId);
  });

  applyVariant(currentId);

  const api = {
    getVariant: () => currentId,
    setVariant: applyVariant,
    replay,
    pause: () => setPaused(true),
    play: () => setPaused(false),
    isPaused: () => userPaused || reducedMotion,
    variants: VARIANTS,
  };
  window.__KAOS_MOTION__ = api;
  return api;
}
