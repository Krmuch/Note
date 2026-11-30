import { vi } from 'vitest';
import '@testing-library/jest-dom/vitest';

// Node 26+ 在不带 --localstorage-file 时 globalThis.localStorage 为 undefined，
// 遮蔽 jsdom 的实现，导致 localStorage.clear() 报错。
// 这里补一个内存 polyfill。注意：Storage.prototype 上的 vi.spyOn 拦截不到它
// （Storage.prototype 方法有品牌检查），测试中应直接 spy localStorage 对象。
if (typeof globalThis.localStorage === 'undefined') {
  const _store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    writable: true,
    configurable: true,
    value: {
      getItem: (key: string) => _store.get(key) ?? null,
      setItem: (key: string, value: string) => { _store.set(key, String(value)); },
      removeItem: (key: string) => { _store.delete(key); },
      clear: () => { _store.clear(); },
      get length() { return _store.size; },
      key: (index: number) => [..._store.keys()][index] ?? null,
    },
  });
}
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation(query => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

Object.defineProperty(window, 'IntersectionObserver', {
  writable: true,
  configurable: true,
  value: vi.fn().mockImplementation(() => ({
    observe: vi.fn(),
    unobserve: vi.fn(),
    disconnect: vi.fn(),
  })),
});

// jsdom 未实现 scrollIntoView，而浮层（斜杠命令 / 快速打开）用它滚动高亮项
Object.defineProperty(Element.prototype, 'scrollIntoView', {
  writable: true,
  configurable: true,
  value: vi.fn(),
});

Object.defineProperty(global, 'requestAnimationFrame', {
  writable: true,
  value: vi.fn((cb) => setTimeout(cb, 0)),
});

Object.defineProperty(global, 'cancelAnimationFrame', {
  writable: true,
  value: vi.fn((id) => clearTimeout(id)),
});