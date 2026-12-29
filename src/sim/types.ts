/** Shared shapes of the simulation. Units are pixels at reference size: a hole is 1000 × 620, x to the right, y down. */

export type Point = readonly [x: number, y: number];

/** A circle [x, y, r] or a thick line [x0, y0, x1, y1, r]. */
export type Land =
  | readonly [x: number, y: number, r: number]
  | readonly [x0: number, y0: number, x1: number, y1: number, r: number];

export type Wall = readonly [x0: number, y0: number, x1: number, y1: number];
export type Bumper = readonly [x: number, y: number, r: number];

export interface Ramp {
  readonly x: number;
  readonly top: number;
  readonly bottom: number;
}

export interface Gate {
  readonly x: number;
  readonly y: number;
  readonly swing: number;
  readonly seconds: number;
}

export interface Bowl {
  readonly radius: number;
  readonly pull: number;
}

export interface Hole {
  readonly name: string;
  readonly tee: Point;
  readonly cup: Point;
  readonly land: readonly Land[];
  readonly walls?: readonly Wall[];
  readonly bumpers?: readonly Bumper[];
  readonly ramp?: Ramp;
  readonly tilt?: Point;
  readonly gate?: Gate;
  readonly bowl?: Bowl;
}

export type Course = readonly Hole[];

export type Mode = 'rolling' | 'air' | 'falling' | 'holed' | 'done';

export interface Ball {
  /** Index of the hole, 0 to 8. */
  hole: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Height above the green, only while in the air. */
  z: number;
  vz: number;
  mode: Mode;
  /** Ticks left while falling or holed. */
  timer: number;
  /** Where the ball was last flicked. A ball that falls comes back here. */
  spotX: number;
  spotY: number;
  held: boolean;
  /** Race tick at which this hole began. */
  start: number;
  /** Race tick at which each hole was finished. */
  splits: number[];
  falls: number;
  /** Holes that ended by the time limit. */
  movedOn: number;
  /** Race tick at which the race was finished, 0 before that. */
  end: number;
}

export type SimEventKind = 'wall' | 'bumper' | 'jump' | 'land' | 'fall' | 'cup' | 'moved-on';

/** Something worth a sound or a splash. Collected only when a list is passed in. */
export interface SimEvent {
  readonly kind: SimEventKind;
  readonly x: number;
  readonly y: number;
  /** Speed into the wall for 'wall', otherwise 0. */
  readonly strength: number;
}

/** One flick of a recorded race. Power −1 means the ball was put down again without a shot. */
export type Flick = readonly [pressed: number, released: number, angle: number, power: number];
