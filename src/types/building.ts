export const BuildingType = {
  HOUSE: 8,
  SHOP: 9,
  SCHOOL: 10,
} as const;
export type BuildingType = (typeof BuildingType)[keyof typeof BuildingType];

export interface BuildingCell {
  row: number;
  col: number;
  type: BuildingType;
  /** Taille en cellules (1, 2 ou 3). 0 = sous-cellule d'un bâtiment multi-case */
  size: number;
  /** Progression de l'animation de construction, 0..1 */
  growProgress: number;
  /** Âge en tours depuis apparition */
  age: number;
}
