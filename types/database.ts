export type RolUsuario = 'jugador' | 'admin';
export type TipoPropiedad = 'donada' | 'prestada_a_carpeta';
export type TipoPropiedadBase = 'donada' | 'prestada_a_carpeta' | 'externa';

export interface Perfil {
  id: string;
  nombre: string;
  apodo: string | null;
  rol: RolUsuario;
  activo: boolean;
  created_at: string;
}

export interface Base {
  id: string;
  nombre: string;
  descripcion: string | null;
  en_carpeta: boolean;
  tipo_propiedad: TipoPropiedadBase;
  dueno_id: string | null;
  dueno_externo: string | null;
  created_at: string;
}

export interface InventarioItem {
  id: string;
  card_id: number;
  nombre: string;
  imagen_url: string | null;
  set_code_rareza: string;
  stock_total: number;
  stock_disponible: number;
  tipo_propiedad: TipoPropiedad;
  dueno_id: string | null;
  base_id: string | null;
  card_type?: string | null;
  frame_type?: string | null;
  race?: string | null;
  attribute?: string | null;
  level?: number | null;
  typeline?: string[] | null;
  card_desc?: string | null;
  updated_at: string;
  dueno?: { nombre: string } | null;
  base?: { nombre: string } | null;
  banlist_tcg?: string | null;
  genesys_points?: number | null;
}

export interface YgoCard {
  id: number;
  name: string;
  type?: string;
  frameType?: string;
  desc?: string;
  race?: string;
  attribute?: string;
  level?: number;
  linkval?: number;
  typeline?: string[];
  card_images: {
    id?: number;
    image_url?: string;
    image_url_small: string;
  }[];
  card_sets?: {
    set_name: string;
    set_code: string;
    set_rarity: string;
    set_rarity_code: string;
  }[];
  banlist_info?: {
    ban_tcg?: 'Forbidden' | 'Limited' | 'Semi-Limited' | string;
    ban_ocg?: string;
  };
  misc_info?: Array<{
    genesys_points?: number;
    genesys_ocg_points?: number;
  }>;
}

export type TipoPrestamo =
  | 'carpeta_a_jugador'
  | 'carpeta_a_externo'
  | 'entre_jugadores'
  | 'a_externo'
  | 'externo_a_jugador'
  | 'externo_a_carpeta';

export type EstadoPrestamo =
  | 'activo_sin_auditar'
  | 'activo_auditado'
  | 'devolucion_pendiente'
  | 'devuelto'
  | 'rechazado';

export interface DetalleCartaPrestamo {
  card_id: number;
  card_nombre: string;
  card_imagen_url: string | null;
  rareza: string;
  cantidad: number;
}

export interface Prestamo {
  id: string;
  tipo: TipoPrestamo;
  prestador_id: string | null;
  receptor_id: string | null;
  nombre_externo: string | null;
  inventario_id: string | null;
  base_id: string | null;
  lote_id: string | null;
  card_id: number | null;
  card_nombre: string | null;
  card_imagen_url: string | null;
  rareza: string | null;
  cantidad: number;
  detalle_cartas?: DetalleCartaPrestamo[] | null;
  estado: EstadoPrestamo;
  foto_url: string | null;
  notas: string | null;
  creado_por: string;
  fecha_creacion: string;
  fecha_devolucion: string | null;
  // Relaciones
  prestador?: { nombre: string } | null;
  receptor?: { nombre: string } | null;
  base?: { nombre: string } | null;
}

export interface AuditoriaLog {
  id: string;
  prestamo_id: string | null;
  inventario_id: string | null;
  admin_id: string;
  accion: string;
  nota: string | null;
  created_at: string;
  admin?: { nombre: string } | null;
  prestamo?: {
    card_nombre: string | null;
    cantidad: number;
    tipo: TipoPrestamo;
    nombre_externo: string | null;
    base?: { nombre: string } | null;
    prestador?: { nombre: string } | null;
    receptor?: { nombre: string } | null;
    creador?: { nombre: string } | null;
  } | null;
}