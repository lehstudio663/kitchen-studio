# نشر الأبك — الخطوات بالحرف

**السبب اللي الملف ده موجود:** الـworkflow بيعمل Release على `latest` مع **كل** push، والتليفون بيسحب التحديث لوحده.
في ٣٠ ديسمبر اتنشر ٩ بيلدات في يوم واحد من غير إذن، وواحد منهم كان شغل في نصه. والتوكن اللي مع الباني **ملوش
`workflow` scope**، فبوابة `[publish]` في `.github/workflows/build.yml` **مش قابلة للرفع**. فالتحكم كله يدوي،
والخطوات دي هي اليدوي.

## النشر بقى بإيد — والقاعدة

**النشر مابقاش بيحصل على push.** الـ`Release` (الأبك) والـ`deploy` (الموقع والـPWA) الاتنين عليهم نفس الشرط:

```yaml
if: startsWith(github.ref, 'refs/tags/v') || github.event_name == 'workflow_dispatch'
```

يعني: push على فرع **بيبني ويجرّب ومابينشرش**. اللي بينشر: **تاج `v*`** أو **تشغيل بإيد**.

**الخطوتين اللي بيتنشر بيهم:**

1. **شغّل الـworkflow بإيدك:**
   ```sh
   gh workflow run build.yml --repo lehstudio663/kitchen-studio --ref build/220
   gh run list --repo lehstudio663/kitchen-studio --limit 1
   ```
2. **ابعت الرقم اللي نزل مع نتيجة القياس** — اسم التاج أو الـsha + الأرقام الأربعة (صفحات، وحدات، UNMEASURED، label FAIL) + التفاعلي ٤٨/٤٨.

**ممنوع** تاج أو deploy من غير قياس ناجح على نفس الكوميت. **مفيش نسخة توصل تليفونه غير بعد ما تتقاس وتبان.**

## قبل أي نشر — الشروط
1. البوابة قاست الكوميت: ٦٠ صفحة · صفر UNMEASURED · صفر label FAIL.
2. `npm test` خضرا على **كلون نضيف** من الـbranch، مش على الـworktree.
3. `git archive <sha> | tar -x` في مجلد نضيف → `tsc --noEmit` + `npm run build` ناجحين.
4. الكوميت اللي هيتنشر مذكور بالـsha في التقرير.

## النشر
```sh
export GH_TOKEN=<التوكن>                     # /workspace/.git-credentials
gh workflow enable  build.yml --repo lehstudio663/kitchen-studio
gh workflow run     build.yml --repo lehstudio663/kitchen-studio --ref build/220
gh run list --repo lehstudio663/kitchen-studio --limit 1      # اتبع الحالة
```
**أول ما `Release` يخلص — اقفل فورًا:**
```sh
gh workflow disable build.yml --repo lehstudio663/kitchen-studio
gh workflow list --repo lehstudio663/kitchen-studio --all --json name,state   # لازم disabled_manually
```

## بعد النشر — الإثبات
```sh
gh release view latest --repo lehstudio663/kitchen-studio --json assets   # المقاس + sha256 + updatedAt
gh release download latest --repo lehstudio663/kitchen-studio --pattern kitchen-studio.apk --dir /downloads/apk2 --clobber
unzip -l /downloads/apk2/kitchen-studio.apk | grep 'index-.*\.js'         # اسم الباندل
unzip -q /downloads/apk2/kitchen-studio.apk -d /downloads/apk2/x
grep -o "1\.0\.[0-9]* · [0-9a-f]*" /downloads/apk2/x/assets/public/assets/index-*.js | head -1   # رقم الإصدار
```
**رقم الإصدار = `1.0.<run_number>`**، والهاش اللي جنبه هاش الكود (`vite.config.ts` → `sourceHash`)، **مش هاش كوميت**.

## ممنوع
- **متلمسش `main`.** الفرع `build/220`.
- **متسيبش الـworkflow مفتوح** بعد الـRelease — دقيقة زيادة = بيلد زيادة على تليفونه.
- **متغيّرش `latest` يدويًا** إلا لو رجّعت نسخة اتوافق عليها (اتعمل مرة: `gh release upload latest <apk> --clobber`).
- **متنشرش بيلد فيه تغيير في الرسم** قبل ما البوابة تقيسه.
