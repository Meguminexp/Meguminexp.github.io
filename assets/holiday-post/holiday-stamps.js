/**
 * The Little Holiday Post — the five seals.
 * Each seal lives beside a different kind of existing content; none of them
 * changes wishes, photos, milk tea records or achievements.
 */
export const HOLIDAY_STAMPS = [
  {
    id: 'memory',
    zh: '记忆',
    order: 1,
    number: '01',
    name: 'A Little Memory',
    category: 'MEMORY',
    line: 'A moment worth keeping.',
    discoveryNote: 'A little seal tucked on the back of this memory.',
    asset: 'assets/holiday-post/stamps/memory.svg',
    accent: '#2F5B4B',
    tilt: -6
  },
  {
    id: 'wish',
    zh: '心愿',
    order: 2,
    number: '02',
    name: 'A Little Wish',
    category: 'WISH',
    line: 'A little hope for tomorrow.',
    discoveryNote: 'A little seal resting on the corner of the Wish Conservatory.',
    asset: 'assets/holiday-post/stamps/wish.svg',
    accent: '#8A3C45',
    tilt: 5
  },
  {
    id: 'ritual',
    zh: '日常',
    order: 3,
    number: '03',
    name: 'A Little Ritual',
    category: 'LITTLE RITUAL',
    line: 'The small things we repeat.',
    discoveryNote: 'A coaster seal tucked into this tasting note.',
    asset: 'assets/holiday-post/stamps/ritual.svg',
    accent: '#A47E45',
    tilt: 6
  },
  {
    id: 'keepsake',
    zh: '珍藏',
    order: 4,
    number: '04',
    name: 'A Little Treasure',
    category: 'KEEPSAKE',
    line: 'Something we made together.',
    discoveryNote: 'A little seal tucked into the corner of our Keepsake Atlas.',
    asset: 'assets/holiday-post/stamps/keepsake.svg',
    accent: '#315B68',
    tilt: -4
  },
  {
    id: 'melody',
    zh: '旋律',
    order: 5,
    number: '05',
    name: 'A Little Melody',
    category: 'MELODY',
    line: 'A song for winter nights.',
    discoveryNote: 'A little seal resting beside the winter score.',
    asset: 'assets/holiday-post/stamps/melody.svg',
    accent: '#3C4E66',
    tilt: 5
  }
];

/** The gift is a secret for now; the scratch-off foil on the certificate reveals only this little hint. */
export const GIFT_HINT = { en: 'Little Christmas Tree', zh: '小圣诞树' };

export const STAMP_IDS = HOLIDAY_STAMPS.map(s => s.id);
export const STAMP_MAP = Object.fromEntries(HOLIDAY_STAMPS.map(s => [s.id, s]));
export const STAMP_TOTAL = HOLIDAY_STAMPS.length;
