// Cloudflare Pages Functions Unified Secure API Router
// Handles Public Data, Auth (SHA-256 Cookie Session), RBAC Permissions, and CRUD

const COOKIE_NAME = "school_session";
const SECRET_SALT = "CHANGE_THIS_TO_A_STRONG_RANDOM_SECRET_KEY_2026";

async function sha256Hex(text) {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function safeParsePermissions(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (raw === "all") return ["all"];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
    if (typeof parsed === "string") return [parsed];
    return [];
  } catch {
    return String(raw)
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

async function signSession(payloadObj, secret) {
  const payloadB64 = btoa(unescape(encodeURIComponent(JSON.stringify(payloadObj))));
  const sig = await sha256Hex(payloadB64 + "." + secret);
  return `${payloadB64}.${sig}`;
}

async function verifySession(cookieHeader, secret) {
  if (!cookieHeader) return null;
  const match = cookieHeader.match(new RegExp(`${COOKIE_NAME}=([^;]+)`));
  if (!match) return null;
  const token = match[1];
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = await sha256Hex(payloadB64 + "." + secret);
  if (sig !== expectedSig) return null;
  try {
    const payload = JSON.parse(decodeURIComponent(escape(atob(payloadB64))));
    if (payload.exp && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...extraHeaders,
    },
  });
}

function hasPermission(user, perm) {
  if (!user) return false;
  const perms = safeParsePermissions(user.permissions);
  if (user.role === "admin" || perms.includes("all")) {
    return true;
  }
  return perms.includes(perm);
}

function calculateGPA(marksObj) {
  const entries = Object.values(marksObj || {}).map(Number);
  if (entries.length === 0) return { total: 0, gpa: 0, grade: "F" };
  let total = 0;
  let totalPoints = 0;
  let failed = false;

  for (const m of entries) {
    total += m;
    if (m < 33) {
      failed = true;
    } else if (m >= 80) totalPoints += 5.0;
    else if (m >= 70) totalPoints += 4.0;
    else if (m >= 60) totalPoints += 3.5;
    else if (m >= 50) totalPoints += 3.0;
    else if (m >= 40) totalPoints += 2.0;
    else totalPoints += 1.0;
  }

  if (failed) return { total, gpa: 0.0, grade: "F" };
  const gpa = Number((totalPoints / entries.length).toFixed(2));
  let grade = "D";
  if (gpa === 5.0) grade = "A+";
  else if (gpa >= 4.0) grade = "A";
  else if (gpa >= 3.5) grade = "A-";
  else if (gpa >= 3.0) grade = "B";
  else if (gpa >= 2.0) grade = "C";
  return { total, gpa, grade };
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\//, "");
  const method = request.method.toUpperCase();
  const db = env.DB;
  const secret = env.SESSION_SECRET || SECRET_SALT;

  if (!db) {
    return jsonResponse({ error: "D1 Database binding (DB) not configured in Cloudflare Pages." }, 500);
  }

  const currentUser = await verifySession(request.headers.get("Cookie"), secret);

  try {
    // 1. PUBLIC BOOTSTRAP DATA
    if (path === "public/init" && method === "GET") {
      const settingsRows = await db.prepare("SELECT setting_key, setting_value FROM site_settings").all();
      const settings = {};
      for (const r of settingsRows.results) settings[r.setting_key] = r.setting_value;

      const notices = await db.prepare("SELECT * FROM notices ORDER BY is_urgent DESC, id DESC LIMIT 20").all();
      const teachers = await db
        .prepare("SELECT id, full_name, designation, phone, role FROM users WHERE role IN ('headteacher','teacher') AND active = 1")
        .all();
      const gallery = await db.prepare("SELECT * FROM gallery ORDER BY id DESC LIMIT 12").all();
      const studentCount = await db.prepare("SELECT COUNT(*) as cnt FROM students").first();

      return jsonResponse({
        settings,
        notices: notices.results,
        teachers: teachers.results,
        gallery: gallery.results,
        stats: {
          students: studentCount ? studentCount.cnt : 0,
          teachers: teachers.results.length,
        },
      });
    }

    // 2. PUBLIC RESULT SEARCH
    if (path === "public/result" && method === "GET") {
      const className = url.searchParams.get("class_name");
      const rollNo = url.searchParams.get("roll_no");
      const examName = url.searchParams.get("exam_name") || "বার্ষিক পরীক্ষা";
      const sessionYear = url.searchParams.get("session_year") || "2026";

      if (!className || !rollNo) {
        return jsonResponse({ error: "শ্রেণি ও রোল নম্বর প্রদান করুন।" }, 400);
      }

      const student = await db
        .prepare("SELECT * FROM students WHERE class_name = ? AND roll_no = ? AND session_year = ?")
        .bind(className, rollNo, sessionYear)
        .first();

      const result = await db
        .prepare(
          "SELECT * FROM results WHERE class_name = ? AND roll_no = ? AND exam_name = ? AND session_year = ? AND published = 1"
        )
        .bind(className, rollNo, examName, sessionYear)
        .first();

      if (!result) {
        return jsonResponse({ error: "এই রোল বা শ্রেণির প্রকাশিত ফলাফল পাওয়া যায়নি।" }, 404);
      }

      return jsonResponse({
        student: student || { name: "শিক্ষার্থী", roll_no: rollNo, class_name: className, session_year: sessionYear },
        result: {
          ...result,
          marks: JSON.parse(result.marks_json || "{}"),
        },
      });
    }

    // 3. AUTH: LOGIN
    if (path === "auth/login" && method === "POST") {
      const body = await request.json();
      const { username, password } = body || {};
      if (!username || !password) {
        return jsonResponse({ error: "ইউজারনেম এবং পাসওয়ার্ড দিন।" }, 400);
      }

      const cleanUser = String(username).trim();
      const cleanPass = String(password);
      const passHash = await sha256Hex(cleanPass);

      const user = await db
        .prepare(
          "SELECT id, username, password_hash, full_name, designation, role, permissions, linked_student_roll, linked_student_class, active FROM users WHERE username = ?"
        )
        .bind(cleanUser)
        .first();

      const isValidHash = user && user.password_hash === passHash;
      const isValidPlain = user && user.password_hash === cleanPass;

      if (!user || (!isValidHash && !isValidPlain)) {
        return jsonResponse({ error: "ভুল ইউজারনেম অথবা পাসওয়ার্ড!" }, 401);
      }

      if (user.active !== 1) {
        return jsonResponse({ error: "আপনার অ্যাকাউন্টটি নিষ্ক্রিয় করা হয়েছে।" }, 403);
      }

      // If plain text matched once, automatically upgrade stored hash to SHA-256
      if (!isValidHash && isValidPlain) {
        await db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(passHash, user.id).run();
      }

      const sessionData = {
        id: user.id,
        username: user.username,
        full_name: user.full_name,
        designation: user.designation,
        role: user.role,
        permissions: safeParsePermissions(user.permissions),
        linked_student_roll: user.linked_student_roll,
        linked_student_class: user.linked_student_class,
        exp: Date.now() + 1000 * 60 * 60 * 12, // 12 hours
      };

      const token = await signSession(sessionData, secret);
      return jsonResponse(
        { user: sessionData },
        200,
        {
          "Set-Cookie": `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200`,
        }
      );
    }

    // 4. AUTH: CURRENT SESSION & LOGOUT
    if (path === "auth/me" && method === "GET") {
      if (!currentUser) return jsonResponse({ user: null }, 200);
      const fresh = await db
        .prepare(
          "SELECT id, username, full_name, designation, role, permissions, linked_student_roll, linked_student_class, active FROM users WHERE id = ?"
        )
        .bind(currentUser.id)
        .first();
      if (!fresh || fresh.active !== 1) return jsonResponse({ user: null }, 200);
      return jsonResponse({
        user: {
          ...fresh,
          permissions: safeParsePermissions(fresh.permissions),
        },
      });
    }

    if (path === "auth/logout" && method === "POST") {
      return jsonResponse({ ok: true }, 200, {
        "Set-Cookie": `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
      });
    }

    // PROTECTED ROUTES BELOW REQUIRE LOGIN
    if (!currentUser) {
      return jsonResponse({ error: "অননুমোদিত প্রবেশ। অনুগ্রহ করে লগইন করুন।" }, 401);
    }

    const dbUser = await db.prepare("SELECT * FROM users WHERE id = ? AND active = 1").bind(currentUser.id).first();
    if (!dbUser) return jsonResponse({ error: "অ্যাকাউন্ট নিষ্ক্রিয়।" }, 403);
    dbUser.permissions = safeParsePermissions(dbUser.permissions);

    // 5. CHANGE OWN PASSWORD
    if (path === "auth/change-password" && method === "POST") {
      const { old_password, new_password } = await request.json();
      if (!new_password || String(new_password).length < 4) {
        return jsonResponse({ error: "নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।" }, 400);
      }
      const oldHash = await sha256Hex(old_password || "");
      const oldMatches = oldHash === dbUser.password_hash || (old_password || "") === dbUser.password_hash;
      if (!oldMatches) {
        return jsonResponse({ error: "বর্তমান পাসওয়ার্ড সঠিক নয়।" }, 400);
      }
      const newHash = await sha256Hex(String(new_password));
      await db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(newHash, dbUser.id).run();
      return jsonResponse({ ok: true, message: "পাসওয়ার্ড সফলভাবে পরিবর্তিত হয়েছে।" });
    }

    // 6. GUARDIAN PORTAL DATA
    if (path === "guardian/child-data" && method === "GET") {
      const roll = dbUser.linked_student_roll;
      const cls = dbUser.linked_student_class;
      if (!roll || !cls) {
        return jsonResponse({ error: "আপনার অ্যাকাউন্টের সাথে কোনো শিক্ষার্থী সংযুক্ত নেই।" }, 400);
      }
      const student = await db
        .prepare("SELECT * FROM students WHERE roll_no = ? AND class_name = ?")
        .bind(roll, cls)
        .first();
      const results = await db
        .prepare("SELECT * FROM results WHERE roll_no = ? AND class_name = ? ORDER BY id DESC")
        .bind(roll, cls)
        .all();
      const attendance = await db
        .prepare("SELECT * FROM attendance WHERE roll_no = ? AND class_name = ? ORDER BY att_date DESC LIMIT 30")
        .bind(roll, cls)
        .all();

      return jsonResponse({
        student,
        results: results.results.map((r) => ({ ...r, marks: JSON.parse(r.marks_json || "{}") })),
        attendance: attendance.results,
      });
    }

    // 7. ADMIN ONLY: SITE SETTINGS
    if (path === "admin/settings" && method === "POST") {
      if (dbUser.role !== "admin") {
        return jsonResponse({ error: "শুধুমাত্র অ্যাডমিন সাইট সেটিংস পরিবর্তন করতে পারবেন।" }, 403);
      }
      const updates = await request.json();
      for (const [k, v] of Object.entries(updates || {})) {
        await db
          .prepare("INSERT OR REPLACE INTO site_settings (setting_key, setting_value) VALUES (?, ?)")
          .bind(k, String(v))
          .run();
      }
      return jsonResponse({ ok: true, message: "ওয়েবসাইটের তথ্য সফলভাবে আপডেট হয়েছে।" });
    }

    // 8. ADMIN ONLY: USER & PERMISSION MANAGEMENT (RBAC)
    if (path === "admin/users") {
      if (dbUser.role !== "admin") {
        return jsonResponse({ error: "শুধুমাত্র অ্যাডমিন ইউজার ও এক্সেস নিয়ন্ত্রণ করতে পারবেন।" }, 403);
      }

      if (method === "GET") {
        const users = await db
          .prepare(
            "SELECT id, username, full_name, designation, phone, role, permissions, linked_student_roll, linked_student_class, active FROM users ORDER BY id ASC"
          )
          .all();
        return jsonResponse({
          users: users.results.map((u) => ({ ...u, permissions: safeParsePermissions(u.permissions) })),
        });
      }

      if (method === "POST") {
        const b = await request.json();
        if (!b.username || !b.full_name || !b.role) {
          return jsonResponse({ error: "ইউজারনেম, নাম ও পদবি/রোল আবশ্যক।" }, 400);
        }
        const cleanUsername = String(b.username).trim();
        const existing = await db.prepare("SELECT id FROM users WHERE username = ?").bind(cleanUsername).first();
        if (existing) {
          return jsonResponse({ error: "এই ইউজারনেমটি ইতিমধ্যে ব্যবহৃত হয়েছে।" }, 409);
        }

        const passHash = await sha256Hex(String(b.password || "123456"));
        const permsJson = JSON.stringify(safeParsePermissions(b.permissions));
        await db
          .prepare(
            "INSERT INTO users (username, password_hash, full_name, designation, phone, role, permissions, linked_student_roll, linked_student_class, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)"
          )
          .bind(
            cleanUsername,
            passHash,
            String(b.full_name).trim(),
            b.designation || "",
            b.phone || "",
            b.role,
            permsJson,
            b.linked_student_roll || null,
            b.linked_student_class || null
          )
          .run();
        return jsonResponse({ ok: true, message: "নতুন ব্যবহারকারী তৈরি হয়েছে।" });
      }

      if (method === "PUT") {
        const b = await request.json();
        if (!b.id) return jsonResponse({ error: "ইউজার আইডি প্রয়োজন।" }, 400);
        const permsJson = JSON.stringify(safeParsePermissions(b.permissions));
        await db
          .prepare(
            "UPDATE users SET full_name = ?, designation = ?, phone = ?, role = ?, permissions = ?, linked_student_roll = ?, linked_student_class = ?, active = ? WHERE id = ?"
          )
          .bind(
            b.full_name,
            b.designation || "",
            b.phone || "",
            b.role,
            permsJson,
            b.linked_student_roll || null,
            b.linked_student_class || null,
            b.active ? 1 : 0,
            b.id
          )
          .run();

        if (b.new_password && String(b.new_password).trim().length >= 4) {
          const newHash = await sha256Hex(String(b.new_password).trim());
          await db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").bind(newHash, b.id).run();
        }
        return jsonResponse({ ok: true, message: "ইউজার এক্সেস ও তথ্য আপডেট হয়েছে।" });
      }

      if (method === "DELETE") {
        const id = url.searchParams.get("id");
        if (Number(id) === dbUser.id) {
          return jsonResponse({ error: "নিজের অ্যাডমিন অ্যাকাউন্ট ডিলিট করা যাবে না।" }, 400);
        }
        await db.prepare("DELETE FROM users WHERE id = ?").bind(id).run();
        return jsonResponse({ ok: true, message: "ইউজার ডিলিট করা হয়েছে।" });
      }
    }

    // 9. NOTICES MANAGEMENT (Permission: manage_notices)
    if (path === "manage/notices") {
      if (!hasPermission(dbUser, "manage_notices")) {
        return jsonResponse({ error: "আপনার নোটিশ প্রকাশের অনুমতি (Access) নেই।" }, 403);
      }
      if (method === "POST") {
        const b = await request.json();
        await db
          .prepare(
            "INSERT INTO notices (title, category, content, publish_date, is_urgent, created_by) VALUES (?, ?, ?, ?, ?, ?)"
          )
          .bind(
            b.title,
            b.category || "সাধারণ নোটিশ",
            b.content,
            b.publish_date || new Date().toISOString().slice(0, 10),
            b.is_urgent ? 1 : 0,
            dbUser.username
          )
          .run();
        return jsonResponse({ ok: true, message: "নতুন নোটিশ প্রকাশিত হয়েছে।" });
      }
      if (method === "DELETE") {
        const id = url.searchParams.get("id");
        await db.prepare("DELETE FROM notices WHERE id = ?").bind(id).run();
        return jsonResponse({ ok: true, message: "নোটিশ মুছে ফেলা হয়েছে।" });
      }
    }

    // 10. STUDENTS MANAGEMENT (Permission: manage_students)
    if (path === "manage/students") {
      if (method === "GET") {
        const cls = url.searchParams.get("class_name");
        const query = cls
          ? db.prepare("SELECT * FROM students WHERE class_name = ? ORDER BY CAST(roll_no AS INTEGER) ASC").bind(cls)
          : db.prepare("SELECT * FROM students ORDER BY class_name, CAST(roll_no AS INTEGER) ASC");
        const rows = await query.all();
        return jsonResponse({ students: rows.results });
      }
      if (!hasPermission(dbUser, "manage_students")) {
        return jsonResponse({ error: "আপনার শিক্ষার্থী তথ্য সম্পাদনার অনুমতি (Access) নেই।" }, 403);
      }
      if (method === "POST") {
        const b = await request.json();
        const uid = `STU-${b.session_year || "2026"}-${b.roll_no}-${Math.floor(100 + Math.random() * 900)}`;
        await db
          .prepare(
            "INSERT OR REPLACE INTO students (student_uid, roll_no, class_name, section, name, father_name, mother_name, guardian_phone, session_year) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
          )
          .bind(
            uid,
            b.roll_no,
            b.class_name,
            b.section || "ক",
            b.name,
            b.father_name || "",
            b.mother_name || "",
            b.guardian_phone || "",
            b.session_year || "2026"
          )
          .run();
        return jsonResponse({ ok: true, message: "শিক্ষার্থীর তথ্য সংরক্ষিত হয়েছে।" });
      }
      if (method === "DELETE") {
        const id = url.searchParams.get("id");
        await db.prepare("DELETE FROM students WHERE id = ?").bind(id).run();
        return jsonResponse({ ok: true, message: "শিক্ষার্থী তালিকা থেকে মুছে ফেলা হয়েছে।" });
      }
    }

    // 11. RESULTS MANAGEMENT (Permission: manage_results)
    if (path === "manage/results") {
      if (method === "GET") {
        const rows = await db.prepare("SELECT * FROM results ORDER BY id DESC LIMIT 100").all();
        return jsonResponse({
          results: rows.results.map((r) => ({ ...r, marks: JSON.parse(r.marks_json || "{}") })),
        });
      }
      if (!hasPermission(dbUser, "manage_results")) {
        return jsonResponse({ error: "আপনার রেজাল্ট তৈরি বা নম্বর ইনপুটের অনুমতি (Access) নেই।" }, 403);
      }
      if (method === "POST") {
        const b = await request.json();
        const calc = calculateGPA(b.marks);
        await db
          .prepare(
            `INSERT INTO results (roll_no, class_name, exam_name, session_year, marks_json, total_marks, gpa, grade, published, updated_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
             ON CONFLICT(roll_no, class_name, exam_name, session_year)
             DO UPDATE SET marks_json=excluded.marks_json, total_marks=excluded.total_marks, gpa=excluded.gpa, grade=excluded.grade, updated_by=excluded.updated_by, updated_at=CURRENT_TIMESTAMP`
          )
          .bind(
            b.roll_no,
            b.class_name,
            b.exam_name || "বার্ষিক পরীক্ষা",
            b.session_year || "2026",
            JSON.stringify(b.marks || {}),
            calc.total,
            calc.gpa,
            calc.grade,
            dbUser.username
          )
          .run();
        return jsonResponse({
          ok: true,
          message: `ফলাফল সংরক্ষিত হয়েছে (মোট: ${calc.total}, GPA: ${calc.gpa}, গ্রেড: ${calc.grade})।`,
        });
      }
      if (method === "DELETE") {
        const id = url.searchParams.get("id");
        await db.prepare("DELETE FROM results WHERE id = ?").bind(id).run();
        return jsonResponse({ ok: true, message: "ফলাফল মুছে ফেলা হয়েছে।" });
      }
    }

    // 12. ATTENDANCE MANAGEMENT (Permission: manage_attendance)
    if (path === "manage/attendance") {
      if (method === "GET") {
        const date = url.searchParams.get("att_date") || new Date().toISOString().slice(0, 10);
        const cls = url.searchParams.get("class_name") || "নবম";
        const rows = await db
          .prepare("SELECT * FROM attendance WHERE att_date = ? AND class_name = ?")
          .bind(date, cls)
          .all();
        return jsonResponse({ attendance: rows.results });
      }
      if (!hasPermission(dbUser, "manage_attendance")) {
        return jsonResponse({ error: "আপনার হাজিরা নেওয়ার অনুমতি (Access) নেই।" }, 403);
      }
      if (method === "POST") {
        const b = await request.json();
        for (const rec of b.records || []) {
          await db
            .prepare(
              `INSERT INTO attendance (att_date, class_name, roll_no, status, marked_by)
               VALUES (?, ?, ?, ?, ?)
               ON CONFLICT(att_date, class_name, roll_no)
               DO UPDATE SET status=excluded.status, marked_by=excluded.marked_by`
            )
            .bind(b.att_date, b.class_name, rec.roll_no, rec.status, dbUser.username)
            .run();
        }
        return jsonResponse({ ok: true, message: "দৈনিক উপস্থিতি সংরক্ষিত হয়েছে।" });
      }
    }

    // 13. GALLERY MANAGEMENT (Permission: manage_gallery)
    if (path === "manage/gallery") {
      if (!hasPermission(dbUser, "manage_gallery")) {
        return jsonResponse({ error: "আপনার গ্যালারি পরিবর্তনের অনুমতি (Access) নেই।" }, 403);
      }
      if (method === "POST") {
        const b = await request.json();
        await db
          .prepare("INSERT INTO gallery (title, image_url, caption) VALUES (?, ?, ?)")
          .bind(b.title, b.image_url, b.caption || "")
          .run();
        return jsonResponse({ ok: true, message: "গ্যালারিতে ছবি যুক্ত হয়েছে।" });
      }
      if (method === "DELETE") {
        const id = url.searchParams.get("id");
        await db.prepare("DELETE FROM gallery WHERE id = ?").bind(id).run();
        return jsonResponse({ ok: true, message: "ছবি মুছে ফেলা হয়েছে।" });
      }
    }

    return jsonResponse({ error: "API রুট খুঁজে পাওয়া যায়নি।" }, 404);
  } catch (err) {
    return jsonResponse({ error: "সার্ভার ত্রুটি: " + err.message }, 500);
  }
}
