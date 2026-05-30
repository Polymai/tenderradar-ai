export const motionPresets = Object.freeze({
  enter: "motion-fade-up",
  hover: "lift-hover",
  loading: "skeleton"
});

export function runCounters(root = document) {
  const counters = root.querySelectorAll("[data-count-to]");
  counters.forEach((counter) => {
    const target = Number(counter.getAttribute("data-count-to") || 0);
    if (!Number.isFinite(target)) return;
    counter.textContent = String(Math.round(target));
  });
}

export function afterRender(root = document) {
  runCounters(root);
}
