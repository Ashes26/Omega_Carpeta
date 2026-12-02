import { InventarioItem, YgoCard } from '@/types/database';

export type CategoriaCarta = 'all' | 'Monster' | 'Spell' | 'Trap';

export interface FiltrosCatalogo {
  categoria: CategoriaCarta;
  buscarEnTexto: boolean;
  atributos: string[];
  race: string;
  mecanicas: string[];
  excluirTuner: boolean;
  nivel: number | null;
  iconos: string[];
}

export const FILTROS_INICIALES: FiltrosCatalogo = {
  categoria: 'all',
  buscarEnTexto: false,
  atributos: [],
  race: '',
  mecanicas: [],
  excluirTuner: false,
  nivel: null,
  iconos: [],
};

const MECANICAS_CONOCIDAS = [
  'Normal',
  'Effect',
  'Ritual',
  'Fusion',
  'Synchro',
  'Xyz',
  'Pendulum',
  'Link',
  'Tuner',
  'Flip',
  'Spirit',
  'Union',
  'Gemini',
  'Toon',
];

export interface CardMetadata {
  card_type: 'Monster' | 'Spell' | 'Trap' | null;
  frame_type: string | null;
  race: string | null;
  attribute: string | null;
  level: number | null;
  typeline: string[] | null;
  card_desc: string | null;
}

export function extraerMetadatosYgo(card: YgoCard): CardMetadata {
  const typeStr = (card.type ?? '').toLowerCase();
  const frame = (card.frameType ?? '').toLowerCase();

  let card_type: 'Monster' | 'Spell' | 'Trap' | null = null;
  if (typeStr.includes('spell') || frame === 'spell') {
    card_type = 'Spell';
  } else if (typeStr.includes('trap') || frame === 'trap') {
    card_type = 'Trap';
  } else if (typeStr.includes('monster') || typeStr.includes('token') || card.attribute) {
    card_type = 'Monster';
  }

  let typeline: string[] | null = null;
  if (card_type === 'Monster') {
    const set = new Set<string>();
    if (Array.isArray(card.typeline)) {
      for (const t of card.typeline) set.add(t);
    }
    for (const m of MECANICAS_CONOCIDAS) {
      if (typeStr.includes(m.toLowerCase())) set.add(m);
    }
    if (card.race) set.add(card.race);
    typeline = Array.from(set);
  }

  return {
    card_type,
    frame_type: card.frameType ?? null,
    race: card.race ?? null,
    attribute: card.attribute ?? null,
    level: card.level ?? card.linkval ?? null,
    typeline,
    card_desc: card.desc ?? null,
  };
}

export function contarFiltrosActivos(f: FiltrosCatalogo): number {
  let count = 0;
  if (f.categoria !== 'all') count++;
  if (f.buscarEnTexto) count++;
  if (f.atributos.length > 0) count += f.atributos.length;
  if (f.race) count++;
  if (f.mecanicas.length > 0) count += f.mecanicas.length;
  if (f.excluirTuner) count++;
  if (f.nivel !== null) count++;
  if (f.iconos.length > 0) count += f.iconos.length;
  return count;
}

export function filtrarInventario(
  inventario: InventarioItem[],
  busqueda: string,
  soloDisponibles: boolean,
  filtros: FiltrosCatalogo
): InventarioItem[] {
  const q = busqueda.trim().toLowerCase();

  return inventario.filter((item) => {
    if (soloDisponibles && item.stock_disponible <= 0) return false;

    if (q) {
      const enNombre = item.nombre.toLowerCase().includes(q);
      const enRareza = item.set_code_rareza.toLowerCase().includes(q);
      const enBase = (item.base?.nombre ?? '').toLowerCase().includes(q);
      const enTexto = filtros.buscarEnTexto
        ? (item.card_desc ?? '').toLowerCase().includes(q)
        : false;
      if (!enNombre && !enRareza && !enBase && !enTexto) return false;
    }

    if (filtros.categoria !== 'all' && item.card_type !== filtros.categoria) {
      return false;
    }

    if (filtros.categoria === 'Monster') {
      if (filtros.atributos.length > 0) {
        if (!item.attribute || !filtros.atributos.includes(item.attribute)) return false;
      }
      if (filtros.race && item.race !== filtros.race) return false;
      if (filtros.nivel !== null && item.level !== filtros.nivel) return false;

      const tl = (item.typeline ?? []).map((t) => t.toLowerCase());
      if (filtros.mecanicas.length > 0) {
        const cumpleTodas = filtros.mecanicas.every((m) => tl.includes(m.toLowerCase()));
        if (!cumpleTodas) return false;
      }
      if (filtros.excluirTuner && tl.includes('tuner')) return false;
    }

    if (filtros.categoria === 'Spell' || filtros.categoria === 'Trap') {
      if (filtros.iconos.length > 0) {
        if (!item.race || !filtros.iconos.includes(item.race)) return false;
      }
    }

    return true;
  });
}