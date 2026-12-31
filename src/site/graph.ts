import { PATHS, type PathId } from './paths.ts';

/** 예약 상태 그래프. 넓은 화면과 휴대폰에서 선이 겹치지 않도록 좌표를 따로 둔다. */
interface Layout {
  box: string;
  node: [number, number];
  nodes: Record<string, [number, number]>;
  /** 선의 경로, 이름표의 가운데 좌표, 이름표 너비 */
  edges: Partial<Record<PathId, [string, number, number, number]>>;
  note: [number, number, string[]];
}

const LAYOUTS: Record<'wide' | 'narrow', Layout> = {
  wide: {
    box: '0 0 1000 424', node: [130, 60],
    nodes: { 신청: [90, 80], 확정: [625, 80], 이용완료: [925, 80], 확인중: [350, 220], 노쇼: [925, 220], 취소: [625, 385] },
    edges: {
      book: ['M155 80H552', 355, 80, 176], wait: ['M90 110V220H277', 178, 220, 152], approve: ['M415 220H590V118', 502, 220, 118],
      undo: ['M350 250V385H552', 440, 385, 150], cancel: ['M632 110V347', 632, 290, 176],
      done: ['M690 80H852', 771, 80, 112], noshow: ['M672 110V220H852', 768, 220, 112],
    },
    note: [702, 380, ['취소는 끝이에요.', '다시 취소할 수 없어요.']],
  },
  narrow: {
    box: '0 0 364 572', node: [100, 46],
    nodes: { 신청: [182, 28], 확인중: [62, 172], 확정: [296, 172], 취소: [70, 400], 이용완료: [298, 400], 노쇼: [298, 536] },
    edges: {
      wait: ['M132 28H60V142', 62, 100, 120], book: ['M232 28H296V142', 294, 100, 132], approve: ['M112 172H239', 178, 172, 92],
      undo: ['M44 195V370', 57, 290, 112], cancel: ['M264 195V236H176V400H127', 178, 322, 122],
      done: ['M298 195V370', 302, 290, 106], noshow: ['M346 172H359V468H298V506', 298, 468, 106],
    },
    note: [20, 446, ['취소는 끝이에요. 다시', '취소할 수 없어요.']],
  },
};

export function graph(kind: keyof typeof LAYOUTS): string {
  const { box, node: [w, h], nodes, edges, note: [nx, ny, lines] } = LAYOUTS[kind];
  const edge = ([id, [d, x, y, width]]: [string, [string, number, number, number]]) => {
    const p = PATHS[id as PathId];
    const rows = [...p.label, p.tag];
    const height = rows.length * 19 + 12;
    const top = y - height / 2;
    return `<g class="edge${id === 'cancel' ? '' : ' next'}" data-path="${id}" tabindex="0" role="button" aria-label="${p.from}에서 ${p.to}, ${rows.join(', ')}">
      <path class="hit" d="${d}"/><path class="ln" d="${d}" marker-end="url(#${kind}-arrow)"/>
      <rect x="${x - width / 2}" y="${top}" width="${width}" height="${height}" rx="9"/>
      ${rows.map((t, i) => `<text${i === rows.length - 1 ? ' class="tc"' : ''} x="${x}" y="${top + 20 + i * 19}">${t}</text>`).join('')}</g>`;
  };
  return `<svg class="${kind}" viewBox="${box}" role="group" aria-label="예약 상태 그래프">
    <defs><marker id="${kind}-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="13" markerHeight="13" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z" fill="#22302c"/></marker></defs>
    ${Object.entries(edges).map(edge).join('')}
    ${Object.entries(nodes).map(([name, [x, y]]) => `<g class="node" data-status="${name}"><rect x="${x - w / 2}" y="${y - h / 2}" width="${w}" height="${h}" rx="12"/><text x="${x}" y="${y + 6}" text-anchor="middle">${name}</text></g>`).join('')}
    ${lines.map((t, i) => `<text class="note" x="${nx}" y="${ny + i * 19}">${t}</text>`).join('')}</svg>`;
}
