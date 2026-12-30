(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const people = CONFIG.people || [];

  let scene = "intro";
  let index = 0;
  let busy = false;

  // Буквы, «вырезанные из газет»
  function ransom(el, text) {
    el.setAttribute("aria-label", text);
    let n = 0;
    el.replaceChildren();
    String(text).split(" ").forEach((word, w) => {
      if (w) el.append(" ");
      const box = document.createElement("span");
      box.className = "word";
      box.setAttribute("aria-hidden", "true");
      Array.from(word).forEach((ch) => {
        const letter = document.createElement("span");
        letter.className = "l l" + (n++ % 6);
        letter.textContent = ch;
        box.append(letter);
      });
      el.append(box);
    });
  }

  $("year").textContent = CONFIG.year;
  $("finalYear").textContent = "С новым " + CONFIG.year + " годом";
  $("finalText").textContent = CONFIG.finalText || "";
  ransom($("introTitle"), "Вам открытка!");
  ransom($("finalTitle"), CONFIG.finalGreeting);
  document.title = CONFIG.finalGreeting + " " + CONFIG.year;
  if (CONFIG.vintagePhotos) document.body.classList.add("vintage");

  /* ---------- Фото: сайт сам находит 1-1, 1-2, 1-3 ... ---------- */

  const EXT = ["jpg", "jpeg", "png", "webp", "JPG", "JPEG", "PNG"];

  function exists(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = src;
    });
  }

  const VIDEO = ["mp4", "webm", "mov", "MP4", "MOV"];
  const isVideo = (src) => /\.(mp4|webm|mov)$/i.test(src);

  function videoExists(src) {
    // на сайте достаточно спросить сервер, есть ли файл
    if (location.protocol.startsWith("http")) {
      return fetch(src, { method: "HEAD" }).then((r) => r.ok).catch(() => false);
    }
    return new Promise((resolve) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => resolve(true);
      video.onerror = () => resolve(false);
      video.src = src;
    });
  }

  async function findOne(base) {
    for (const ext of EXT) {
      const src = base + "." + ext;
      if (await exists(src)) return src;
    }
    for (const ext of VIDEO) {
      const src = base + "." + ext;
      if (await videoExists(src)) return src;
    }
    return null;
  }

  // Видео крутится без звука; если включить звук, мелодия замолкает
  function makeVideo(src, label) {
    const video = document.createElement("video");
    video.muted = video.defaultMuted = true;
    video.loop = video.autoplay = video.controls = video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.setAttribute("aria-label", label);
    video.preload = "auto";
    video.src = src;
    ["volumechange", "play", "pause"].forEach((e) => video.addEventListener(e, checkVideoSound));
    return video;
  }

  function checkVideoSound() {
    const loud = Array.from(document.querySelectorAll("video"))
      .some((v) => !v.paused && !v.muted && v.volume > 0);
    sound.duck(loud);
  }

  function stopVideos() {
    document.querySelectorAll("video").forEach((v) => v.pause());
    sound.duck(false);
  }

  // Ищем по порядку до первого пропущенного номера
  async function findAll(prefix) {
    const found = [];
    for (let n = 1; n <= 30; n++) {
      const src = await findOne("assets/photos/" + prefix + "-" + n);
      if (!src) break;
      found.push(src);
    }
    return found;
  }

  const personPhotos = people.map((p, i) => findAll(p.id || i + 1));
  const lastPhotos = findAll("final");

  async function fillGallery(el, promise, alt, example) {
    const ticket = {};
    el.ticket = ticket;
    el.replaceChildren();
    const paths = await promise;
    if (el.ticket !== ticket) return; // пока искали, открыли другую карточку
    el.dataset.count = paths.length || 1;
    if (!paths.length) {
      const ph = document.createElement("div");
      ph.className = "photo";
      const inner = document.createElement("div");
      inner.className = "placeholder";
      inner.textContent = "Здесь будет фото: assets/photos/" + example;
      ph.append(inner);
      el.append(ph);
      return;
    }
    el.append(...paths.map((src, i) => {
      const wrap = document.createElement("div");
      wrap.className = "photo";
      const frame = document.createElement("figure");
      if (isVideo(src)) {
        frame.append(makeVideo(src, alt + " " + (i + 1)));
      } else {
        const img = document.createElement("img");
        img.src = src;
        img.alt = alt + " " + (i + 1);
        frame.append(img);
      }
      if (el.id === "finalPhotos") {
        frame.className = "festive";
        ["★", "❄", "❄", "★"].forEach((sign, k) => {
          const corner = document.createElement("span");
          corner.className = "corner c" + k;
          corner.textContent = sign;
          corner.setAttribute("aria-hidden", "true");
          frame.append(corner);
        });
        const garland = document.createElement("div");
        garland.className = "garland";
        garland.setAttribute("aria-hidden", "true");
        for (let k = 0; k < 9; k++) garland.append(document.createElement("i"));
        frame.append(garland);
      }
      wrap.append(frame);
      return wrap;
    }));
    el.querySelectorAll("video").forEach((v) => v.play().catch(() => {}));
  }

  function highlight(el, text, name) {
    el.replaceChildren();
    const parts = name ? text.split(name) : [text];
    parts.forEach((part, i) => {
      if (i > 0) {
        const mark = document.createElement("mark");
        mark.textContent = name;
        el.append(mark);
      }
      el.append(part);
    });
  }

  function renderCard() {
    const person = people[index];
    $("progress").textContent = (index + 1) + " / " + people.length;
    ransom($("name"), person.name);
    highlight($("greeting"), person.greeting || "", person.name);
    const id = person.id || index + 1;
    fillGallery($("photos"), personPhotos[index], person.name, id + "-1.jpg");
  }

  /* ---------- Переходы ---------- */

  function show(next, prepare) {
    busy = true;
    stopVideos();
    const current = $(scene);
    current.classList.remove("active");
    setTimeout(() => {
      current.hidden = true;
      if (prepare) prepare();
      const target = $(next);
      target.hidden = false;
      scene = next;
      window.scrollTo(0, 0);
      void target.offsetWidth; // запускает анимацию появления
      target.classList.add("active");
      const button = target.querySelector(".btn");
      if (button) button.focus({ preventScroll: true });
      if (next === "final") startShow();
      busy = false;
    }, reduced ? 0 : 450);
  }

  function goFinal() {
    show("final", () => fillGallery($("finalPhotos"), lastPhotos, "Фото", "final-1.jpg"));
  }

  function openGift() {
    if (busy) return;
    busy = true;
    sound.unlock();
    $("gift").classList.add("opened");
    if (!reduced) fx.confetti();
    setTimeout(() => {
      index = 0;
      if (people.length) show("card", renderCard);
      else goFinal();
    }, reduced ? 100 : 1300);
  }

  function next() {
    if (busy) return;
    if (scene === "intro") openGift();
    else if (scene === "card") {
      if (index < people.length - 1) show("card", () => { index += 1; renderCard(); });
      else goFinal();
    }
  }

  function restart() {
    if (busy) return;
    fx.stop();
    sound.stop();
    show("intro", () => $("gift").classList.remove("opened"));
  }

  function startShow() {
    if (!CONFIG.fireworks) return;
    fx.start();
    sound.start();
  }

  /* ---------- Конфетти и салют ---------- */

  const fx = (function () {
    const canvas = $("fx");
    const ctx = canvas.getContext("2d");
    const small = window.matchMedia("(max-width: 700px)").matches;
    const LIMIT = small ? 350 : 800;
    let particles = [];
    let rockets = [];
    let frame = 0;
    let looping = false;
    let timer = 0;
    let last = 0;
    let w = 0, h = 0;

    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (reduced && looping) still();
    }

    const rand = (a, b) => a + Math.random() * (b - a);

    function burst(x, y) {
      const hue = rand(0, 360);
      const count = Math.min(small ? 45 : 80, LIMIT - particles.length);
      for (let i = 0; i < count; i++) {
        const angle = rand(0, Math.PI * 2);
        const speed = rand(0.5, small ? 4 : 5.5);
        particles.push({
          x, y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: rand(50, 90),
          color: "hsl(" + (hue + rand(-20, 20)) + ",100%,65%)",
          gravity: 0.05,
          size: rand(1.5, 3)
        });
      }
    }

    function launch(x, y) {
      if (rockets.length < 6) { rockets.push({ x, y: h, target: y }); sound.whistle(); }
    }

    function tick(now) {
      // одинаковая скорость на экранах 60 и 120 Гц
      const dt = Math.min((now - last) / 16.7, 3) || 1;
      last = now;
      ctx.clearRect(0, 0, w, h);

      if (looping) {
        timer -= dt;
        if (timer <= 0) {
          launch(rand(w * 0.1, w * 0.9), rand(h * 0.1, h * 0.45));
          timer = rand(25, 60);
        }
      }

      rockets = rockets.filter((r) => {
        r.y -= 11 * dt;
        ctx.fillStyle = "#ffe9b0";
        ctx.fillRect(r.x - 1.5, r.y, 3, 10);
        if (r.y > r.target) return true;
        burst(r.x, r.y);
        sound.boom();
        return false;
      });

      particles = particles.filter((p) => {
        p.life -= dt;
        p.vy += p.gravity * dt;
        p.vx *= Math.pow(0.985, dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life / 40));
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
        return p.life > 0 && p.y < h + 10;
      });
      ctx.globalAlpha = 1;

      frame = (looping || rockets.length || particles.length) ? requestAnimationFrame(tick) : 0;
    }

    function run() {
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }

    // Для режима "уменьшить движение": неподвижные огоньки
    function still() {
      ctx.clearRect(0, 0, w, h);
      [[0.15, 0.15], [0.85, 0.2], [0.1, 0.75], [0.9, 0.7]].forEach(([px, py], n) => {
        ctx.fillStyle = "hsl(" + n * 90 + ",100%,65%)";
        for (let i = 0; i < 36; i++) {
          const a = (i / 36) * Math.PI * 2;
          const d = i % 2 ? 30 : 48;
          ctx.fillRect(w * px + Math.cos(a) * d, h * py + Math.sin(a) * d, 3, 3);
        }
      });
    }

    window.addEventListener("resize", resize);
    resize();

    return {
      confetti() {
        const rect = $("gift").getBoundingClientRect();
        for (let i = 0; i < (small ? 120 : 220); i++) {
          particles.push({
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2,
            vx: rand(-7, 7),
            vy: rand(-12, -2),
            life: rand(60, 110),
            color: "hsl(" + rand(0, 360) + ",95%,62%)",
            gravity: 0.25,
            size: rand(4, 8)
          });
        }
        run();
      },
      start() {
        looping = true;
        timer = 0;
        if (reduced) still();
        else run();
      },
      stop() {
        looping = false;
        cancelAnimationFrame(frame);
        frame = 0;
        particles = [];
        rockets = [];
        ctx.clearRect(0, 0, w, h);
      },
      tap(x, y) {
        if (looping && !reduced) launch(x, y);
      }
    };
  })();

  /* ---------- Снег (идёт на всех экранах) ---------- */

  (function () {
    if (CONFIG.snow === false) return;
    const canvas = $("snow");
    const ctx = canvas.getContext("2d");
    let flakes = [];
    let w = 0, h = 0, last = performance.now();

    function make(y) {
      const r = Math.random() * 2.8 + 1;
      return { x: Math.random() * w, y, r, v: 0.3 + r * 0.28, phase: Math.random() * 7 };
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,252,242,.85)";
      flakes.forEach((f) => {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    function resize() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = Math.min(Math.round((w * h) / 7000), 170);
      flakes = Array.from({ length: count }, () => make(Math.random() * h));
      draw();
    }

    function tick(now) {
      const dt = Math.min((now - last) / 16.7, 3);
      last = now;
      flakes.forEach((f, i) => {
        f.y += f.v * dt;
        f.phase += 0.015 * dt;
        f.x += Math.sin(f.phase) * 0.4 * dt;
        if (f.y > h + 5) flakes[i] = make(-5);
      });
      draw();
      requestAnimationFrame(tick);
    }

    window.addEventListener("resize", resize);
    resize();
    if (!reduced) requestAnimationFrame(tick);
  })();

  /* ---------- Звук: фоновая мелодия + салют ---------- */

  // Свои файлы (не обязательно): assets/audio/music.mp3 и assets/audio/fireworks.mp3
  const sound = (function () {
    const musicOn = CONFIG.music !== false;
    const boomsOn = CONFIG.fireworks && CONFIG.fireworksSound;
    const button = $("mute");
    let ac = null, noise = null, master = null;
    let started = false, muted = false, show = false, ducked = false;
    let step = 0, nextTime = 0, timer = 0;

    function track(src, volume) {
      const t = { el: new Audio(), ready: false, failed: false };
      t.el.addEventListener("error", () => { t.failed = true; }, { once: true });
      t.el.loop = true;
      t.el.volume = volume;
      t.el.addEventListener("canplay", () => { t.ready = true; apply(); }, { once: true });
      t.el.preload = "auto";
      t.el.src = src;
      return t;
    }
    const music = track("assets/audio/music.mp3", 0.45);
    const crackle = track("assets/audio/fireworks.mp3", 0.7);

    // «В лесу родилась ёлочка»: [частота, длина в долях]
    const C = 523.25, D = 587.33, E = 659.25, F = 698.46, G = 783.99, A = 880, B = 932.33, C2 = 1046.5;
    const song = [
      [C,1],[A,1],[A,1],[G,1],[A,1],[F,1],[C,1],[C,1],
      [C,1],[A,1],[A,1],[B,1],[G,1],[C2,3],
      [C2,1],[D,1],[D,1],[B,1],[B,1],[A,1],[G,1],[F,1],
      [G,1],[A,1],[A,1],[G,1],[A,1],[F,3],[0,2]
    ];
    const BEAT = 0.34;

    function note(freq, when, length, volume) {
      [[1, volume], [2, volume * 0.3], [3, volume * 0.08]].forEach(([mult, v]) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = "sine";
        osc.frequency.value = freq * mult;
        gain.gain.setValueAtTime(0.0001, when);
        gain.gain.exponentialRampToValueAtTime(v, when + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, when + length);
        osc.connect(gain).connect(master);
        osc.start(when);
        osc.stop(when + length + 0.05);
      });
    }

    function schedule() {
      if (!musicOn || !music.failed || ac.state !== "running") return;
      if (nextTime < ac.currentTime) nextTime = ac.currentTime + 0.05;
      while (nextTime < ac.currentTime + 0.6) {
        const [freq, len] = song[step];
        const volume = show ? 0.09 : 0.14; // во время салюта мелодия тише
        if (freq) {
          note(freq, nextTime, len * BEAT + 0.35, volume);
          if (step % 2 === 0) note(freq / 4, nextTime, len * BEAT + 0.2, volume * 0.6);
        }
        nextTime += len * BEAT;
        step = (step + 1) % song.length;
      }
    }

    function hiss(when, length, type, freq, volume) {
      const source = ac.createBufferSource();
      source.buffer = noise;
      const filter = ac.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = freq;
      const gain = ac.createGain();
      gain.gain.setValueAtTime(volume, when);
      gain.gain.exponentialRampToValueAtTime(0.001, when + length);
      source.connect(filter).connect(gain).connect(master);
      source.start(when, Math.random() * 0.2, length);
    }

    // хлопок и треск
    function boom() {
      if (!boomsOn || !show || muted || !ac || crackle.ready) return;
      const t = ac.currentTime;
      hiss(t, 0.8, "lowpass", 420, 0.9);
      for (let i = 0; i < 22; i++) {
        hiss(t + 0.12 + Math.random() * 0.9, 0.05, "highpass", 2200, 0.22);
      }
    }

    // свист взлетающей ракеты
    function whistle() {
      if (!boomsOn || !show || muted || !ac || crackle.ready) return;
      const t = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.frequency.setValueAtTime(500, t);
      osc.frequency.exponentialRampToValueAtTime(1700, t + 0.5);
      gain.gain.setValueAtTime(0.05, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + 0.6);
    }

    function play(t, wanted) {
      if (wanted && !t.failed) {
        const p = t.el.play();
        if (p) p.catch(() => {});
      } else t.el.pause();
    }

    function apply() {
      const on = started && !muted && !ducked && !document.hidden;
      if (ac) {
        if (on) ac.resume();
        else ac.suspend();
      }
      play(music, on && musicOn);
      play(crackle, on && boomsOn && show);
    }

    // Браузеры разрешают звук только после первого касания
    function unlock() {
      if (started) return;
      started = true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        ac = new AC();
        master = ac.createGain();
        master.connect(ac.destination);
        noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        timer = setInterval(schedule, 150);
      }
      // "будим" mp3 внутри касания (нужно для iPhone)
      [music, crackle].forEach((t) => {
        const p = t.el.play();
        if (p) p.then(apply).catch(() => {});
      });
      apply();
    }

    function label() {
      button.textContent = muted ? "🔇" : "🔊";
      button.setAttribute("aria-label", muted ? "Включить звук" : "Выключить звук");
    }
    label();
    button.hidden = !(musicOn || boomsOn);

    button.addEventListener("click", () => {
      if (!started) { unlock(); return; }
      muted = !muted;
      label();
      apply();
    });
    const first = (e) => { if (!button.contains(e.target)) unlock(); };
    document.addEventListener("click", first, true);
    document.addEventListener("keydown", first, true);
    document.addEventListener("visibilitychange", apply);

    let auto = 0;
    return {
      unlock, boom, whistle,
      duck(value) {
        if (ducked === value) return;
        ducked = value;
        apply();
      },
      start() {
        show = true;
        crackle.el.currentTime = 0;
        apply();
        if (reduced) auto = setInterval(boom, 1500);
      },
      stop() {
        show = false;
        clearInterval(auto);
        apply();
      }
    };
  })();

  /* ---------- Управление ---------- */

  $("open").addEventListener("click", openGift);
  $("gift").addEventListener("click", openGift);
  $("next").addEventListener("click", next);
  $("restart").addEventListener("click", restart);

  document.addEventListener("keydown", (e) => {
    if (!["Enter", " ", "ArrowRight"].includes(e.key) || e.repeat) return;
    // на кнопке Enter и пробел уже работают как нажатие
    if (e.key !== "ArrowRight" && e.target.closest("button")) return;
    if (scene === "final") return;
    e.preventDefault();
    next();
  });

  document.addEventListener("click", (e) => {
    if (scene === "final" && !e.target.closest("button")) fx.tap(e.clientX, e.clientY);
  });
})();
