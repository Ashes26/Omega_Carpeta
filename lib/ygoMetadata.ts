import { InventarioItem, YgoCard } from '@/types/database';

export type CategoriaCarta = 'all' | 'Monster' | 'Spell' | 'Trap';
export type FiltroBanlistTcg =
  | 'all'
  | 'Unlimited'
  | 'Limited'
  | 'Semi-Limited'
  | 'Forbidden';

export const UMBRAL_PUNTOS_GENESYS_ALTO = 50;

export interface FiltrosCatalogo {
  categoria: CategoriaCarta;
  buscarEnTexto: boolean;
  atributos: string[];
  race: string;
  mecanicas: string[];
  excluirTuner: boolean;
  nivel: number | null;
  iconos: string[];
  banlistTcg: FiltroBanlistTcg;
  soloGenesys: boolean;
  maxPuntosGenesys: number | null;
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
  banlistTcg: 'all',
  soloGenesys: false,
  maxPuntosGenesys: null,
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
  banlist_tcg: string | null;
  genesys_points: number | null;
}

export function esIlegalEnGenesys(
  card: Pick<YgoCard, 'type' | 'frameType' | 'typeline'>
): boolean {
  const typeStr = (card.type ?? '').toLowerCase();
  const frame = (card.frameType ?? '').toLowerCase();
  const tl = (card.typeline ?? []).map((t) => t.toLowerCase());

  return (
    frame.includes('link') ||
    frame.includes('pendulum') ||
    typeStr.includes('link') ||
    typeStr.includes('pendulum') ||
    tl.includes('link') ||
    tl.includes('pendulum')
  );
}

export function extraerMetadatosYgo(
  card: YgoCard,
  genesysPoints: number | null = null
): CardMetadata {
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
    level:
      typeof card.linkval === 'number' && card.linkval > 0
        ? card.linkval
        : card.level ?? null,
    typeline,
    card_desc: card.desc ?? null,
    banlist_tcg: card.banlist_info?.ban_tcg ?? null,
    genesys_points: esIlegalEnGenesys(card) ? null : genesysPoints,
  };
}

/**
 * Consulta los puntos de Genesys para una carta individual.
 * Si es Link o Péndulo devuelve null sin hacer ninguna llamada a la API.
 */
export async function consultarPuntosGenesys(card: YgoCard): Promise<number | null> {
  if (esIlegalEnGenesys(card)) return null;

  try {
    const res = await fetch(
      `https://db.ygoprodeck.com/api/v7/cardinfo.php?id=${card.id}&format=genesys&misc=yes`
    );
    if (!res.ok) return null;
    const json = await res.json();
    const data = json.data?.[0] as YgoCard | undefined;
    if (!data) return null;
    const pts = data.misc_info?.[0]?.genesys_points;
    return typeof pts === 'number' ? pts : 0;
  } catch {
    return null;
  }
}

/**
 * Evalúa si una carta debería sacarse de la carpeta:
 * - 'sacar': Baneada en TCG y además ilegal en Genesys o con >= 50 pts.
 * - 'solo_genesys': Baneada en TCG, pero legal en Genesys con < 50 pts.
 * - 'ok': Legal en TCG (libre, limitada o semi-limitada).
 */
export function evaluarEstadoCarpeta(
  banlistTcg?: string | null,
  genesysPoints?: number | null,
  umbralAlto = UMBRAL_PUNTOS_GENESYS_ALTO
): 'sacar' | 'solo_genesys' | 'ok' {
  if (banlistTcg !== 'Forbidden') return 'ok';
  if (genesysPoints === null || genesysPoints === undefined || genesysPoints >= umbralAlto) {
    return 'sacar';
  }
  return 'solo_genesys';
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
  if (f.banlistTcg !== 'all') count++;
  if (f.soloGenesys) count++;
  if (f.maxPuntosGenesys !== null) count++;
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

    // Filtro Banlist TCG
    if (filtros.banlistTcg !== 'all') {
      if (filtros.banlistTcg === 'Unlimited') {
        if (item.banlist_tcg) return false;
      } else if (item.banlist_tcg !== filtros.banlistTcg) {
        return false;
      }
    }

    // Filtro Genesys
    if (filtros.soloGenesys || filtros.maxPuntosGenesys !== null) {
      if (item.genesys_points === null || item.genesys_points === undefined) {
        return false;
      }
      if (
        filtros.maxPuntosGenesys !== null &&
        item.genesys_points > filtros.maxPuntosGenesys
      ) {
        return false;
      }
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