"use strict";
(() => {
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const supports = "IntersectionObserver" in window;
  if (supports) {
    // Animate already-visible content only on entry. Without JS everything remains readable.
    const entrances = new IntersectionObserver(
      (entries) => {
        const seen = entries.filter((e) => e.isIntersecting);
        seen.forEach(({ target }, i) => {
          entrances.unobserve(target);
          if (motion.matches || !target.animate) return;
          target.animate(
            [
              { opacity: 0, translate: "0 22px" },
              { opacity: 1, translate: "0 0" },
            ],
            {
              duration: 730,
              delay: Math.min(i, 4) * 70,
              easing: "cubic-bezier(.18,.75,.2,1)",
              fill: "backwards",
            },
          );
        });
      },
      { threshold: 0.04 },
    );
    window.observePortfolio = (element) => entrances.observe(element);
    document
      .querySelectorAll(
        ".real>div, .film .cap, #feats figure, #seasonCards article, .tier, .klist article, #work figure, .strip6, .vc, .head, .wrap>h2, .real video, .film video",
      )
      .forEach(window.observePortfolio);
  }
  const films = [...document.querySelectorAll("video[autoplay]")];
  for (const v of films) {
    let onscreen = !supports,
      optedOut = false,
      autoPause = false;
    v.muted = true;
    v.autoplay = false;
    function stop() {
      if (!v.paused) {
        autoPause = true;
        v.pause();
      }
    }
    function sync() {
      if (!onscreen || document.hidden) {
        stop();
        return;
      }
      if (!optedOut && !motion.matches && v.paused)
        v.play().catch(() => {
          /* Native controls remain available. */
        });
    }
    v.addEventListener("pause", () => {
      if (!autoPause && !v.ended && onscreen && !document.hidden)
        optedOut = true;
      autoPause = false;
    });
    v.addEventListener("play", () => {
      optedOut = false;
      if (!onscreen || document.hidden) stop();
    });
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", () => (motion.matches ? stop() : sync()));
    if (supports)
      new IntersectionObserver(
        ([entry]) => {
          onscreen = entry.isIntersecting && entry.intersectionRatio >= 0.18;
          sync();
        },
        { threshold: [0, 0.18] },
      ).observe(v);
    sync();
  }
})();
