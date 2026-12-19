import type { Lang } from '../i18n/messages';

const S = {
  ar: {
    room: 'الأوضة', units: 'الوحدات', elev: 'الواجهات', materials: 'الخامات', export: 'التصدير',
    notBuilt: 'لسه متعملتش', materialsNote: 'الخامات والألوان لسه متعملتش. مفيش زرار وهمي هنا.',
    threeDNote: 'العرض ٣د شغال في الوقت الحقيقي، مش راي-تريسينج. اسحب بصباع تلف، وبصباعين تعمل زوم. دوس على أي وحدة تحددها.', viewCorner: 'زاوية', viewTop: 'من فوق', viewEye: 'مستوى العين', viewFront: 'قبل حيطة', ceilingOn: 'السقف', wallsOn: 'الحيطان', threeD: '٣د',
    width: 'العرض', length: 'الطول', apply: 'طبّق', rect: 'مستطيل', lShape: 'حرف L', uShape: 'حرف U',
    notchW: 'عرض القطع', notchD: 'عمق القطع', ceiling: 'ارتفاع السقف',
    resetWarn: 'تغيير شكل الأوضة هيمسح الوحدات والأبواب. كمّل؟',
    walls: 'الحيطان', wall: 'حيطة', openings: 'أبواب وشبابيك', addDoor: '＋ باب', addWindow: '＋ شباك',
    door: 'باب', window: 'شباك', along: 'من أول الحيطة', fromEnd: 'من آخر الحيطة', sill: 'العتبة من الأرض', head: 'الأعلى من الأرض', sillHint: 'ارتفاع الحرف السفلي للشباك عن البلاط', heightHint: 'الفتحة نفسها، من تحت لفوق', headReadOnly: 'الأعلى من الأرض', warnAboveCeiling: 'طالع فوق السقف بـ', heightWin: 'ارتفاع الشباك', heightDoor: 'ارتفاع الباب', cm: 'سم', warnHead: 'الأعلى لازم يكون أعلى من العتبة.', warnShort: 'ده قصير أوي، أقل من 40 سم.', warnTall: 'ده عالي أوي، أكتر من 250 سم.',
    hinge: 'المفصلات', swing: 'الفتح', start: 'من البداية', end: 'من النهاية', inside: 'لجوّه', outside: 'لبرّه',
    delete: 'حذف', add: 'ضيف', catalogue: 'ضيف وحدة', onWall: 'على حيطة', name: 'الاسم', depth: 'العمق', height: 'الارتفاع',
    elevation: 'من الأرض', doors: 'دروف', drawers: 'أدراج', shelves: 'رفوف', legA: 'ضلع ١', legB: 'ضلع ٢',
    depthA: 'عمق ١', depthB: 'عمق ٢', selected: 'الوحدة المختارة', none: 'مفيش وحدات لسه.',
    issues: 'مشاكل', noIssues: 'مفيش مشاكل.', undo: 'تراجع', redo: 'إعادة', projects: 'المشاريع', newProject: 'مشروع جديد', newProjectPlaceholder: 'اسم المطبخ', newProjectDefault: 'مطبخ',
    open: 'افتح', duplicate: 'نسخة', rename: 'اسم', sample: 'حمّل المطبخ التجريبي', importFile: 'استيراد ملف',
    measureChip: 'المتر:', worktopT: 'سمك الرخام (مم)', exportJson: 'نزّل المشروع .kcad.json', exportSceneJson: 'نزّل المشهد كامل JSON', exportGlb: 'نزّل مشهد 3D (GLB)', exportSceneNote: 'الـJSON فيه كل قياس، والـGLB ملف 3D يتفتح في بلندر أو أي عارض.', exportSvg: 'نزّل المسقط SVG', exportPdf: 'نزّل ورقة PDF', exportPng: 'نزّل المسقط PNG', exportWorking: 'بيجهّز الملف…', exportNote: 'الورقة: المسقط وواجهة كل حيطة. DXF وقايمة التقطيع لسه متعملتش.',
    saved: 'اتحفظ', build: 'إصدار', saving: 'بيحفظ…', saveErr: 'مشكلة في الحفظ', fit: 'ملاءمة', lang: 'EN',
    wallLenNote: 'القياس جوّه الأوضة. تغيير طول حيطة بيحرك الحيطة اللي بعدها وبيحافظ على الزوايا.',
    rectOnly: 'الأوضة مش مستطيلة: غيّر طول كل حيطة لوحدها.', confirmDelete: 'تمسح المشروع ده؟', corner: 'ركنة',
    template: 'ابدأ من قالب', shapeNote: 'المقاس اللي فوق هو اللي بيتبني عليه الشكل. مفيش تغيير بيتمسح من غير سؤال.', straight: 'مستقيم', lTpl: 'L', uTpl: 'U', galley: 'جاليري', tplWarn: 'القالب بيستبدل وحدات المشروع. كمّل؟', fillWall: 'املا الحيطة دي', fillFull: 'الحيطة دي مليانة، مفيش مكان فاضي.', fillTight: 'في مكان فاضي بس أصغر من أصغر عرض وحدة، مش كفاية لوحدة.', fillUpper: 'املا العلوي', pos: 'المكان', rot: 'الدوران', rotate: 'لف', doorType: 'نوع الدرف', glassF: 'زجاج', panelF: 'بانل', leaves: 'عدد الدرف', drawersAt: 'مكان الأدراج', topB: 'فوق', bottomB: 'تحت', frontProblem: 'الواجهة فيها مشكلة', drawerH: 'ارتفاع درج', leafW: 'عرض ضلفة', elevNote: 'كل حيطة لوحدها، بالارتفاعات وتقسيم الضلف والأدراج من الموديل. الألمونيوم مش خشب.', sepBefore: 'فاصل قبله', sepAfter: 'فاصل بعده', sepHint: 'فاصل 20 مم بيقف جنب الجهاز بعمقه وارتفاعه.', takesWall: 'بياخد', takesWallEnd: 'مم من حيطة', takesBoth: 'من حيطتين', settings: 'إعدادات الملا', winClear: 'خلوص جنب الشباك (مم)', minUnit: 'أصغر عرض وحدة (مم)', leftover: 'الفاضي على الحيطة', leftoverAfter: 'الفاضي بعد الملا', fillerOf: 'حشو بعرض', elevNoteWide: 'الحيطان الأربعة مع بعض، بالارتفاعات وتقسيم الضلف والأدراج من الموديل. الألمونيوم مش خشب.',
  },
  en: {
    room: 'Room', units: 'Units', elev: 'Elevations', materials: 'Materials', threeD: '3D', export: 'Export',
    notBuilt: 'Not built yet', materialsNote: 'Materials and colours are not built yet. No fake controls here.',
    threeDNote: 'The 3D view runs in real time, not ray-traced. Drag to orbit, pinch to zoom, tap a unit to select it.', viewCorner: 'Corner', viewTop: 'Top', viewEye: 'Eye level', viewFront: 'Front of wall', ceilingOn: 'Ceiling', wallsOn: 'Walls',
    width: 'Width', length: 'Length', apply: 'Apply', rect: 'Rectangle', lShape: 'L shape', uShape: 'U shape',
    notchW: 'Cut width', notchD: 'Cut depth', ceiling: 'Ceiling height',
    resetWarn: 'Changing the room shape clears units and openings. Continue?',
    walls: 'Walls', wall: 'Wall', openings: 'Doors and windows', addDoor: '+ Door', addWindow: '+ Window',
    door: 'Door', window: 'Window', along: 'From the wall start', fromEnd: 'From the wall end', sill: 'Sill height', head: 'Head height', sillHint: 'Height of the bottom edge above the floor', heightHint: 'The opening itself, bottom to top', headReadOnly: 'Top above the floor', warnAboveCeiling: 'Pokes above the ceiling by', heightWin: 'Window height', heightDoor: 'Door height', cm: 'cm', warnHead: 'The top must be above the sill.', warnShort: 'That is very short, under 40 cm.', warnTall: 'That is very tall, over 250 cm.',
    hinge: 'Hinge', swing: 'Swing', start: 'Start', end: 'End', inside: 'Inside', outside: 'Outside',
    delete: 'Delete', add: 'Add', catalogue: 'Add a unit', onWall: 'on wall', name: 'Name', depth: 'Depth', height: 'Height',
    elevation: 'Height off floor', doors: 'Doors', drawers: 'Drawers', shelves: 'Shelves', legA: 'Leg 1', legB: 'Leg 2',
    depthA: 'Depth 1', depthB: 'Depth 2', selected: 'Selected unit', none: 'No units yet.',
    issues: 'Issues', noIssues: 'No issues.', undo: 'Undo', redo: 'Redo', projects: 'Projects', newProject: 'New project', newProjectPlaceholder: 'Kitchen name', newProjectDefault: 'Kitchen',
    open: 'Open', duplicate: 'Duplicate', rename: 'Rename', sample: 'Load sample kitchen', importFile: 'Import file',
    measureChip: 'Tape:', worktopT: 'Worktop thickness (mm)', exportJson: 'Download project .kcad.json', exportSceneJson: 'Download full scene JSON', exportGlb: 'Download 3D scene (GLB)', exportSceneNote: 'The JSON carries every measurement; the GLB opens in Blender or any glTF viewer.', exportSvg: 'Download plan SVG', exportPdf: 'Download PDF sheet', exportPng: 'Download plan PNG', exportWorking: 'Preparing the file…', exportNote: 'The sheet has the plan and one page per wall. DXF and the cut list are not built yet.',
    saved: 'Saved', build: 'Build', saving: 'Saving…', saveErr: 'Save problem', fit: 'Fit', lang: 'ع',
    wallLenNote: 'Measured inside the room. Changing a wall length slides the next wall and keeps the angles.',
    rectOnly: 'Room is not a rectangle: edit each wall length.', confirmDelete: 'Delete this project?', corner: 'Corner',
    template: 'Start from a template', shapeNote: 'The width and length above are the ones the shape uses. Nothing is discarded without asking.', straight: 'Straight', lTpl: 'L', uTpl: 'U', galley: 'Galley', tplWarn: 'The template replaces the units in this project. Continue?', fillWall: 'Fill this wall', fillFull: 'This wall is already full.', fillTight: 'The free space is narrower than the smallest unit, too small for a unit.', fillUpper: 'Fill wall units', pos: 'Position', rot: 'Rotation', rotate: 'Rotate', doorType: 'Door type', glassF: 'Glass', panelF: 'Panel', leaves: 'Leaves', drawersAt: 'Drawers sit', topB: 'Top', bottomB: 'Bottom', frontProblem: 'Front problem', drawerH: 'Drawer height', leafW: 'Leaf width', elevNote: 'One wall at a time, heights and the leaf and drawer divisions read from the model. Aluminium, not wood.', sepBefore: 'Separator before', sepAfter: 'Separator after', sepHint: 'A 20 mm panel standing beside the appliance, at its depth and height.', takesWall: 'Takes', takesWallEnd: 'mm of wall', takesBoth: 'of two walls', settings: 'Fill settings', winClear: 'Window side clearance (mm)', minUnit: 'Minimum unit width (mm)', leftover: 'Free on wall', leftoverAfter: 'Free after filling', fillerOf: 'filler, width', elevNoteWide: 'All four walls together, heights and the leaf and drawer divisions read from the model. Aluminium, not wood.',
  },
} as const;

export type Strings = { [K in keyof (typeof S)['ar']]: string };
export const strings = (lang: Lang): Strings => S[lang];
