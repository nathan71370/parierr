// One shared clock for every countdown on screen.
export const clock = $state({ now: Date.now() });
setInterval(() => {
  clock.now = Date.now();
}, 250);
