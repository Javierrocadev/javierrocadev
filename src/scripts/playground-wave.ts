type Target = {element: HTMLElement; visible: boolean};

export function createPlaygroundWave(grid: HTMLElement, refresh: () => void) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const animations = new Set<Animation>();
  let pending: Target[] | null = null;

  function stop() {
    for (const animation of animations) {
      animation.onfinish = null;
      animation.cancel();
    }
    animations.clear();
    pending = null;
  }

  function show(targets: Target[]) {
    for (const {element, visible} of targets) element.hidden = !visible;
    refresh();
  }

  function enter() {
    if (!pending) return;
    const next = pending;
    stop();
    // Lay out every destination cell before revealing any of its content.
    show(next);
    if (reduced.matches) return;
    next.filter(target => target.visible).forEach(({element}, index) => {
      const animation = element.animate([
        {opacity: 0, transform: 'translateY(-16px) scale(.98)'},
        {opacity: 1, transform: 'translateY(0) scale(1)'},
      ], {
        duration: 600, delay: index * 90, fill: 'backwards',
        easing: 'cubic-bezier(.22,1,.36,1)',
      });
      animations.add(animation);
      animation.onfinish = () => animations.delete(animation);
    });
  }

  function transition(targets: Target[]) {
    if (reduced.matches || !grid.animate) {
      stop();
      show(targets);
      return;
    }
    if (pending) {
      pending = targets;
      return;
    }

    const outgoing = targets.filter(({element}) => !element.hidden);
    const frames = outgoing.map(({element}) => {
      const {opacity, transform} = getComputedStyle(element);
      return {opacity, transform};
    });
    stop();
    pending = targets;
    if (!outgoing.length) return enter();

    // Hold each exit in its original cell until the whole group has faded.
    outgoing.forEach(({element}, index) => {
      const animation = element.animate([
        frames[index],
        {opacity: 0, transform: 'translateY(-12px) scale(.98)'},
      ], {
        duration: 400, delay: Math.min(index * 55, index * 220 / Math.max(1, outgoing.length - 1)),
        fill: 'both', easing: 'cubic-bezier(.4,0,.6,1)',
      });
      animations.add(animation);
      if (index === outgoing.length - 1) animation.onfinish = enter;
    });
  }

  return {transition, disconnect: stop};
}
