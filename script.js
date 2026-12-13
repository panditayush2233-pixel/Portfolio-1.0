(() => {
  const navbar = document.getElementById('navbar');
  const hero = document.getElementById('hero');
  const heroContent = document.getElementById('heroContent');
  const heroTitle = document.getElementById('heroTitle');
  const heroSubtitle = document.getElementById('heroSubtitle');
  const introOrb = document.getElementById('introOrb');
  const scrollCue = document.getElementById('scrollCue');
  const portraitStage = document.getElementById('portraitStage');
  const realPortrait = document.getElementById('realPortrait');
  const bgGlitchText = document.getElementById('bgGlitchText');
  const particleCanvas = document.getElementById('particleCanvas');
  const ambientCanvas = document.getElementById('ambientCanvas');
  const aboutSection = document.getElementById('about');
  const replayBtn = document.getElementById('replayBtn');

  const pCtx = particleCanvas.getContext('2d', { willReadFrequently: true });
  const aCtx = ambientCanvas.getContext('2d');

  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  // State
  let particles = [];
  let ambientDots = [];
  let portraitImage = null;
  let portraitReady = false;
  let animPhase = 'idle'; // idle | coalescing | revealed | dispersing
  let coalesceStart = 0;
  const COALESCE_DURATION = 1950;
  let scrollProgress = 0;
  let mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  let timers = [];

  function clearAllTimers() {
    timers.forEach((id) => clearTimeout(id));
    timers = [];
  }

  function schedule(fn, ms) {
    const id = setTimeout(fn, ms);
    timers.push(id);
    return id;
  }

  // Fit hero text strictly on a SINGLE line (never wraps Y of UPADHYAY)
  function fitHeroText() {
    heroTitle.style.fontSize = '';
    const maxWidth = window.innerWidth * 0.9;
    const computed = parseFloat(window.getComputedStyle(heroTitle).fontSize);
    const actualWidth = heroTitle.scrollWidth;
    if (actualWidth > maxWidth && actualWidth > 0) {
      const scaled = computed * (maxWidth / actualWidth);
      heroTitle.style.fontSize = `${Math.max(18, scaled)}px`;
    }
  }

  function renderTextSpans(text, immediateIn = false) {
    heroTitle.innerHTML = '';
    const chars = [];
    for (const ch of text) {
      const span = document.createElement('span');
      span.className = ch === ' ' ? 'hero-char space' : 'hero-char';
      span.textContent = ch === ' ' ? '\u00A0' : ch;
      if (immediateIn) span.classList.add('in');
      heroTitle.appendChild(span);
      chars.push(span);
    }
    fitHeroText();
    return chars;
  }

  function resizeCanvases() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    [particleCanvas, ambientCanvas].forEach((c) => {
      c.width = Math.floor(width * dpr);
      c.height = Math.floor(height * dpr);
      c.style.width = `${width}px`;
      c.style.height = `${height}px`;
    });

    pCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    aCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    initAmbientDots();
    fitHeroText();

    if (portraitReady) {
      buildPortraitParticles();
    }
  }

  // Ambient floating subtle dust
  function initAmbientDots() {
    const count = Math.min(75, Math.floor((width * height) / 22000));
    ambientDots = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.4 + 0.4,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -Math.random() * 0.25 - 0.06,
      alpha: Math.random() * 0.35 + 0.08,
    }));
  }

  // Load portrait (uses offline base64 data URI first to avoid file:// CORS taint)
  function loadPortrait() {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      portraitImage = img;
      portraitReady = true;
      buildPortraitParticles();
    };
    if (window.PORTRAIT_DATA_URI) {
      img.src = window.PORTRAIT_DATA_URI;
      realPortrait.src = window.PORTRAIT_DATA_URI;
    } else {
      img.src = 'assets/somesh.png';
    }
  }

  // Sample particles from exact pixel positions & colors of the portrait
  function buildPortraitParticles() {
    if (!portraitImage) return;

    const rect = realPortrait.getBoundingClientRect();
    let drawH = Math.min(740, Math.max(380, height * (width <= 900 ? 0.62 : 0.76)));
    let drawW = (portraitImage.width / portraitImage.height) * drawH;
    let offsetX = (width - drawW) / 2;
    let offsetY = height * 0.48 - drawH / 2;

    if (rect.width > 40 && rect.height > 40) {
      drawW = rect.width;
      drawH = rect.height;
      offsetX = rect.left;
      offsetY = rect.top;
    }

    const sampleScale = 0.28;
    const sw = Math.max(40, Math.floor(drawW * sampleScale));
    const sh = Math.max(40, Math.floor(drawH * sampleScale));

    const off = document.createElement('canvas');
    off.width = sw;
    off.height = sh;
    const oCtx = off.getContext('2d', { willReadFrequently: true });
    oCtx.drawImage(portraitImage, 0, 0, sw, sh);

    const imgData = oCtx.getImageData(0, 0, sw, sh).data;
    const step = width < 700 ? 3 : 2;
    const nextParticles = [];

    for (let y = 0; y < sh; y += step) {
      for (let x = 0; x < sw; x += step) {
        const idx = (y * sw + x) * 4;
        const a = imgData[idx + 3];
        if (a < 45) continue;

        const r = imgData[idx];
        const g = imgData[idx + 1];
        const b = imgData[idx + 2];

        const tx = offsetX + (x / sw) * drawW;
        const ty = offsetY + (y / sh) * drawH;

        // Swirl start positions scattered outwards
        const angle = Math.random() * Math.PI * 2;
        const dist = 160 + Math.random() * Math.max(width, height) * 0.48;
        const sx = width / 2 + Math.cos(angle) * dist;
        const sy = height / 2 + Math.sin(angle) * dist;

        // Scroll disintegration drift vector
        const dx = (Math.random() - 0.5) * 320;
        const dy = -120 - Math.random() * 260;

        nextParticles.push({
          sx,
          sy,
          tx,
          ty,
          dx,
          dy,
          size: Math.random() * 1.65 + 0.95,
          delay: Math.random() * 0.34,
          color: `rgb(${r},${g},${b})`,
          alpha: Math.min(1, a / 255),
        });
      }
    }

    particles = nextParticles;
  }

  function easeOutExpo(t) {
    return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
  }

  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  // Main animation loop
  function renderLoop(now) {
    // Smooth mouse parallax
    mouse.x += (mouse.tx - mouse.x) * 0.06;
    mouse.y += (mouse.ty - mouse.y) * 0.06;
    portraitStage.style.transform = `translate3d(${mouse.x * 10}px, ${mouse.y * 8}px, 0)`;

    // 1. Ambient dust
    aCtx.clearRect(0, 0, width, height);
    for (const d of ambientDots) {
      d.x += d.vx;
      d.y += d.vy;
      if (d.y < -10) {
        d.y = height + 10;
        d.x = Math.random() * width;
      }
      if (d.x < -10) d.x = width + 10;
      if (d.x > width + 10) d.x = -10;

      aCtx.fillStyle = `rgba(255,255,255,${d.alpha})`;
      aCtx.beginPath();
      aCtx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      aCtx.fill();
    }

    // 2. Portrait dots -> real photo (and scroll disintegration)
    pCtx.clearRect(0, 0, width, height);

    if (particles.length > 0 && animPhase !== 'idle') {
      if (animPhase === 'coalescing') {
        const rawProgress = Math.min(1, (now - coalesceStart) / COALESCE_DURATION);

        // Once dots lock in (>72%), smoothly crossfade into real crisp photo & fade dots away
        if (rawProgress > 0.72) {
          realPortrait.classList.add('revealed');
          if (bgGlitchText) bgGlitchText.classList.add('visible');
        }

        const dotLayerOpacity = rawProgress > 0.76
          ? Math.max(0, 1 - (rawProgress - 0.76) / 0.24)
          : 1;

        if (dotLayerOpacity > 0.01) {
          for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            const localT = Math.max(0, Math.min(1, (rawProgress - p.delay) / (1 - p.delay)));
            const e = easeOutExpo(localT);
            const x = p.sx + (p.tx - p.sx) * e;
            const y = p.sy + (p.ty - p.sy) * e;

            pCtx.globalAlpha = p.alpha * dotLayerOpacity * Math.min(1, localT * 2.2);
            pCtx.fillStyle = p.color;
            pCtx.fillRect(x, y, p.size, p.size);
          }
          pCtx.globalAlpha = 1;
        }

        if (rawProgress >= 1) {
          animPhase = 'revealed';
        }
      } else if (animPhase === 'revealed' && scrollProgress > 0.02) {
        // Scroll-triggered dust disintegration
        const sp = Math.min(1, scrollProgress * 1.45);
        const fadeOp = String(Math.max(0, 1 - sp * 1.6));
        realPortrait.style.opacity = fadeOp;
        if (bgGlitchText) bgGlitchText.style.opacity = fadeOp;

        const dustAlpha = Math.sin(Math.min(1, sp) * Math.PI);
        if (dustAlpha > 0.01) {
          const e = easeOutCubic(sp);
          for (let i = 0; i < particles.length; i += 2) {
            const p = particles[i];
            const x = p.tx + p.dx * e;
            const y = p.ty + p.dy * e;
            pCtx.globalAlpha = p.alpha * dustAlpha * 0.9;
            pCtx.fillStyle = p.color;
            pCtx.fillRect(x, y, p.size, p.size);
          }
          pCtx.globalAlpha = 1;
        }
      } else if (animPhase === 'revealed') {
        realPortrait.style.opacity = '';
        if (bgGlitchText) bgGlitchText.style.opacity = '';
      }
    }

    requestAnimationFrame(renderLoop);
  }

  // Exact Multi-Phase Intro Sequence (matching reference video)
  function runIntroSequence() {
    clearAllTimers();
    window.scrollTo({ top: 0, behavior: 'instant' });

    // Reset state
    animPhase = 'idle';
    navbar.classList.remove('visible');
    heroContent.classList.remove('settled');
    heroSubtitle.classList.remove('visible');
    scrollCue.classList.remove('visible');
    realPortrait.classList.remove('revealed');
    if (bgGlitchText) { bgGlitchText.classList.remove('visible'); bgGlitchText.style.opacity = ''; }
    realPortrait.style.opacity = '';
        if (bgGlitchText) bgGlitchText.style.opacity = '';
    heroTitle.innerHTML = '';

    // Phase 1: Glowing center white orb appears & shoots right
    introOrb.style.transition = 'none';
    introOrb.style.opacity = '0';
    introOrb.style.transform = 'translateX(0) scale(0.2)';

    requestAnimationFrame(() => {
      introOrb.style.transition = 'opacity 0.35s ease, transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)';
      introOrb.style.opacity = '1';
      introOrb.style.transform = 'translateX(0) scale(1)';
    });

    schedule(() => {
      introOrb.style.transition = 'transform 0.55s cubic-bezier(0.7, 0, 0.2, 1), opacity 0.45s ease';
      introOrb.style.transform = 'translateX(26vw) scale(0.25)';
      introOrb.style.opacity = '0';
    }, 550);

    // Phase 2: Reveal "SOMESH UPADHYAY" on a strict single line
    schedule(() => {
      const nameChars = renderTextSpans('SOMESH UPADHYAY', false);
      nameChars.forEach((span, i) => {
        schedule(() => span.classList.add('in'), i * 42);
      });
    }, 780);

    // Phase 3: Morph letter-by-letter into "PORTFOLIO"
    schedule(() => {
      const current = Array.from(heroTitle.querySelectorAll('.hero-char'));
      current.forEach((span, i) => {
        schedule(() => span.classList.add('morph-out'), i * 24);
      });

      schedule(() => {
        const portChars = renderTextSpans('PORTFOLIO', false);
        portChars.forEach((span, i) => {
          schedule(() => span.classList.add('in'), i * 50);
        });
      }, 420);
    }, 2400);

    // Phase 4: Settle PORTFOLIO lower + reveal subtitle + navbar + dots coalescing into real photo
    schedule(() => {
      heroContent.classList.add('settled');
      heroSubtitle.classList.add('visible');
      navbar.classList.add('visible');

      if (portraitReady) {
        buildPortraitParticles();
      }
      coalesceStart = performance.now();
      animPhase = 'coalescing';
    }, 3550);

    schedule(() => {
      scrollCue.classList.add('visible');
    }, 5100);
  }

  // Scroll & Mouse Listeners
  window.addEventListener('scroll', () => {
    const sy = window.scrollY;
    scrollProgress = Math.min(1, sy / (window.innerHeight * 0.72));
    navbar.classList.toggle('scrolled', sy > 40);
  }, { passive: true });

  window.addEventListener('mousemove', (e) => {
    mouse.tx = (e.clientX / width - 0.5) * 2;
    mouse.ty = (e.clientY / height - 0.5) * 2;
  }, { passive: true });

  // Reveal About section on scroll
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          aboutSection.classList.add('in-view');
        }
      });
    },
    { threshold: 0.2 }
  );
  observer.observe(aboutSection);

  replayBtn.addEventListener('click', runIntroSequence);
  window.addEventListener('resize', resizeCanvases);

  // Boot
  resizeCanvases();
  loadPortrait();
  requestAnimationFrame(renderLoop);
  runIntroSequence();
})();
