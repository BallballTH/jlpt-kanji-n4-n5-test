# 漢字 Kanji Memory

เว็บจำคันจิ JLPT N5 + N4 (247 ตัว) และคำศัพท์ N5 + N4 (1,307 คำ) สำหรับใช้คนเดียว รายละเอียดการออกแบบอยู่ใน [SPEC.md](SPEC.md)

- ทดสอบได้ 4 แบบ: ความหมายคันจิ / คำอ่าน (漢字読み) / 表記 / คำศัพท์→ความหมาย — เป็นตัวเลือก 4 ข้อทั้งหมด
- เก็บคะแนนแยก track ความหมาย / คำอ่าน ของคันจิ และรายคำของคำศัพท์ ความจำลดลงตามเวลา (spaced repetition)
- กรองข้อสอบตามช่วง % ได้, preset "ต้องทวนวันนี้ / จุดอ่อน / ตัวใหม่", ทำใหม่เฉพาะข้อผิด
- หมวดหมู่ (tag), แก้ความหมายไทย และจดโน้ตวิธีจำได้

---

## 1. รันบนเครื่อง

ต้องมี Node.js 20 ขึ้นไป

```bash
npm install
cp .env.example .env.local      # Windows: copy .env.example .env.local
# แก้ APP_PASSWORD ใน .env.local
npm run dev
```

เปิด http://localhost:3000 ตอนรันบนเครื่องไม่ต้องตั้งค่า Turso เพราะข้อมูลจะเก็บในไฟล์ `local.db`

## 2. ขึ้น GitHub

```bash
git init
git add .
git commit -m "Kanji Memory"
git branch -M main
git remote add origin https://github.com/BallballTH/jlpt-kanji-n4-n5-test.git
git push -u origin main
```

`.env.local` กับ `local.db` อยู่ใน `.gitignore` แล้ว รหัสผ่านจึงไม่หลุดขึ้น GitHub

## 3. Deploy บน Vercel + สร้าง DB Turso (ฟรีทั้งคู่)

1. สมัคร https://vercel.com ด้วยบัญชี GitHub
2. **Add New → Project** → เลือก repo `jlpt-kanji-n4-n5-test` → ที่ **Environment Variables** ใส่ 2 ตัว:

| ชื่อ | ค่า |
|---|---|
| `APP_PASSWORD` | รหัสผ่านเจ้าของ (ใช้ login ครั้งแรกเพื่อรับบัญชีหลัก) และเป็นรหัสเชิญถ้าไม่ได้ตั้ง `SIGNUP_CODE` |
| `SESSION_SECRET` | ข้อความสุ่มยาวๆ (สร้างด้วย `node -e "console.log(crypto.randomUUID()+crypto.randomUUID())"`) |

3. กด **Deploy** — รอบแรกจะเปิดเว็บได้ แต่ยังไม่มี DB
4. ในหน้าโปรเจกต์ไปที่แท็บ **Storage → Create Database → Turso** → เลือก plan Free → region ใกล้ๆ (เช่น Tokyo/Singapore) → **Connect** กับโปรเจกต์นี้
   Vercel จะใส่ `TURSO_DATABASE_URL` และ `TURSO_AUTH_TOKEN` ให้อัตโนมัติ
5. แท็บ **Deployments** → เมนู ⋯ ของอันล่าสุด → **Redeploy** (เพื่อให้ได้ env ใหม่)
6. เปิด `https://<project>.vercel.app` → login → ใช้ได้ทั้งคอมและมือถือ (กด "เพิ่มไปยังหน้าจอโฮม" บนมือถือจะเหมือนแอป)

ไม่ต้องสร้างตารางเอง แอปจะสร้างให้ตอนเปิดใช้ครั้งแรก
หลังจากนี้ทุกครั้งที่ `git push` Vercel จะ deploy ใหม่ให้อัตโนมัติ

> ทางเลือก: สร้าง DB เองที่ https://app.turso.tech แล้วใส่ `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` เองใน Environment Variables ก็ได้
> `SIGNUP_CODE` (ไม่ใส่ก็ได้) รหัสเชิญสำหรับสร้างบัญชีใหม่ — ถ้าไม่ใส่จะใช้ `APP_PASSWORD`
> `EXAM_DATE` (ไม่ใส่ก็ได้ ค่าเริ่มต้น 2026-12-06) · ถ้าเปลี่ยน `SESSION_SECRET` ทุกเครื่องต้อง login ใหม่

## บัญชีผู้ใช้

