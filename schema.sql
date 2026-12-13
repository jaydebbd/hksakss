-- Cloudflare D1 Database Schema for Full School Management Portal
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS site_settings;
DROP TABLE IF EXISTS notices;
DROP TABLE IF EXISTS students;
DROP TABLE IF EXISTS results;
DROP TABLE IF EXISTS attendance;
DROP TABLE IF EXISTS gallery;






CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  designation TEXT,
  phone TEXT,
  role TEXT NOT NULL CHECK(role IN ('admin', 'headteacher', 'teacher', 'guardian')),
  permissions TEXT NOT NULL DEFAULT '[]',
  linked_student_roll TEXT,
  linked_student_class TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);




CREATE TABLE site_settings (
  setting_key TEXT PRIMARY KEY,
  setting_value TEXT NOT NULL
);

CREATE TABLE notices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'সাধারণ নোটিশ',
  content TEXT NOT NULL,
  publish_date TEXT NOT NULL,
  is_urgent INTEGER NOT NULL DEFAULT 0,
  created_by TEXT
);




CREATE TABLE students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_uid TEXT UNIQUE NOT NULL,
  roll_no TEXT NOT NULL,
  class_name TEXT NOT NULL,
  section TEXT DEFAULT 'ক',
  name TEXT NOT NULL,
  father_name TEXT,
  mother_name TEXT,
  guardian_phone TEXT,
  session_year TEXT DEFAULT '2026',
  UNIQUE(roll_no, class_name, session_year)
);

CREATE TABLE results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  roll_no TEXT NOT NULL,
  class_name TEXT NOT NULL,
  exam_name TEXT NOT NULL,
  session_year TEXT NOT NULL DEFAULT '2026',
  marks_json TEXT NOT NULL,
  total_marks REAL NOT NULL,
  gpa REAL NOT NULL,
  grade TEXT NOT NULL,
  published INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(roll_no, class_name, exam_name, session_year)
);

CREATE TABLE attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  att_date TEXT NOT NULL,
  class_name TEXT NOT NULL,
  roll_no TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('Present', 'Absent', 'Late')),
  marked_by TEXT,
  UNIQUE(att_date, class_name, roll_no)
);

