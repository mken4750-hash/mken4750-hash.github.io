(() => {
  'use strict';

  const year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  /* ---------- mobile navigation ---------- */
  const menuToggle = document.getElementById('menuToggle');
  const nav = document.getElementById('primaryNav');
  const closeNav = () => {
    if (!menuToggle || !nav) return;
    nav.classList.remove('is-open');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Open navigation');
  };
  if (menuToggle && nav) {
    menuToggle.addEventListener('click', () => {
      const open = menuToggle.getAttribute('aria-expanded') === 'true';
      menuToggle.setAttribute('aria-expanded', String(!open));
      menuToggle.setAttribute('aria-label', open ? 'Open navigation' : 'Close navigation');
      nav.classList.toggle('is-open', !open);
    });
    nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeNav));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeNav();
    });
  }

  /* ---------- scroll reveal ---------- */
  const revealItems = document.querySelectorAll('.reveal');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if ('IntersectionObserver' in window && !reducedMotion) {
    const observer = new IntersectionObserver((entries, self) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          self.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
    revealItems.forEach((item) => observer.observe(item));
  } else {
    revealItems.forEach((item) => item.classList.add('is-visible'));
  }

  /* ---------- beam solver ----------
     Fixed 6 m simply supported beam, P = 12 kN at midspan, EI = 16 000 kN·m².
     Signs as in the app: sagging moment +, counter-clockwise slope +, downward deflection +. */
  const probeSlider = document.getElementById('probeSlider');
  if (probeSlider) {
    const P = 12;          // kN
    const L = 6;           // m
    const EI = 16000;      // kN·m²
    const HALF = L / 2;
    const X0 = 24, X1 = 300, ZERO = 72, AMP = 44;  // chart geometry (viewBox 320 x 150)
    const BEAM_X0 = 90, BEAM_X1 = 630;             // beam bar in the sketch
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const MINUS = '\u2212';

    /* Closed-form results (left half, mirrored on the right). */
    const shearAt = (x, side) => {
      if (x < HALF) return P / 2;
      if (x > HALF) return -P / 2;
      return side === 'left' ? P / 2 : -P / 2;
    };
    const momentAt = (x) => (P * Math.min(x, L - x)) / 2;
    const slopeAt = (x) => {
      const u = Math.min(x, L - x);
      const t = (P * (L * L - 4 * u * u)) / (16 * EI);
      return x <= HALF ? -t : t;   // counter-clockwise: negative at A, positive at B
    };
    const deflectionAt = (x) => {
      const u = Math.min(x, L - x);
      return ((P * u * (3 * L * L - 4 * u * u)) / (48 * EI)) * 1000;   // mm, downward
    };

    const peaks = {
      shear: P / 2,
      moment: (P * L) / 4,
      slope: (P * L * L) / (16 * EI),
      defl: ((P * Math.pow(L, 3)) / (48 * EI)) * 1000,
    };

    const num = (value) => {
      const clean = Math.abs(value) < 1e-12 ? 0 : Number(value.toPrecision(5));
      return String(clean).replace('-', MINUS);
    };
    const signed = (value) => (value > 0 ? '+' : '') + num(value);
    const distance = (x) => num(Number(x.toFixed(3))) + ' m';
    const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
    const make = (name, attrs) => {
      const node = document.createElementNS(SVG_NS, name);
      Object.keys(attrs).forEach((key) => node.setAttribute(key, attrs[key]));
      return node;
    };

    /* up: positive values are drawn above the zero line. */
    const charts = [
      { key: 'q-shear', card: 'shear', value: shearAt, peak: peaks.shear, up: true, unit: 'kN', show: signed },
      { key: 'q-moment', card: 'moment', value: momentAt, peak: peaks.moment, up: true, unit: 'kN·m', show: signed },
      { key: 'q-slope', card: 'slope', value: slopeAt, peak: peaks.slope, up: true, unit: 'rad', show: signed },
      { key: 'q-defl', card: 'defl', value: deflectionAt, peak: peaks.defl, up: false, unit: 'mm', show: num },
    ];
    charts.forEach((chart) => {
      chart.root = document.querySelector('.chart-card[data-q="' + chart.card + '"]');
      chart.svg = chart.root.querySelector('svg.chart');
      chart.cursor = chart.svg.querySelector('.plot-cursor');
      chart.line = chart.cursor.querySelector('.cursor-line');
      chart.dot = chart.cursor.querySelector('.cursor-dot');
      chart.label = chart.cursor.querySelector('.cursor-value');
      chart.y = (value) => ZERO + (chart.up ? -1 : 1) * (value / chart.peak) * AMP;
    });
    const chartOf = (card) => charts.find((chart) => chart.card === card);
    const px = (x) => X0 + (x / L) * (X1 - X0);

    /* Draw the diagrams once; only the cursor moves. */
    const addLayer = (chart, nodes) => {
      nodes.forEach((node) => chart.svg.insertBefore(node, chart.cursor));
    };
    const traceOf = (chart) => {
      const steps = 120;
      const points = [];
      for (let i = 0; i <= steps; i += 1) {
        const x = (i / steps) * L;
        points.push(px(x).toFixed(2) + ',' + chart.y(chart.value(x, 'right')).toFixed(2));
      }
      return points;
    };
    const closedArea = (points) => 'M' + points.join(' L') + ' L' + X1 + ',' + ZERO + ' L' + X0 + ',' + ZERO + ' Z';

    const shear = chartOf('shear');
    addLayer(shear, [make('polygon', {
      class: 'area-shear',
      points: [
        X0 + ',' + ZERO,
        X0 + ',' + shear.y(P / 2),
        px(HALF) + ',' + shear.y(P / 2),
        px(HALF) + ',' + shear.y(-P / 2),
        X1 + ',' + shear.y(-P / 2),
        X1 + ',' + ZERO,
      ].join(' '),
    })]);
    const moment = chartOf('moment');
    addLayer(moment, [make('polygon', {
      class: 'area-moment',
      points: [X0 + ',' + ZERO, px(HALF) + ',' + moment.y(peaks.moment), X1 + ',' + ZERO].join(' '),
    })]);
    const slope = chartOf('slope');
    const slopePoints = traceOf(slope);
    addLayer(slope, [
      make('path', { class: 'area-slope', d: closedArea(slopePoints) }),
      make('path', { class: 'line-slope', d: 'M' + slopePoints.join(' L') }),
    ]);
    const defl = chartOf('defl');
    const deflPoints = traceOf(defl);
    addLayer(defl, [
      make('path', { class: 'area-deflection', d: closedArea(deflPoints) }),
      make('path', { class: 'line-deflection', d: 'M' + deflPoints.join(' L') }),
    ]);

    /* Key stations, like the summary table in the app. */
    const stations = [
      { x: 0, tag: 'Support A' },
      { x: HALF, side: 'left', tag: 'Load P, just left' },
      { x: HALF, side: 'right', tag: 'Load P, just right' },
      { x: L, tag: 'Support B' },
    ];
    const stationBody = document.getElementById('stationRows');
    const stationRows = [];
    if (stationBody) {
      stations.forEach((station, i) => {
        const side = station.side || 'right';
        const row = document.createElement('tr');
        const head = document.createElement('th');
        head.scope = 'row';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'station-btn';
        button.textContent = distance(station.x);
        button.setAttribute('aria-label', 'Probe at ' + distance(station.x) + (station.side ? ', just ' + station.side : ''));
        button.addEventListener('click', () => setProbe(station.x, side));
        const tag = document.createElement('span');
        tag.textContent = station.tag;
        head.appendChild(button);
        head.appendChild(document.createElement('br'));
        head.appendChild(tag);
        row.appendChild(head);
        charts.forEach((chart) => {
          const cell = document.createElement('td');
          cell.textContent = signed(chart.value(station.x, side));
          row.appendChild(cell);
        });
        stationBody.appendChild(row);
        stationRows.push({ station, side, row });
      });
    }

    const beamCursor = document.getElementById('beamCursor');
    const readout = document.getElementById('probeReadout');
    const sides = document.getElementById('probeSides');
    const sideButtons = sides ? Array.from(sides.querySelectorAll('[data-side]')) : [];
    let position = HALF;
    let side = 'right';

    const setProbe = (rawX, which, pointer) => {
      let x = clamp(rawX, 0, L);
      // A touch or drag close to midspan lands on the jump, as in the app.
      if (pointer && Math.abs(x - HALF) / L <= 0.012) x = HALF;
      position = x;
      const atJump = x === HALF;
      side = atJump ? (which || 'right') : 'right';
      const cx = px(x);

      const lines = [];
      charts.forEach((chart) => {
        const value = chart.value(x, side);
        const cy = chart.y(value);
        chart.line.setAttribute('x1', cx);
        chart.line.setAttribute('x2', cx);
        chart.dot.setAttribute('cx', cx);
        chart.dot.setAttribute('cy', cy);
        const above = cy <= ZERO;
        const flip = cx > 236;
        chart.label.textContent = chart.show(value);
        chart.label.setAttribute('x', flip ? cx - 7 : cx + 7);
        chart.label.setAttribute('y', clamp(cy + (above ? -8 : 15), 13, 140));
        chart.label.setAttribute('text-anchor', flip ? 'end' : 'start');
        lines.push({ chart, value });
      });

      if (beamCursor) beamCursor.setAttribute('transform', 'translate(' + (BEAM_X0 + (x / L) * (BEAM_X1 - BEAM_X0)).toFixed(2) + ' 0)');

      const tick = Math.round((x / L) * 1000);
      probeSlider.value = tick;
      probeSlider.style.setProperty('--fill', (tick / 10).toFixed(1) + '%');
      probeSlider.setAttribute('aria-valuetext', distance(x) + (atJump ? ', just ' + side : ''));

      if (sides) sides.hidden = !atJump;
      sideButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.side === side)));

      if (readout) {
        const names = { shear: 'Shear', moment: 'Moment', slope: 'Slope', defl: 'Deflection' };
        const place = 'x = ' + distance(x) + (atJump ? ' (just ' + side + ')' : '');
        readout.innerHTML = '<span class="probe-x">' + place + '</span>'
          + lines.map(({ chart, value }) =>
            '<span class="probe-q ' + chart.key + '"><i aria-hidden="true"></i>' + names[chart.card] + ' '
            + chart.show(value) + ' ' + chart.unit + (chart.card === 'defl' ? ' ↓' : '') + '</span>').join('');
      }

      stationRows.forEach((item) => {
        const active = item.station.x === x && (!item.station.side || item.side === side || !atJump);
        item.row.classList.toggle('is-active', active);
      });
    };

    probeSlider.addEventListener('input', () => {
      const tick = Number(probeSlider.value);
      setProbe(tick === 500 ? HALF : (tick / 1000) * L, 'right', false);
    });
    sideButtons.forEach((button) => button.addEventListener('click', () => setProbe(HALF, button.dataset.side, false)));

    /* Touch or drag on a diagram to probe it. Vertical swipes still scroll. */
    charts.forEach((chart) => {
      const move = (event) => {
        const box = chart.svg.getBoundingClientRect();
        if (!box.width) return;
        const sx = ((event.clientX - box.left) / box.width) * 320;
        setProbe(((sx - X0) / (X1 - X0)) * L, 'right', true);
      };
      chart.svg.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        if (chart.svg.setPointerCapture) chart.svg.setPointerCapture(event.pointerId);
        move(event);
      });
      chart.svg.addEventListener('pointermove', (event) => {
        if (chart.svg.hasPointerCapture && chart.svg.hasPointerCapture(event.pointerId)) move(event);
      });
    });

    // The app opens on the peak, which is midspan here.
    setProbe(HALF, 'right', false);
  }

  /* ---------- flashcards ----------
     Same behavior as the app: tap to flip, drag or swipe to change card,
     star with a pop and ring. */
  const flashCard = document.getElementById('flashCard');
  if (flashCard) {
    const RADICAL = '<svg class="rd" viewBox="0 0 10 20" preserveAspectRatio="none" aria-hidden="true"><path d="M.6 12.2 2.6 10.8 5 17.6 9.6 .9"/></svg>';
    const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.75 5.8 6.35.8-4.65 4.4 1.18 6.3L12 17.05 6.37 20.1l1.18-6.3L2.9 9.4l6.35-.8z"/></svg>';
    const c = (t) => '<span class="c">' + t + '</span>';
    const op = (t) => '<span class="c o">' + t + '</span>';
    const sup = (t) => '<span class="sup">' + t + '</span>';
    const frac = (n, d) => '<span class="fr"><span class="n">' + n + '</span><span class="d">' + d + '</span></span>';
    const root = (b) => '<span class="sq">' + RADICAL + '<span class="sqb">' + b + '</span></span>';
    const fx = (...parts) => '<span class="fx">' + parts.join('') + '</span>';

    const deck = [
      {
        topic: 'Algebra',
        name: 'Quadratic formula',
        formula: fx(c('x'), op('='), frac(c('−b') + op('±') + root(c('b') + sup('2') + op('−') + c('4ac')), c('2a'))),
        where: ['ax<sup>2</sup> + bx + c = 0', 'a, b, c = coefficients'],
      },
      {
        topic: 'Geometry',
        name: 'Pythagorean theorem',
        formula: fx(c('c'), op('='), root(c('a') + sup('2') + op('+') + c('b') + sup('2'))),
        where: ['a, b = legs of the right triangle', 'c = hypotenuse'],
      },
      {
        topic: 'Mechanics',
        name: "Newton's second law",
        formula: fx(c('F'), op('='), c('ma')),
        where: ['F = net force (N)', 'm = mass (kg)', 'a = acceleration (m/s²)'],
      },
      {
        topic: 'Structures',
        name: 'Bending stress',
        formula: fx(c('σ'), op('='), frac(c('My'), c('I'))),
        where: ['M = bending moment (kN·m)', 'y = distance from the neutral axis (m)', 'I = second moment of area (m⁴)'],
      },
      {
        topic: 'Structures',
        name: 'Midspan moment, point load',
        formula: fx(c('M'), op('='), frac(c('PL'), c('4'))),
        where: ['P = point load at midspan (kN)', 'L = span (m)'],
      },
    ];

    const scene = document.getElementById('flashScene');
    const drag = document.getElementById('flashDrag');
    const topic = document.getElementById('flashTopic');
    const cardName = document.getElementById('cardName');
    const cardFormula = document.getElementById('cardFormula');
    const cardWhere = document.getElementById('cardWhere');
    const count = document.getElementById('flashCount');
    const hint = document.getElementById('flipHint');
    const stars = Array.from(flashCard.querySelectorAll('[data-star]'));
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const starred = new Set();
    let index = 0;
    let busy = false;

    stars.forEach((button) => { button.innerHTML = STAR; });

    const paintStar = (pop) => {
      const on = starred.has(index);
      stars.forEach((button) => {
        button.classList.toggle('on', on);
        button.setAttribute('aria-pressed', String(on));
        button.classList.remove('pp', 'px');
        if (pop) {
          void button.offsetWidth;
          button.classList.add(on ? 'pp' : 'px');
        }
      });
    };

    const dismissHint = () => { if (hint) hint.classList.add('fade'); };
    const flip = () => {
      flashCard.classList.toggle('flip');
      dismissHint();
    };

    const show = () => {
      const card = deck[index];
      topic.textContent = card.topic;
      cardName.textContent = card.name;
      cardFormula.innerHTML = card.formula;
      cardWhere.innerHTML = '<b>where:</b>' + card.where.map((line) => '<span>' + line + '</span>').join('');
      count.textContent = (index + 1) + ' / ' + deck.length;
      flashCard.setAttribute('aria-label', 'Flashcard: ' + card.name + '. Tap to flip, swipe or use the arrow keys for the next one.');
      flashCard.style.transition = 'none';
      flashCard.classList.remove('flip');
      void flashCard.offsetWidth;
      flashCard.style.transition = '';
      paintStar(false);
    };

    /* The old card flies off, the next one slides in from the other side. */
    const go = (step) => {
      if (busy) return;
      busy = true;
      dismissHint();
      const duration = reduce ? 0 : 190;
      drag.style.transition = 'transform ' + duration + 'ms cubic-bezier(.4,0,1,1)';
      drag.style.transform = 'translateX(' + (-step * 110) + '%) rotate(' + (-step * 5) + 'deg)';
      setTimeout(() => {
        index = (index + step + deck.length) % deck.length;
        show();
        drag.style.transition = 'none';
        drag.style.transform = 'translateX(' + (step * 110) + '%)';
        void drag.offsetWidth;
        drag.style.transition = duration ? 'transform .3s cubic-bezier(.2,.8,.2,1)' : 'none';
        drag.style.transform = '';
        busy = false;
      }, duration);
    };

    let startX = 0;
    let dx = 0;
    let down = false;
    let moved = false;
    let history = [];

    scene.addEventListener('pointerdown', (event) => {
      if (busy || event.button > 0 || event.target.closest('[data-star]')) return;
      down = true;
      moved = false;
      startX = event.clientX;
      dx = 0;
      history = [[performance.now(), event.clientX]];
      drag.style.transition = 'none';
      scene.setPointerCapture(event.pointerId);
    });
    scene.addEventListener('pointermove', (event) => {
      if (!down) return;
      dx = event.clientX - startX;
      if (Math.abs(dx) > 8) moved = true;
      const now = performance.now();
      history.push([now, event.clientX]);
      while (history.length > 2 && now - history[0][0] > 100) history.shift();
      if (moved) {
        drag.classList.add('is-dragging');
        drag.style.transform = 'translateX(' + dx + 'px) rotate(' + (dx / 30) + 'deg)';
      }
    });
    const release = (event) => {
      if (!down) return;
      down = false;
      drag.classList.remove('is-dragging');
      if (!moved) {
        if (event.type === 'pointerup') flip();
        return;
      }
      const first = history[0];
      const last = history[history.length - 1];
      const velocity = last[0] > first[0] ? (last[1] - first[1]) / (last[0] - first[0]) : 0;
      const flick = Math.abs(velocity) > 0.5 && Math.abs(dx) > 18 && (velocity < 0) === (dx < 0);
      if (Math.abs(dx) > 90 || flick) {
        go(dx < 0 ? 1 : -1);
      } else {
        drag.style.transition = 'transform .3s cubic-bezier(.2,.8,.2,1)';
        drag.style.transform = '';
      }
    };
    scene.addEventListener('pointerup', release);
    scene.addEventListener('pointercancel', release);

    stars.forEach((button) => {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        if (starred.has(index)) starred.delete(index);
        else starred.add(index);
        paintStar(true);
      });
    });

    flashCard.addEventListener('keydown', (event) => {
      if (event.target !== flashCard) return;
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        flip();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        go(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        go(-1);
      }
    });

    show();
  }

  /* ---------- scroll tour ---------- */
  const tourPhone = document.getElementById('tourPhone');
  const tourSteps = Array.from(document.querySelectorAll('.tour-step'));
  if (tourPhone && tourSteps.length) {
    const shots = Array.from(tourPhone.querySelectorAll('.tour-shot'));
    const tourStage = document.getElementById('tourStage');
    const captions = {
      left: document.getElementById('tourCapLeft'),
      right: document.getElementById('tourCapRight'),
    };
    const pad = (value) => String(value).padStart(2, '0');
    let active = -1;

    const fillCaption = (caption, index, step) => {
      if (!caption) return;
      const indexLine = step.querySelector('.tour-step-index');
      const title = step.querySelector('h3');
      const body = step.querySelector('p:not(.tour-step-index)');
      const capIndex = caption.querySelector('[data-cap="index"]');
      const capTitle = caption.querySelector('[data-cap="title"]');
      const capBody = caption.querySelector('[data-cap="body"]');
      if (capIndex) {
        capIndex.textContent = pad(index + 1) + ' / ' + pad(tourSteps.length)
          + (indexLine ? ' · ' + indexLine.textContent.replace(/^\d+\s*\/\s*/, '') : '');
      }
      if (capTitle && title) capTitle.textContent = title.textContent;
      if (capBody && body) capBody.textContent = body.textContent;
    };

    const setStep = (index) => {
      if (index < 0 || index >= tourSteps.length || index === active) return;
      active = index;
      const step = tourSteps[index];
      tourSteps.forEach((item, i) => item.classList.toggle('is-active', i === index));
      shots.forEach((shot, i) => shot.classList.toggle('is-active', i === index));

      /* Negative tilt faces left, positive faces right; the note follows. */
      const tilt = Number(step.dataset.tilt || -14);
      const faceLeft = !reducedMotion && tilt < 0;
      const shown = faceLeft ? captions.left : captions.right;
      const hidden = faceLeft ? captions.right : captions.left;
      fillCaption(shown, index, step);
      if (shown) { shown.classList.add('is-active'); shown.removeAttribute('aria-hidden'); }
      if (hidden) { hidden.classList.remove('is-active'); hidden.setAttribute('aria-hidden', 'true'); }
      if (tourStage) tourStage.dataset.face = faceLeft ? 'left' : 'right';

      if (!reducedMotion) {
        tourPhone.style.setProperty('--tilt', tilt + 'deg');
        tourPhone.style.setProperty('--spin', (step.dataset.spin || '-1.5') + 'deg');
        tourPhone.style.setProperty('--shift', (tilt < 0 ? -14 : 14) + 'px');
      }
    };

    const stacked = window.matchMedia('(max-width: 880px)');

    /* The step nearest the reading line drives the phone. */
    const readingLine = () => {
      if (!stacked.matches) return window.innerHeight / 2;
      const box = (tourStage || tourPhone).getBoundingClientRect();
      const bottom = Math.min(box.bottom, window.innerHeight - 90);
      return (bottom + window.innerHeight) / 2;
    };

    /* Timer, not requestAnimationFrame, so hidden tabs keep syncing. */
    let pending = 0;
    const syncTour = () => {
      const line = readingLine();
      let best = 0;
      let bestGap = Infinity;
      tourSteps.forEach((step, i) => {
        const box = step.getBoundingClientRect();
        const gap = Math.abs(box.top + box.height / 2 - line);
        if (gap < bestGap) { bestGap = gap; best = i; }
      });
      setStep(best);
    };
    const queueTour = () => {
      if (pending) return;
      pending = window.setTimeout(() => {
        pending = 0;
        syncTour();
      }, 40);
    };

    window.addEventListener('scroll', queueTour, { passive: true });
    window.addEventListener('resize', queueTour);

    /* Re-measure after load, fonts and layout changes. */
    window.addEventListener('load', queueTour);
    window.addEventListener('pageshow', queueTour);
    syncTour();
    window.requestAnimationFrame(() => {
      syncTour();
      window.requestAnimationFrame(queueTour);
    });
    [60, 180, 400, 900, 1600].forEach((delay) => window.setTimeout(queueTour, delay));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueTour);
    if ('ResizeObserver' in window) {
      const tourLayout = document.querySelector('.tour-layout');
      if (tourLayout) new ResizeObserver(queueTour).observe(tourLayout);
    }
    document.addEventListener('visibilitychange', queueTour);

    /* Stacked layout: blocks animate in and the phones drift with scroll. */
    const stackedList = document.getElementById('tourSteps');
    if (stackedList && 'IntersectionObserver' in window) {
      stackedList.classList.add('tour-anim');
      const seen = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          entry.target.classList.toggle('in-view', entry.isIntersecting);
        });
      }, { threshold: [0, 0.2], rootMargin: '0px 0px -8% 0px' });
      tourSteps.forEach((step) => seen.observe(step));

      let drifting = false;
      const drift = () => {
        drifting = false;
        if (!stacked.matches || reducedMotion) return;
        const vh = window.innerHeight;
        tourSteps.forEach((step) => {
          const box = step.getBoundingClientRect();
          if (box.bottom < -80 || box.top > vh + 80) return;
          const p = Math.max(-1, Math.min(1, (box.top + box.height / 2 - vh / 2) / vh));
          step.style.setProperty('--p', p.toFixed(3));
        });
      };
      const queueDrift = () => {
        if (drifting) return;
        drifting = true;
        window.requestAnimationFrame(drift);
      };
      window.addEventListener('scroll', queueDrift, { passive: true });
      window.addEventListener('resize', queueDrift);
      drift();
    }
  }
})();
