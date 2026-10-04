/** Modifier state captured when a browser input event entered the game. */
export interface InputModifiers {
  readonly shift: boolean;
  readonly ctrl: boolean;
  readonly alt: boolean;
}

interface OrderedInputEventBase extends InputModifiers {
  readonly sequence: number;
  readonly time: number;
  readonly source: 'mouse' | 'touch' | 'keyboard';
}

export interface PointerInputEvent extends OrderedInputEventBase {
  readonly kind: 'pointer';
  readonly source: 'mouse' | 'touch';
  readonly type: 'leftdown' | 'leftup' | 'rightdown' | 'cancel';
  readonly x: number;
  readonly y: number;
  readonly pointerId: string;
  readonly isDouble?: boolean;
  readonly repeat: false;
}

export interface KeyInputEvent extends OrderedInputEventBase {
  readonly kind: 'key';
  readonly code: string;
  readonly repeat: boolean;
}

export type OrderedInputEvent = PointerInputEvent | KeyInputEvent;
