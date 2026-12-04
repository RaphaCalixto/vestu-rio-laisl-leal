export type ClothingCategory =
  | "top"
  | "bottom"
  | "dress"
  | "shoes"
  | "outerwear"
  | "bag"
  | "accessory";

export interface CategoryMeta {
  id: ClothingCategory;
  label: string;
  emoji: string;
  defaultPos: { x: number; y: number; scale: number; zIndex: number };
}

export const CLOTHING_CATEGORIES: CategoryMeta[] = [
  {
    id: "top",
    label: "Camisa / Blusa",
    emoji: "👚",
    defaultPos: { x: 50, y: 36, scale: 0.9, zIndex: 3 },
  },
  {
    id: "bottom",
    label: "Short / Saia / Calça",
    emoji: "🩳",
    defaultPos: { x: 50, y: 60, scale: 0.9, zIndex: 2 },
  },
  {
    id: "dress",
    label: "Vestido",
    emoji: "👗",
    defaultPos: { x: 50, y: 46, scale: 1.05, zIndex: 3 },
  },
  {
    id: "outerwear",
    label: "Casaco / Blazer",
    emoji: "🧥",
    defaultPos: { x: 50, y: 38, scale: 0.95, zIndex: 4 },
  },
  {
    id: "shoes",
    label: "Calçado",
    emoji: "👠",
    defaultPos: { x: 50, y: 82, scale: 0.68, zIndex: 5 },
  },
  {
    id: "bag",
    label: "Bolsa",
    emoji: "👜",
    defaultPos: { x: 74, y: 58, scale: 0.62, zIndex: 6 },
  },
  {
    id: "accessory",
    label: "Acessório",
    emoji: "🎀",
    defaultPos: { x: 28, y: 26, scale: 0.55, zIndex: 7 },
  },
];

export interface GarmentMeasurements {
  size: string;
  bust: string;
  waist: string;
  hip: string;
  length: string;
  shoulder: string;
}

export const EMPTY_MEASUREMENTS: GarmentMeasurements = {
  size: "",
  bust: "",
  waist: "",
  hip: "",
  length: "",
  shoulder: "",
};

export const MEASUREMENT_FIELDS: {
  key: keyof GarmentMeasurements;
  label: string;
  shortLabel: string;
  placeholder: string;
}[] = [
  { key: "size", label: "Tamanho", shortLabel: "Tam", placeholder: "Ex: P, 36" },
  { key: "bust", label: "Busto", shortLabel: "Busto", placeholder: "Ex: 86 cm" },
  { key: "waist", label: "Cintura", shortLabel: "Cintura", placeholder: "Ex: 64 cm" },
  { key: "hip", label: "Quadril", shortLabel: "Quadril", placeholder: "Ex: 94 cm" },
  { key: "length", label: "Comprimento", shortLabel: "Comp.", placeholder: "Ex: 85 cm" },
  { key: "shoulder", label: "Ombro", shortLabel: "Ombro", placeholder: "Ex: 38 cm" },
];

export interface WardrobeItem {
  id: string;
  user_id: string;
  name: string;
  brand?: string;
  category: ClothingCategory;
  color?: string;
  measurements?: string;
  measurements_data: GarmentMeasurements;
  reference_link: string;
  occasions: string[];
  original_image_path: string;
  cutout_image_path: string | null;
  is_prettified: boolean;
  created_at: string;
  /** Resolved client-side via signed URL */
  display_url?: string;
  original_url?: string;
  cutout_url?: string | null;
}

export interface CollageLayer {
  localId: string;
  wardrobe_item_id: string;
  pos_x: number;
  pos_y: number;
  scale: number;
  rotation: number;
  z_index: number;
  use_cutout: boolean;
}

export interface SavedLookItem {
  id: string;
  look_id: string;
  wardrobe_item_id: string;
  pos_x: number;
  pos_y: number;
  scale: number;
  rotation: number;
  z_index: number;
  use_cutout: boolean;
}

export interface SavedLook {
  id: string;
  user_id: string;
  name: string;
  occasion: string;
  notes: string;
  model_image_path: string;
  created_at: string;
  updated_at: string;
  look_items: SavedLookItem[];
  resolved_model_url?: string;
}

export interface StylistMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggested_item_ids: string[];
  occasion: string;
  created_at: string;
}

export interface ModelPhotoOption {
  id: string;
  label: string;
  image_path: string;
  resolved_url: string;
  is_builtin: boolean;
}

export const BUILTIN_MODEL_PHOTOS: ModelPhotoOption[] = [
  {
    id: "builtin-frontal",
    label: "Lais • Frontal",
    image_path: "/models/lais-frontal.jpg",
    resolved_url: "/models/lais-frontal.jpg",
    is_builtin: true,
  },
  {
    id: "builtin-lateral",
    label: "Lais • Lateral",
    image_path: "/models/lais-leal.jpg",
    resolved_url: "/models/lais-leal.jpg",
    is_builtin: true,
  },
];

export interface UserProfile {
  id: string;
  username: string;
  display_name: string;
  default_model_url: string;
  resolved_model_url?: string;
}

export const OCCASION_CHIPS = [
  "Jantar Romântico",
  "Brunch",
  "Festa / Balada",
  "Casual Chic",
  "Trabalho",
  "Praia / Resort",
] as const;
