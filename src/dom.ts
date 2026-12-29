type Attributes = Readonly<Record<string, string | number | boolean | undefined>>;

/** Makes an element. Text always goes in as text, so a name from a day file can never become part of the page. */
export function make<K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Attributes = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== false) element.setAttribute(name, value === true ? '' : String(value));
  }
  element.append(...children);
  return element;
}

export function button(text: string, press: () => void, look = ''): HTMLButtonElement {
  const element = make('button', { type: 'button', class: look || undefined }, text);
  element.addEventListener('click', press);
  return element;
}

/** Changes a text only when it is another one, so the page does no needless work 60 times a second. */
export function write(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}
