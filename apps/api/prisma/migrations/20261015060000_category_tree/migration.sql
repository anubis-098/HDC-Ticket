ALTER TABLE "categories" ADD COLUMN "parent_id" UUID;
ALTER TABLE "categories" ADD CONSTRAINT "categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "categories_parent_id_is_active_sort_order_idx" ON "categories"("parent_id", "is_active", "sort_order");

DO $$
DECLARE item RECORD;
BEGIN
  FOR item IN
    SELECT * FROM (VALUES
      (0, 0, 'hardware', 'อุปกรณ์ IT Hardware & Device', NULL),
      (0, 1, 'internet', 'อินเตอร์เน็ต', NULL),
      (0, 2, 'programs', 'โปรแกรม / ระบบงาน', NULL),
      (0, 3, 'mail', 'อีเมล', NULL),
      (0, 4, 'misc', 'อื่น ๆ', NULL),
      (1, 0, 'hardware_computer', 'คอมพิวเตอร์ / แลปท็อป', 'hardware'),
      (1, 1, 'hardware_printer', 'เครื่องพิมพ์', 'hardware'),
      (1, 2, 'hardware_handheld', 'Handheld / RF / PDA', 'hardware'),
      (1, 3, 'hardware_walkie', 'Walkie Talkie', 'hardware'),
      (1, 0, 'internet_wifi_no', 'WiFi ไม่สามารถเชื่อมต่อได้', 'internet'),
      (1, 1, 'internet_wifi_problem', 'WiFi มีปัญหา', 'internet'),
      (1, 2, 'internet_lan', 'LAN', 'internet'),
      (1, 0, 'program_manhattan', 'Manhattan WMoS', 'programs'),
      (1, 1, 'program_lois', 'LoIS WMoS', 'programs'),
      (1, 0, 'mail_upgrade', 'ขออัพเกรด Email เป็น 50GB', 'mail'),
      (1, 1, 'mail_other', 'อื่น ๆ', 'mail'),
      (2, 0, 'computer_password', 'จำรหัสเข้าเครื่องไม่ได้', 'hardware_computer'),
      (2, 1, 'computer_new', 'ขอเครื่องสำหรับพนักงานใหม่', 'hardware_computer'),
      (2, 2, 'computer_move', 'ขอย้ายตำแหน่งติดตั้ง', 'hardware_computer'),
      (2, 3, 'computer_other', 'อื่น ๆ', 'hardware_computer'),
      (2, 0, 'printer_a4', 'เครื่องพิมพ์เอกสาร A4', 'hardware_printer'),
      (2, 1, 'printer_label', 'เครื่องพิมพ์ Label', 'hardware_printer'),
      (2, 0, 'handheld_wifi', 'WiFi หลุดการเชื่อมต่อ', 'hardware_handheld'),
      (2, 1, 'handheld_power', 'เครื่องเปิดไม่ติด', 'hardware_handheld'),
      (2, 2, 'handheld_other', 'อื่น ๆ', 'hardware_handheld'),
      (2, 0, 'manhattan_new', 'ขอสร้าง Account ใหม่', 'program_manhattan'),
      (2, 1, 'manhattan_reset', 'จำรหัสผ่านไม่ได้ รีเซ็ตรหัสผ่าน', 'program_manhattan'),
      (2, 2, 'manhattan_locked', 'บัญชีล็อกเนื่องจากใส่รหัสผ่านผิดหลายครั้ง', 'program_manhattan'),
      (2, 3, 'manhattan_status', 'แก้ไข Status [ต้องอนุมัติจากหัวหน้างาน]', 'program_manhattan'),
      (2, 4, 'manhattan_resend', 'Resend', 'program_manhattan'),
      (2, 5, 'manhattan_rms', 'RMS', 'program_manhattan'),
      (2, 6, 'manhattan_ims', 'IMS', 'program_manhattan'),
      (2, 7, 'manhattan_other', 'อื่น ๆ', 'program_manhattan'),
      (2, 0, 'lois_new', 'ขอสร้าง User ใหม่', 'program_lois'),
      (2, 1, 'lois_reset', 'จำรหัสผ่านไม่ได้ รีเซ็ตรหัสผ่าน', 'program_lois'),
      (2, 2, 'lois_locked', 'บัญชีล็อกเนื่องจากใส่รหัสผ่านผิดหลายครั้ง', 'program_lois'),
      (2, 3, 'lois_po', 'สถานะ PO ผิดปกติ', 'program_lois'),
      (2, 4, 'lois_supplier', 'สถานะ Supplier ผิดปกติ', 'program_lois'),
      (2, 5, 'lois_other', 'อื่น ๆ', 'program_lois'),
      (3, 0, 'a4_driver', 'ติดตั้งไดร์เวอร์', 'printer_a4'),
      (3, 1, 'a4_quality', 'กระดาษพิมพ์ไม่ชัด / เปื้อน', 'printer_a4'),
      (3, 2, 'a4_jam', 'กระดาษติด แก้ไขเบื้องต้นแล้วไม่หาย', 'printer_a4'),
      (3, 3, 'a4_ink', 'หมึกหมด', 'printer_a4'),
      (3, 4, 'a4_other', 'อื่น ๆ', 'printer_a4'),
      (3, 0, 'label_driver', 'ติดตั้งไดร์เวอร์', 'printer_label'),
      (3, 1, 'label_quality', 'กระดาษพิมพ์ไม่ชัด / เปื้อน', 'printer_label'),
      (3, 2, 'label_jam', 'กระดาษติด แก้ไขเบื้องต้นแล้วไม่หาย', 'printer_label'),
      (3, 3, 'label_other', 'อื่น ๆ', 'printer_label'),
      (3, 0, 'resend_po', 'PO', 'manhattan_resend'),
      (3, 1, 'resend_do', 'DO', 'manhattan_resend'),
      (3, 2, 'resend_po_do', 'PO & DO', 'manhattan_resend')
    ) AS v(depth, sort_order, key, name, parent_key)
    ORDER BY depth, parent_key NULLS FIRST, sort_order
  LOOP
    INSERT INTO "categories" ("id", "key", "name", "parent_id", "sort_order", "is_active")
    VALUES (gen_random_uuid(), item.key, item.name,
      (SELECT id FROM "categories" WHERE key = item.parent_key), item.sort_order, true)
    ON CONFLICT ("key") DO NOTHING;
  END LOOP;
END $$;

UPDATE "categories" SET "is_active" = false
WHERE "key" IN ('computer', 'printer', 'network', 'software', 'email', 'other');
