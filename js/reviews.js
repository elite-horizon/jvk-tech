/* =========================================================
   REVIEWS.JS — Google reviews carousel (home page)
   - Swipe or scroll sideways (CSS scroll-snap does the snapping)
   - Previous / next arrows, dots and keyboard arrow keys
   - Moves on its own every few seconds; stops while the mouse
     is over a review, while it has keyboard focus, after a
     manual move (for a short while), when it is off-screen
     and when the browser tab is hidden
   - Pause / play button; no automatic movement for visitors
     who ask their device for reduced motion
   ========================================================= */
(function () {
  "use strict";

  const root = document.querySelector("[data-g-slider]");
  if (!root) return;

  const track = root.querySelector(".g-track");
  const cards = track ? Array.from(track.querySelectorAll(".g-review")) : [];
  const dotsWrap = root.querySelector(".g-dots");
  const prevBtn = root.querySelector(".g-prev");
  const nextBtn = root.querySelector(".g-next");
  const playBtn = root.querySelector(".g-play");
  if (!track || !cards.length) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const INTERVAL = 5000;      // how long each position stays before moving on
  const RESUME_AFTER = 8000;  // quiet time after a manual move before it moves again

  let timer = null;
  let resumeTimer = null;
  let userPaused = reduceMotion; // pause / play button
  let hovered = false;           // mouse over the reviews
  let keyboardFocus = false;     // keyboard focus inside the slider
  let held = false;              // short pause after a manual move
  let inView = false;            // slider visible on screen

  /* ---------- positions ---------- */
  function step() {
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    return cards[0].getBoundingClientRect().width + gap;
  }
  function maxScroll() {
    return Math.max(0, track.scrollWidth - track.clientWidth);
  }
  function pageCount() {
    const s = step();
    return s > 0 ? Math.round(maxScroll() / s) + 1 : 1;
  }
  function currentIndex() {
    const s = step();
    if (s <= 0) return 0;
    if (track.scrollLeft >= maxScroll() - 2) return pageCount() - 1;
    return Math.round(track.scrollLeft / s);
  }
  function goTo(i) {
    const n = pageCount();
    const idx = ((i % n) + n) % n; // wrap around at both ends
    const left = idx === n - 1 ? maxScroll() : Math.min(idx * step(), maxScroll());
    track.scrollTo({ left: left, behavior: reduceMotion ? "auto" : "smooth" });
  }

  /* ---------- dots ---------- */
  let dots = [];
  function buildDots() {
    if (!dotsWrap) return;
    const n = pageCount();
    if (dots.length !== n) {
      dotsWrap.innerHTML = "";
      dots = [];
      for (let i = 0; i < n; i++) {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.setAttribute("aria-label", "Go to position " + (i + 1) + " of " + n);
        dot.addEventListener("click", () => {
          goTo(i);
          holdBriefly();
        });
        dotsWrap.appendChild(dot);
        dots.push(dot);
      }
    }
    dotsWrap.hidden = n < 2;
    syncDots();
  }
  function syncDots() {
    const cur = currentIndex();
    dots.forEach((dot, i) => {
      const on = i === cur;
      dot.classList.toggle("is-active", on);
      if (on) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    });
  }

  /* ---------- automatic movement ---------- */
  function canRun() {
    return !userPaused && !hovered && !keyboardFocus && !held && inView &&
      !document.hidden && pageCount() > 1;
  }
  function update() {
    if (canRun()) {
      if (!timer) timer = setInterval(() => goTo(currentIndex() + 1), INTERVAL);
    } else if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }
  function holdBriefly() {
    held = true;
    update();
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => {
      held = false;
      update();
    }, RESUME_AFTER);
  }
  function setPaused(paused) {
    userPaused = paused;
    if (playBtn) {
      playBtn.classList.toggle("is-paused", paused);
      playBtn.setAttribute("aria-label", paused ? "Start automatic scrolling" : "Pause automatic scrolling");
    }
    update();
  }

  /* ---------- controls ---------- */
  if (prevBtn) prevBtn.addEventListener("click", () => { goTo(currentIndex() - 1); holdBriefly(); });
  if (nextBtn) nextBtn.addEventListener("click", () => { goTo(currentIndex() + 1); holdBriefly(); });
  if (playBtn) playBtn.addEventListener("click", () => setPaused(!userPaused));

  track.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); goTo(currentIndex() + 1); holdBriefly(); }
    if (e.key === "ArrowLeft") { e.preventDefault(); goTo(currentIndex() - 1); holdBriefly(); }
  });

  // Mouse over the reviews pauses; touch, wheel or trackpad scrolling counts as a manual move
  track.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse") { hovered = true; update(); }
  });
  track.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse") { hovered = false; update(); }
  });
  track.addEventListener("touchstart", holdBriefly, { passive: true });
  track.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) holdBriefly();
  }, { passive: true });

  // Keyboard focus inside the slider pauses (mouse clicks on the buttons do not)
  root.addEventListener("focusin", (e) => {
    let visible = false;
    try { visible = e.target.matches(":focus-visible"); } catch (err) { visible = true; }
    keyboardFocus = visible;
    update();
  });
  root.addEventListener("focusout", (e) => {
    if (!root.contains(e.relatedTarget)) { keyboardFocus = false; update(); }
  });

  // Keep the dots in step with scrolling
  let raf = 0;
  track.addEventListener("scroll", () => {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; syncDots(); });
  }, { passive: true });

  // Only move while visible on screen and while the tab is open
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((entries) => {
      entries.forEach((entry) => { inView = entry.isIntersecting; });
      update();
    }, { threshold: 0.35 }).observe(track);
  } else {
    inView = true;
  }
  document.addEventListener("visibilitychange", update);

  // Number of positions changes with screen width (3, 2 or 1 card in view)
  let resizeTimer = null;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { buildDots(); update(); }, 150);
  });

  buildDots();
  setPaused(userPaused);
})();
