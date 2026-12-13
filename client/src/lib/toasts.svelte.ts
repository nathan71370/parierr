// Short messages at the bottom of the screen (an error, chips received).
export interface Toast {
  id: number;
  type: 'error' | 'good' | 'info';
  text: string;
}

export const toasts = $state<{ list: Toast[] }>({ list: [] });
let nextId = 0;

export function toast(type: Toast['type'], text: string): void {
  const id = ++nextId;
  toasts.list.push({ id, type, text });
  setTimeout(() => {
    toasts.list = toasts.list.filter((x) => x.id !== id);
  }, 4200);
}
