// Shared data for the first-screen crystal worlds. IDs point to the existing
// catalogue and beads/*.png assets, so the entry scene never invents stock.
export const CRYSTAL_ENTRY_CHOICES = Object.freeze([
  Object.freeze({
    id: 'amethyst',
    category: '紫水晶',
    label: { zh: '紫水晶', en: 'Amethyst' },
    hero: 'amu',
    beads: Object.freeze(['amu', 'lv8', 'amu']),
    scene: 'nebula',
    palette: Object.freeze(['#140b2e', '#5b1c91', '#dca6ff']),
    description: { zh: '紫色星云在晶体深处缓慢呼吸', en: 'A violet nebula breathing inside the crystal' }
  }),
  Object.freeze({
    id: 'aquamarine',
    category: '海蓝宝',
    label: { zh: '海蓝宝', en: 'Aquamarine' },
    hero: 'lx07',
    beads: Object.freeze(['lx07', 'lx08', 'lx09']),
    scene: 'deep-sea',
    palette: Object.freeze(['#031929', '#087b9e', '#b9f4ff']),
    description: { zh: '深海之下，阳光穿过水面落进晶体', en: 'Sunbeams fall through the surface into a deep sea' }
  }),
  Object.freeze({
    id: 'rose',
    category: '粉晶',
    label: { zh: '粉晶', en: 'Rose quartz' },
    hero: 'pq10',
    beads: Object.freeze(['pq10', 'lx01', 'lx02', 'lx03']),
    scene: 'pink-cloud',
    palette: Object.freeze(['#2b102e', '#d56d9c', '#ffe1ed']),
    description: { zh: '粉色云海翻涌，花瓣缓慢飘落', en: 'Pink clouds drift while petals fall slowly' }
  }),
  Object.freeze({
    id: 'golden-rutile',
    category: '金发晶',
    label: { zh: '金发晶', en: 'Golden rutile quartz' },
    hero: 'gr8',
    beads: Object.freeze(['gr8', 'lx28']),
    scene: 'golden-threads',
    palette: Object.freeze(['#1a1204', '#956319', '#ffe9a1']),
    description: { zh: '无数金色丝线在晶体内部悬浮', en: 'Countless golden threads float inside the crystal' }
  })
]);

const CRYSTAL_ENTRY_ALIASES = Object.freeze({ 'rose-quartz': 'rose', rutile: 'golden-rutile' });
export const crystalEntryById = id => { const key = CRYSTAL_ENTRY_ALIASES[id] || id; return CRYSTAL_ENTRY_CHOICES.find(x => x.id === key) || CRYSTAL_ENTRY_CHOICES[0]; };





