// Where the app applies its light/dark theme attribute. The normal build uses
// <html>; the GoHighLevel build points this at its own wrapper inside the shadow root.
let target: HTMLElement = document.documentElement;
export const themeTarget = () => target;
export function setThemeTarget(el: HTMLElement) { target = el; }