CREATE TABLE gallery (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  image_url TEXT NOT NULL,
  caption TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Default Site Settings
INSERT INTO site_settings (setting_key, setting_value) VALUES
('school_name', 'আদর্শ মাধ্যমিক বিদ্যালয়'),
('school_eiin', 'EIIN: 117XXX | স্থাপিত: ১৯৬৫ খ্রি.'),
('school_address', 'উপজেলা সদর, খুলনা, বাংলাদেশ'),
('school_phone', '০১৭০০-০০০০০০'),
('school_email', 'info@schoolportal.edu.bd'),
('ticker_text', '২০২৬ শিক্ষাবর্ষের বার্ষিক পরীক্ষার ফলাফল প্রকাশিত হয়েছে। অনলাইন রেজাল্ট পোর্টাল থেকে মার্কশিট ডাউনলোড করা যাচ্ছে।'),
('hero_title', 'মানসম্মত শিক্ষা ও নৈতিক মূল্যবোধ গঠনে অঙ্গীকারবদ্ধ'),
('hero_subtitle', 'আধুনিক ডিজিটাল ব্যবস্থাপনায় পরিচালিত একটি ঐতিহ্যবাহী বিদ্যাপীঠ'),
('head_teacher_name', 'জনাব মোঃ আব্দুর রহমান'),
('head_teacher_msg', 'আমাদের বিদ্যালয়ের ওয়েবসাইটে আপনাকে স্বাগতম। তথ্যপ্রযুক্তির সর্বোচ্চ ব্যবহারের মাধ্যমে শিক্ষার্থী, শিক্ষক ও অভিভাবকদের মধ্যে সেতুবন্ধন তৈরি করাই আমাদের লক্ষ্য।'),
('about_text', 'আমাদের বিদ্যালয়টি প্রতিষ্ঠালগ্ন থেকে এলাকার শিক্ষার আলো ছড়িয়ে আসছে। অভিজ্ঞ শিক্ষকমণ্ডলী, আধুনিক বিজ্ঞানাগার, শেখ রাসেল ডিজিটাল ল্যাব ও সমৃদ্ধ গ্রন্থাগারের মাধ্যমে শিক্ষার্থীদের সুনাগরিক হিসেবে গড়ে তোলা হয়।');

-- Default Users (Password for all demo accounts: 123456)
-- SHA-256 of '123456' = 8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92
INSERT INTO users (username, password_hash, full_name, designation, phone, role, permissions, linked_student_roll, linked_student_class) VALUES
('admin', '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92', 'সুপার অ্যাডমিন (সিস্টেম নিয়ন্ত্রক)', 'আইসিটি ও সিস্টেম অ্যাডমিন', '01700000001', 'admin', '["all"]', NULL, NULL),
('headteacher', '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92', 'জনাব মোঃ আব্দুর রহমান', 'প্রধান শিক্ষক', '01700000002', 'headteacher', '["manage_notices","manage_students","manage_results","manage_attendance","manage_gallery","view_reports"]', NULL, NULL),
('teacher1', '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92', 'সহকারী শিক্ষক (বিজ্ঞান ও আইসিটি)', 'সহকারী শিক্ষক', '01700000003', 'teacher', '["manage_results","manage_attendance"]', NULL, NULL),
('guardian1', '8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92', 'মোঃ করিম উদ্দিন (অভিভাবক)', 'অভিভাবক', '01700000004', 'guardian', '["view_child_result","view_child_attendance"]', '101', 'নবম');

-- Sample Notices
INSERT INTO notices (title, category, content, publish_date, is_urgent, created_by) VALUES
('২০২৬ শিক্ষাবর্ষের বার্ষিক পরীক্ষার ফলাফল প্রকাশ সংক্রান্ত বিজ্ঞপ্তি', 'পরীক্ষা ও ফলাফল', 'সকল শ্রেণির শিক্ষার্থীদের জানানো যাচ্ছে যে, ২০২৬ শিক্ষাবর্ষের বার্ষিক পরীক্ষার ফলাফল প্রকাশিত হয়েছে। ওয়েবসাইটের রেজাল্ট পোর্টাল থেকে শ্রেণি ও রোল নম্বর দিয়ে মার্কশিট প্রিন্ট করা যাবে।', '2026-12-10', 1, 'admin'),
('আগামী ১৬ ডিসেম্বর মহান বিজয় দিবস উদযাপন কর্মসূচি', 'অনুষ্ঠান', 'মহান বিজয় দিবস উপলক্ষে সকাল ৮:০০ ঘটিকায় বিদ্যালয় প্রাঙ্গণে জাতীয় পতাকা উত্তোলন, আলোচনা সভা ও সাংস্কৃতিক অনুষ্ঠান অনুষ্ঠিত হবে। সকল শিক্ষক ও শিক্ষার্থীর উপস্থিতি বাধ্যতামূলক।', '2026-12-12', 0, 'headteacher');

-- Sample Students
INSERT INTO students (student_uid, roll_no, class_name, section, name, father_name, mother_name, guardian_phone, session_year) VALUES
('STU-2026-901', '101', 'নবম', 'ক', 'তানভীর আহমেদ', 'মোঃ করিম উদ্দিন', 'সালমা বেগম', '01700000004', '2026'),
('STU-2026-902', '102', 'নবম', 'ক', 'নুসরাত জাহান', 'মোঃ রফিকুল ইসলাম', 'আমেনা খাতুন', '01700000005', '2026'),
('STU-2026-801', '101', 'অষ্টম', 'ক', 'সাকিব আল হাসান', 'মোঃ জহিরুল হক', 'রাবেয়া খাতুন', '01700000006', '2026');

-- Sample Results
INSERT INTO results (roll_no, class_name, exam_name, session_year, marks_json, total_marks, gpa, grade, published, updated_by) VALUES
('101', 'নবম', 'বার্ষিক পরীক্ষা', '2026', '{"বাংলা":85,"ইংরেজি":82,"গণিত":92,"বিজ্ঞান":88,"তথ্য ও যোগাযোগ প্রযুক্তি":95,"ধর্ম ও নৈতিক শিক্ষা":90}', 532, 5.00, 'A+', 1, 'teacher1'),
('102', 'নবম', 'বার্ষিক পরীক্ষা', '2026', '{"বাংলা":76,"ইংরেজি":74,"গণিত":81,"বিজ্ঞান":79,"তথ্য ও যোগাযোগ প্রযুক্তি":88,"ধর্ম ও নৈতিক শিক্ষা":84}', 482, 4.58, 'A', 1, 'teacher1');

-- Sample Attendance
INSERT INTO attendance (att_date, class_name, roll_no, status, marked_by) VALUES
('2026-12-13', 'নবম', '101', 'Present', 'teacher1'),
('2026-12-13', 'নবম', '102', 'Absent', 'teacher1');

-- Sample Gallery
INSERT INTO gallery (title, image_url, caption) VALUES
('ডিজিটাল কম্পিউটার ল্যাব ক্লাস', 'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=800&q=80', 'আইসিটি ব্যবহারিক ক্লাসে শিক্ষার্থীরা'),
('বার্ষিক ক্রীড়া ও সাংস্কৃতিক অনুষ্ঠান', 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=800&q=80', 'পুরস্কার বিতরণী ও সমাপনী পর্ব');
