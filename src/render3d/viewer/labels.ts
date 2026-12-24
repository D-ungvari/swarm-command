/** Caption and border over one picture of a strip; place and size in pixels. */
export function label(left: number, top: number, width: number, height: number, text: string, marked: boolean): void {
  const box = document.createElement('div');
  box.style.cssText = `position:fixed;box-sizing:border-box;left:${left}px;top:${top}px;width:${width}px;height:${height}px;border:solid ${marked ? '#ffae3a' : '#0006'};`
    + `border-width:${marked ? 3 : 0}px ${marked ? 3 : 1}px;pointer-events:none;font:12px monospace;color:${marked ? '#ffae3a' : '#cde'};display:flex;align-items:end;padding:3px`;
  box.textContent = text;
  document.body.appendChild(box);
}
