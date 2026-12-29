/**
 * What the app does, in his words, for the checklist inside it.
 *
 * He asked for this by name: a list inside the app he can read to satisfy himself that nothing is missing. It is a
 * record of what SHIPS, so it is edited in the same commit as the feature — a checklist that lags the code is worse
 * than none, because it says a thing is there when it is not.
 */
export interface IncludedItem {
  /** The group it belongs to, as he thinks of the work. */
  group: string;
  /** What it does, in one line. */
  what: string;
}

export const INCLUDED: IncludedItem[] = [
  { group: 'الأوضة', what: 'أوضة بأي عدد حيوط، بما فيها الحيطة المايلة — والحيطة المايلة بترفض تغيير طولها برسالة عربي' },
  { group: 'الأوضة', what: 'السوكلو اختياري، بارتفاع بتختاره (٨٠ افتراضي)، شريط واحد متصل بيلف الركن، وشيله بسويتش' },
  { group: 'الأوضة', what: 'الرخام: بازة ١٠٠ مم على الحيطة، وسمك الرخام من الإعدادات' },
  { group: 'الوحدات', what: 'وحدات سفلية وعلوية وعالية، وأي وحدة لون خاص بيها أو «زي الطبقة»' },
  { group: 'الوحدات', what: 'المقبض: من غير مقبض، أو البروفايل المدمج بعرض الضلفة — على الضلفة الركنية كمان (٣D + واجهة + قايمة قص)' },
  { group: 'الوحدات', what: 'أكوايز البار: نحاس رفيع / فضي / أسود طويل، رأسي على الضلفة وأفقي على الدرج' },
  { group: 'الوحدات', what: 'الركنة ١٣٥° والركنة L، وكل واحدة بميكانيزم (قلاب، كاروسيل، لو مانس، ماجيك، أدراج)' },
  { group: 'الوحدات', what: 'الركنة ٤٥° بواجهات درج — الدرج على الوش القطري بدل ضلفة واحدة' },
  { group: 'الوحدات', what: 'الميكانيزمات بمقاسات الكتالوج الرسمية — ولو الوحدة برّه المدى بيقولك ليه وبأي صفحة' },
  { group: 'الوحدات', what: 'وحدة الحوض: وش ٦٥ مم + بار فوط بعرض الوحدة − ٢٠ مم + حوض وحنفية' },
  { group: 'الوحدات', what: 'صف عرض زجاج وبوكس علوي فوق الدولاب، ونيش مفتوح بإضاءة' },
  { group: 'الوحدات', what: 'عمود رفوف مفتوح، وماسورة أدوات حائطية تحت الدولاب' },
  { group: 'الوحدات', what: 'الترولي: علبة بتتشد زي الدرج جواها جهاز، حرة المكان' },
  { group: 'الوحدات', what: 'سلات الخضار: ٣ سلات سحب، وممكن تتساب مفتوحة ببانوه مشبّك' },
  { group: 'الأجهزة', what: 'تلاجة، غسالة، بوتاجاز، غسالة أطباق، مايكروويف، فريزر، مبرد مياه، عمود أجهزة، شفاط' },
  { group: 'الأجهزة', what: 'تلاجة مدموجة: شبكة تهوية + ضلفة فوقها' },
  { group: 'الأجهزة', what: 'الشفاط: حائطي بقناة، أو سحاب مدموج تحت الدولاب — اختيار مش بديل' },
  { group: 'الرسم', what: 'مسقط بمقاسات، وواجهة لكل حيطة، وقايمة قص بالبارات والبانل' },
  { group: 'الرسم', what: 'حرف الرخام مدور أو مستقيم، وقطع ٤٥° مرسوم على المسقط عند الركنة' },
  { group: 'الرسم', what: 'كل ورقة بتقول مقياسها وبتسمّي رسمتها، والعناوين المختلطة معزولة عشان ما تتقلبش' },
  { group: 'الخامات', what: 'كتالوج ٨٣١ صف / ٤٦ شركة / ١٢ فئة، والكود الداخلي معلّم إنه كودنا' },
  { group: 'البيانات', what: 'حفظ تلقائي، نسخ احتياطية، وملف مش بيفتح مايخليش التطبيق يموت — بيقولك ويفتح اللي قبله' },
];

/** The groups, in the order the checklist shows them. */
export const includedGroups = (): Array<{ group: string; items: string[] }> => {
  const out: Array<{ group: string; items: string[] }> = [];
  for (const item of INCLUDED) {
    const found = out.find((g) => g.group === item.group);
    if (found) found.items.push(item.what);
    else out.push({ group: item.group, items: [item.what] });
  }
  return out;
};
