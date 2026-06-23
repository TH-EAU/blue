export interface Resources {
  gold: number;
  food: number;
  wood: number;
  stone: number;
  population: number;
}

export interface ResourceDelta {
  gold?: number;
  food?: number;
  wood?: number;
  stone?: number;
  population?: number;
}
