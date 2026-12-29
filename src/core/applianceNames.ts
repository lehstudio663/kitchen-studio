import type { Unit } from './types';

/**
 * What appliance a unit is. New files carry `applianceKind`; older ones carry only a name, so the same
 * normalised name table serves the plan symbols, the scene export and the sink bowl. One table, so a unit
 * that draws as a sink is a sink everywhere.
 */
export type ApplianceKind = 'fridge' | 'washer' | 'cooker' | 'sink' | 'dishwasher' | 'hood' | 'heater' | 'microwave' | 'freezer' | 'duct' | 'cooler' | 'column';

export const APPLIANCE_ALIAS: Record<ApplianceKind, string[]> = {
  fridge: ['تلاجه', 'ثلاجه', 'براد', 'fridge', 'refrigerator'],
  washer: ['غساله', 'غساله ملابس', 'washing machine', 'washer'],
  cooker: ['بوتاجاز', 'بوتجاز', 'موقد', 'بلاطه', 'cooker', 'hob', 'stove', 'range', 'cooktop'],
  sink: ['حوض', 'وحده حوض', 'حوض مطبخ', 'sink', 'sink unit', 'sink base', 'kitchen sink'],
  dishwasher: ['غساله اطباق', 'غساله صحون', 'dishwasher'],
  hood: ['شفاط', 'هود', 'شفاط مطبخ', 'range hood', 'extractor', 'hood'],
  heater: ['سخان', 'سخان مياه', 'سخان ميه', 'water heater', 'hot water tank'],
  microwave: ['ميكروويف', 'مايكروويف', 'ميكرويف', 'microwave'],
  freezer: ['فريزر', 'ديب فريزر', 'مجمد', 'ديب فريز', 'freezer', 'chest freezer'],
  duct: ['ماسوره شفاط', 'دكت', 'duct', 'extractor duct'],
  // A water cooler sunk into the run, and an appliance column: a tower of oven, microwave and fridge in one carcass.
  // Both are appliances with no kitchen door in front of them, which is what the kind means here.
  cooler: ['مبرد مياه', 'كولر', 'مبرد مايه', 'water cooler', 'cooler', 'water dispenser'],
  column: ['عمود اجهزه', 'عمود أجهزة', 'تاور', 'appliance column', 'appliance tower', 'oven column'],
};

/** Names compared without diacritics, tatweel, alef forms or ta marbuta, so «وحدة حوض» meets «وحده حوض». */
export function plainName(s: string): string {
  return s.trim().toLowerCase().replace(/[\u064b-\u065f\u0670ـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ');
}

/** Legacy files predate `applianceKind`. Whole names only, never e.g. “وحدة تلاجة” to a fridge. */
export function applianceKindOf(u: Unit): ApplianceKind | 'generic' | null {
  if (u.panel || u.shape === 'corner') return null;
  if (u.applianceKind && Object.prototype.hasOwnProperty.call(APPLIANCE_ALIAS, u.applianceKind)) return u.applianceKind as ApplianceKind;
  const name = plainName(u.name);
  // A tall unit is the space a fridge or a freezer stands in, and it is named that way in his own files
  // («تلاجة» on a tall unit). It has to be recognised as an appliance there too, or the elevation draws it as a
  // cupboard with doors and the workshop builds them.
  if (u.category !== 'appliance') {
    if (u.category === 'base' && APPLIANCE_ALIAS.sink.includes(name)) return 'sink';
    if (u.category === 'tall') {
      for (const [kind, names] of Object.entries(APPLIANCE_ALIAS)) {
        if (names.includes(name) && ['fridge', 'freezer', 'oven', 'microwave'].includes(kind)) return kind as ApplianceKind;
      }
    }
    return null;
  }
  for (const [kind, names] of Object.entries(APPLIANCE_ALIAS)) if (names.includes(name)) return kind as ApplianceKind;
  return 'generic';
}
