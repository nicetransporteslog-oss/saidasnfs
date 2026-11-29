import "@testing-library/jest-dom/vitest";

/** Vitest 4 jsdom não expõe localStorage por padrão; os helpers de códigos precisam dele. */
if (!globalThis.localStorage) {
  const dados = new Map<string, string>();
  const storage: Storage = {
    get length() { return dados.size; },
    clear: () => dados.clear(),
    getItem: (chave) => dados.get(chave) ?? null,
    key: (indice) => [...dados.keys()][indice] ?? null,
    removeItem: (chave) => { dados.delete(chave); },
    setItem: (chave, valor) => { dados.set(chave, String(valor)); },
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
}

Object.defineProperty(window, "scrollTo", {
  writable: true,
  value: () => {},
});

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
