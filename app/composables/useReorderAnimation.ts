import { nextTick, type Ref } from "vue";

export function useReorderAnimation(list: Readonly<Ref<HTMLElement | undefined>>, axis: "x" | "y") {
  const edge = axis === "x" ? "left" : "top";
  const scroll = axis === "x" ? "scrollLeft" : "scrollTop";
  const translate = axis === "x" ? "translateX" : "translateY";
  const animations = new WeakMap<Element, Animation>();

  return async () => {
    const element = list.value;
    if (!element || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Capture the current visual positions before Vue updates the order.
    const origin = element.getBoundingClientRect()[edge] - element[scroll];
    const positions = Array.from(element.children, item => ({
      item,
      position: item.getBoundingClientRect()[edge] - origin,
    }));
    await nextTick();
    if (list.value !== element) return;
    const updatedOrigin = element.getBoundingClientRect()[edge] - element[scroll];

    for (const { item, position } of positions) {
      if (!item.isConnected) continue;
      animations.get(item)?.cancel();
      const distance = position - item.getBoundingClientRect()[edge] + updatedOrigin;
      if (Math.abs(distance) < 1) continue;
      animations.set(item, item.animate(
        [{ transform: `${translate}(${distance}px)` }, { transform: `${translate}(0)` }],
        { duration: 160, easing: "ease-out" },
      ));
    }
  };
}
