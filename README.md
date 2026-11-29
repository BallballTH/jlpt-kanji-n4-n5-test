# 漢字 Kanji Memory

เว็บจำคันจิ JLPT N5 + N4 (245 ตัว) สำหรับใช้คนเดียว รายละเอียดการออกแบบอยู่ใน [SPEC.md](SPEC.md)

- ทดสอบได้ 3 แบบ: ความหมาย / คำอ่าน (漢字読み) / 表記 — เป็นตัวเลือก 4 ข้อทั้งหมด
- เก็บคะแนนแยก track ความหมายกับคำอ่าน ความจำลดลงตามเวลา (spaced repetition)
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
git remote add origin https://github.com/<username>/<repo>.git
git push -u origin main
```

`.env.local` กับ `local.db` อยู่ใน `.gitignore` แล้ว รหัสผ่านจึงไม่หลุดขึ้น GitHub

## 3. สร้างฐานข้อมูล Turso (ฟรี)

1. สมัครที่ https://app.turso.tech
2. กด **Create Database** ตั้งชื่ออะไรก็ได้ เช่น `kanji` แล้วเลือก region ที่ใกล้ เช่น Singapore / Tokyo
3. ในหน้า database ให้คัดลอก **URL** ซึ่งขึ้นต้นด้วย `libsql://...`
4. กด **Create Token** แล้วคัดลอก token

ไม่ต้องสร้างตารางเอง แอปจะสร้างให้ตอนเปิดใช้ครั้งแรก

## 4. Deploy บน Vercel (ฟรี)

1. สมัครที่ https://vercel.com ด้วยบัญชี GitHub
2. **Add New → Project** → เลือก repo นี้ → **Import**
3. ที่ **Environment Variables** ใส่ค่าเหล่านี้:

| ชื่อ | ค่า |
|---|---|
| `APP_PASSWORD` | รหัสผ่านสำหรับเข้าเว็บ |
| `SESSION_SECRET` | ข้อความสุ่มยาวๆ (สร้างได้ด้วย `node -e "console.log(crypto.randomUUID()+crypto.randomUUID())"`) |
| `TURSO_DATABASE_URL` | `libsql://...` จากข้อ 3 |
| `TURSO_AUTH_TOKEN` | token จากข้อ 3 |
| `EXAM_DATE` | (ไม่ใส่ก็ได้) วันสอบ เช่น `2026-12-06` |

4. กด **Deploy** รอสัก 1 นาทีก็จะได้ URL `https://<project>.vercel.app` เปิดได้ทั้งคอมและมือถือ

หลังจากนี้ทุกครั้งที่ `git push` Vercel จะ deploy ใหม่ให้อัตโนมัติ

> ถ้าเปลี่ยน `SESSION_SECRET` ทุกเครื่องจะต้อง login ใหม่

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
scripts/meanings.tsv            ความหมายไทย/อังกฤษเริ่มต้น
```

## เครดิตข้อมูล

- ลิสต์คันจิและคำศัพท์ JLPT: Jonathan Waller, [tanos.co.uk](https://www.tanos.co.uk/jlpt/) (CC BY) ผ่าน [Bluskyo/JLPT_Vocabulary](https://github.com/Bluskyo/JLPT_Vocabulary)
- ข้อมูลคันจิ/คำศัพท์: [kanjiapi.dev](https://kanjiapi.dev) (KANJIDIC / JMdict © EDRDG)
