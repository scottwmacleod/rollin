export function countRender(name: string): void {
  if (import.meta.env.MODE === "e2e") {
    const key = `__rollinRenders_${name}`;
    Reflect.set(globalThis, key, Number(Reflect.get(globalThis, key) ?? 0) + 1);
  }
}