- แต่ละบัญชีมีความคืบหน้า หมวดหมู่ โน้ต และชุดฝึกของตัวเอง
- **บัญชีแรก (เจ้าของ)**: หลังอัปเดต หน้า login จะขึ้นคำแนะนำ — ตั้งชื่อผู้ใช้ที่ต้องการ + ใส่ `APP_PASSWORD` แล้วความคืบหน้าเดิมทั้งหมดจะเป็นของบัญชีนี้ (ทำได้ครั้งเดียว) จากนั้นเปลี่ยนรหัสผ่านได้ที่หน้า "บัญชี"
- **บัญชีอื่น**: หน้า login → "สร้างบัญชี" → ต้องใส่รหัสเชิญ (`SIGNUP_CODE` หรือ `APP_PASSWORD`) → เริ่มจากศูนย์
- ฐานข้อมูลเก่าถูกย้ายเป็นแบบหลายบัญชีให้อัตโนมัติตอนเปิดเว็บครั้งแรกหลัง deploy (ใน transaction เดียว)

## 4. ข้อมูลคันจิ/คำศัพท์มาจากไหน

- คันจิ N5 80 ตัว + N4 167 ตัว จากลิสต์ของ Jonathan Waller (tanos.co.uk) — JLPT ไม่มีลิสต์ทางการตั้งแต่ปี 2010 ทุกเว็บใช้ลิสต์ที่รวบรวมเอง
- คำศัพท์: ลิสต์คำศัพท์ N5/N4 ของ tanos ทั้ง 1,307 คำ (รวมคำคานะล้วนและคาตาคานะ) ความหมายไทยร่างเอง แก้ได้ในหน้า "คำศัพท์"
- คำที่ใช้ถามคำอ่าน/表記 ของคันจิ: คำ JLPT ที่คันจิทุกตัวอยู่ใน 247 ตัวนี้ + คำ common จาก JMdict ที่เติมให้คันจิทุกตัวมีอย่างน้อย 3 คำ

## 5. โครงสร้างโปรเจกต์

```
src/
  data/kanji.json, words.json   ข้อมูลคันจิ/คำศัพท์ (static)
  lib/memory.ts                 สูตรความจำ / half-life / สถานะ
  lib/kana.ts                   สร้างตัวลวงคำอ่าน (เสียงยาว, เสียงขุ่น, っ, ゃゅょ)
  lib/pool.ts                   กรอง + สุ่มคันจิตามตั้งค่า quiz
  lib/quiz.ts                   สร้างคำถาม 3 แบบ
  lib/repo.ts, db.ts            ฐานข้อมูล (libSQL / Turso)
  proxy.ts                      เช็ค login ทุก request
  app/(main)/...                หน้าเว็บ
scripts/build_data.py           สคริปต์สร้าง kanji.json / words.json ใหม่
scripts/meanings.tsv            ความหมายไทย/อังกฤษเริ่มต้นของคันจิ
scripts/vocab_th.tsv            ความหมายไทยเริ่มต้นของคำศัพท์
```

## เครดิตข้อมูล

- ลิสต์คันจิและคำศัพท์ JLPT: Jonathan Waller, [tanos.co.uk](https://www.tanos.co.uk/jlpt/) (CC BY) ผ่าน [Bluskyo/JLPT_Vocabulary](https://github.com/Bluskyo/JLPT_Vocabulary)
- ข้อมูลคันจิ/คำศัพท์: [kanjiapi.dev](https://kanjiapi.dev) (KANJIDIC / JMdict © EDRDG)
- ส่วนประกอบคันจิ, ส่วนบอกความหมาย/เสียง: [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) (LGPL) · ชื่อ/ความหมายบุชุ: [Kanji alive](https://github.com/kanjialive/kanji-data-media) (CC BY 4.0) · เส้นขีดและโครงสร้าง: [KanjiVG](https://kanjivg.tagaini.net) © Ulrich Apel (CC BY-SA 3.0) — รวมด้วย `scripts/build_etymology.py`; คำอธิบาย "ที่มา" และ "ช่วยจำ" ภาษาไทยเขียนเอง (`scripts/ety_th.tsv`)
- ชนิดคำ (คำนาม/กริยากลุ่ม/自他/い・な形容詞) และคำแปลอังกฤษ: JMdict ผ่าน [jmdict-simplified](https://github.com/scriptin/jmdict-simplified) — สร้างด้วย `scripts/jmdict_pos.py` → `scripts/jmdict_pos.json`
