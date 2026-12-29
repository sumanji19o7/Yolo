// Shared project-wide text effects:
// 1. React Bits <GradientText /> (vanilla JS port)
// 2. Slow left-to-right load reveal on every text element
//
// Add data-no-effect to any element to opt it out.

const TEXT_EFFECTS_CONFIG = {
  // GradientText settings
  colors: ['#5227FF', '#FF9FFC', '#B497CF'],
  animationSpeed: 8,
  variant: 'flow', // 'linear' | 'flow' | 'conic'
  angle: 90,
  direction: null, // optional: 'horizontal' | 'vertical' | 'diagonal'
  scale: 3,
  yoyo: true,
  glow: 0.4,
  showBorder: false,
  borderWidth: 1.5,
  pauseOnHover: false,
  followPointer: false,
  respectReducedMotion: false,

  // Left-to-right reveal settings
  revealDuration: 2.8, // seconds
  revealDelay: 0.15,   // seconds before the first element starts revealing
  revealStagger: 0.18  // extra delay in seconds between consecutive elements
};

(function setupTextEffects(config) {
  const VARIANTS = ['linear', 'flow', 'conic'];
  const ANGLES = { horizontal: 90, vertical: 180, diagonal: 135 };
  const TAU = Math.PI * 2;
  const TEXT_SELECTOR = [
    '.gradient-text',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'p', 'li', 'blockquote',
    'a', 'button', 'label',
    'figcaption', 'summary',
    'td', 'th', 'dt', 'dd',
    'span'
  ].join(', ');

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const palette =
    config.colors.length > 1
      ? config.colors
      : [config.colors[0] ?? '#ffffff', config.colors[0] ?? '#ffffff'];

  const s = {
    colors: palette,
    speed: Math.max(0.2, config.animationSpeed),
    variant: VARIANTS.includes(config.variant) ? config.variant : 'linear',
    angle: config.direction ? (ANGLES[config.direction] ?? config.angle) : config.angle,
    scale: clamp(config.scale, 1, 6),
    yoyo: config.yoyo,
    pauseOnHover: config.pauseOnHover,
    followPointer: config.followPointer
  };

  const loop = [...palette, palette[0]];
  const glow = clamp(config.glow, 0, 1);
  const baseGradient = `linear-gradient(${s.angle}deg, ${loop.join(', ')})`;
  const reduce =
    config.respectReducedMotion &&
    (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

  const instances = [];
  let raf = 0;
  let last = 0;
  let revealIndex = 0;

  const observer = window.IntersectionObserver
    ? new IntersectionObserver(entries => {
        let shouldWake = false;
        entries.forEach(entry => {
          const item = instances.find(candidate => candidate.root === entry.target);
          if (!item) return;
          item.state.visible = entry.isIntersecting;
          if (item.state.visible) shouldWake = true;
        });
        if (shouldWake) wake();
      })
    : null;

  const paintItem = item => {
    const { root, state } = item;
    const list = s.colors;
    const cycle = state.time / s.speed;
    let image;

    if (s.variant === 'flow') {
      const blobs = list.map((color, i) => {
        const spin = cycle * TAU;
        const rate = 0.55 + ((i * 0.618) % 1) * 0.5;
        let x = 50 + 44 * Math.sin(spin * rate + i * 2.1);
        let y = 50 + 40 * Math.sin(spin * (rate * 0.83 + 0.21) + i * 1.3);
        if (i === 0) {
          x += (state.px * 100 - x) * state.pull;
          y += (state.py * 100 - y) * state.pull;
        }
        return `radial-gradient(ellipse ${(22 + 12 * s.scale).toFixed(1)}% ${(60 + 30 * s.scale).toFixed(1)}% at ${x.toFixed(2)}% ${y.toFixed(2)}%, ${color} 0%, transparent 100%)`;
      });
      image = `${blobs.join(', ')}, linear-gradient(${s.angle}deg, ${list.join(', ')})`;
    } else if (s.variant === 'conic') {
      const sway = s.yoyo ? Math.sin(cycle * Math.PI) * 50 : cycle * 360;
      const cx = 50 + (state.px * 100 - 50) * state.pull;
      const cy = 260 + (state.py * 100 - 260) * state.pull;
      image = `repeating-conic-gradient(from ${(sway - 30).toFixed(2)}deg at ${cx.toFixed(2)}% ${cy.toFixed(2)}%, ${[...list, list[0]].map((color, i) => `${color} ${((i / list.length) * 60 * (3 / s.scale)).toFixed(2)}deg`).join(', ')})`;
    } else {
      const period = 100 * s.scale;
      let offset;
      if (s.yoyo) {
        const swing = cycle % 2;
        const t = swing < 1 ? swing : 2 - swing;
        offset = (0.5 - Math.cos(Math.PI * t) / 2) * (period - 100);
      } else {
        offset = (cycle % 1) * period;
      }
      offset += (state.px - 0.5) * period * 0.5 * state.pull;
      const stops = loop.map(
        (color, i) => `${color} ${((i / (loop.length - 1)) * period - offset).toFixed(2)}%`
      );
      image = `repeating-linear-gradient(${s.angle}deg, ${stops.join(', ')})`;
    }

    root.style.setProperty('--gt-gradient', image);
  };

  const tick = now => {
    raf = 0;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    let keepGoing = false;

    for (const item of instances) {
      const { state } = item;
      const paused = reduce || (s.pauseOnHover && state.inside);
      if (!paused) state.time += dt;
      const target = s.followPointer && state.inside ? 1 : 0;
      state.pull += (target - state.pull) * (1 - Math.exp(-dt * 6));
      const stiffness = 160;
      state.vx += ((state.x - state.px) * stiffness - state.vx * 2 * Math.sqrt(stiffness)) * dt;
      state.vy += ((state.y - state.py) * stiffness - state.vy * 2 * Math.sqrt(stiffness)) * dt;
      state.px += state.vx * dt;
      state.py += state.vy * dt;
      paintItem(item);
      const settling =
        Math.abs(state.pull - target) > 0.001 || Math.abs(state.vx) + Math.abs(state.vy) > 0.001;
      if (state.visible && (!paused || settling)) {
        keepGoing = true;
      }
    }

    if (keepGoing) {
      raf = requestAnimationFrame(tick);
    }
  };

  const wake = () => {
    if (raf || instances.length === 0) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };

  const SAFE_GLOW_TAGS = new Set(['BR', 'STRONG', 'B', 'EM', 'I', 'SMALL', 'MARK', 'SUB', 'SUP', 'CODE', 'SPAN']);

  const cloneForGlow = node => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent);
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return document.createDocumentFragment();
    }
    if (node.hasAttribute('data-no-effect')) {
      return document.createDocumentFragment();
    }
    if (node.tagName === 'BR') {
      return document.createElement('br');
    }
    const copy = document.createElement(SAFE_GLOW_TAGS.has(node.tagName) ? node.tagName.toLowerCase() : 'span');
    if (typeof node.className === 'string' && node.className) {
      copy.className = node.className;
    }
    node.childNodes.forEach(child => copy.appendChild(cloneForGlow(child)));
    return copy;
  };

  const registerGradientElement = root => {
    if (!root || root.dataset.gtEnhanced === 'true') return;
    root.dataset.gtEnhanced = 'true';

    if (config.showBorder) {
      root.classList.add('gradient-text--border');
    }
    root.style.setProperty('--gt-gradient', baseGradient);
    root.style.setProperty('--gt-border', `${config.borderWidth}px`);
    root.style.setProperty('--gt-glow', glow);

    const delay = config.revealDelay + revealIndex * config.revealStagger;
    revealIndex += 1;
    root.style.setProperty('--reveal-duration', `${config.revealDuration}s`);
    root.style.setProperty('--reveal-delay', `${delay.toFixed(2)}s`);
    root.classList.add('text-reveal');

    let inner = root.querySelector(':scope > .gradient-text__inner');
    let content = inner?.querySelector(':scope > .gradient-text__content');

    if (!inner || !content) {
      inner = document.createElement('span');
      inner.className = 'gradient-text__inner';
      content = document.createElement('span');
      content.className = 'gradient-text__content';
      while (root.firstChild) {
        content.appendChild(root.firstChild);
      }
      inner.appendChild(content);
      root.appendChild(inner);
    }

    if (glow > 0 && !inner.querySelector(':scope > .gradient-text__glow')) {
      const glowEl = document.createElement('span');
      glowEl.className = 'gradient-text__glow';
      glowEl.setAttribute('aria-hidden', 'true');
      content.childNodes.forEach(child => glowEl.appendChild(cloneForGlow(child)));
      inner.appendChild(glowEl);
    }

    const state = {
      time: 0,
      inside: false,
      visible: true,
      x: 0.5,
      y: 0.5,
      px: 0.5,
      py: 0.5,
      vx: 0,
      vy: 0,
      pull: 0
    };

    const locate = event => {
      const rect = root.getBoundingClientRect();
      state.x = rect.width ? clamp((event.clientX - rect.left) / rect.width, 0, 1) : 0.5;
      state.y = rect.height ? clamp((event.clientY - rect.top) / rect.height, 0, 1) : 0.5;
    };

    root.addEventListener('pointerenter', event => {
      locate(event);
      if (!state.inside) {
        state.px = state.x;
        state.py = state.y;
      }
      state.inside = true;
      wake();
    });
    root.addEventListener('pointermove', event => {
      locate(event);
      wake();
    });
    root.addEventListener('pointerleave', () => {
      state.inside = false;
      wake();
    });

    const item = { root, state };
    instances.push(item);
    paintItem(item);
    if (observer) observer.observe(root);
  };

  const enhanceElement = el => {
    if (!el || el.closest('[data-no-effect]') || el.closest('[data-gt-enhanced="true"]')) {
      return;
    }
    if (
      el.classList.contains('gradient-text__inner') ||
      el.classList.contains('gradient-text__content') ||
      el.classList.contains('gradient-text__glow')
    ) {
      return;
    }
    if (!el.textContent || !el.textContent.trim()) {
      return;
    }

    if (el.classList.contains('gradient-text')) {
      registerGradientElement(el);
      return;
    }

    const wrapper = document.createElement('span');
    wrapper.className = 'gradient-text';
    while (el.firstChild) {
      wrapper.appendChild(el.firstChild);
    }
    el.appendChild(wrapper);
    el.dataset.gtEnhanced = 'true';
    registerGradientElement(wrapper);
  };

  const applyAll = (scope = document) => {
    const candidates = scope.querySelectorAll(TEXT_SELECTOR);
    candidates.forEach(enhanceElement);
    wake();
  };

  window.initGradientTextEffects = applyAll;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => applyAll(document), { once: true });
  } else {
    applyAll(document);
  }
})(TEXT_EFFECTS_CONFIG);
