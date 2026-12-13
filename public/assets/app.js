let siteData = {};
let currentUser = null;

const PERM_LABELS = {
  all: "সকল পূর্ণ এক্সেস (Super Admin)",
  manage_notices: "নোটিশ প্রকাশ",
  manage_students: "শিক্ষার্থী ব্যবস্থাপনা",
  manage_results: "রেজাল্ট তৈরি",
  manage_attendance: "দৈনিক হাজিরা",
  manage_gallery: "গ্যালারি নিয়ন্ত্রণ"
};

const ROLE_LABELS = {
  admin: "সুপার অ্যাডমিন",
  headteacher: "প্রধান শিক্ষক",
  teacher: "সহকারী শিক্ষক",
  guardian: "অভিভাবক"
};

function showToast(msg, isError = false) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = `fixed bottom-5 right-5 text-white text-sm px-4 py-3 rounded-xl shadow-lg z-50 ${isError ? "bg-rose-700" : "bg-emerald-900"}`;
  el.classList.remove("hidden");
  setTimeout(() => el.classList.add("hidden"), 3500);
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "অনুরোধ ব্যর্থ হয়েছে");
  return data;
}

function showSection(secName) {
  document.querySelectorAll(".page-section").forEach(s => s.classList.add("hidden"));
  const target = document.getElementById(`sec-${secName}`);
  if (target) target.classList.remove("hidden");

  document.querySelectorAll(".nav-btn").forEach(b => {
    b.classList.toggle("active", b.dataset.nav === secName);
  });
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function toggleMobileMenu() {
  document.getElementById("mobile-menu").classList.toggle("hidden");
}

function openLoginModal() {
  document.getElementById("login-modal").classList.remove("hidden");
}

function closeLoginModal() {
  document.getElementById("login-modal").classList.add("hidden");
}

async function initApp() {
  try {
    siteData = await apiFetch("/api/public/init");
    renderPublicSite();
  } catch (e) {
    console.warn("API not connected yet:", e.message);
  }

  try {
    const me = await apiFetch("/api/auth/me");
    if (me.user) {
      currentUser = me.user;
      setupAuthenticatedUI();
    }
  } catch {}
}

function renderPublicSite() {
  const s = siteData.settings || {};
  document.title = `${s.school_name || "আদর্শ মাধ্যমিক বিদ্যালয়"} — ডিজিটাল পোর্টাল`;
  document.getElementById("top-eiin").textContent = s.school_eiin || "";
  document.getElementById("top-phone").textContent = `📞 ${s.school_phone || ""}`;
  document.getElementById("header-school-name").textContent = s.school_name || "";
  document.getElementById("footer-school-name").textContent = s.school_name || "";
  document.getElementById("header-school-address").textContent = s.school_address || "";
  document.getElementById("site-ticker").textContent = s.ticker_text || "";
  document.getElementById("hero-title").textContent = s.hero_title || "";
  document.getElementById("hero-subtitle").textContent = s.hero_subtitle || "";
  document.getElementById("head-teacher-name").textContent = s.head_teacher_name || "";
  document.getElementById("head-teacher-msg").textContent = s.head_teacher_msg || "";
  document.getElementById("about-text").textContent = s.about_text || "";

  if (siteData.stats) {
    document.getElementById("stat-students").textContent = `${siteData.stats.students}+`;
    document.getElementById("stat-teachers").textContent = `${siteData.stats.teachers}+`;
  }

  // Home Notices
  const homeNotices = document.getElementById("home-notice-list");
  homeNotices.innerHTML = (siteData.notices || []).slice(0, 4).map(n => `
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 hover:border-emerald-400 transition">
      <div class="flex items-center justify-between text-xs text-slate-500 mb-1">
        <span class="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-semibold">${n.category}</span>
        <span>${n.publish_date}</span>
      </div>
      <div class="font-semibold text-sm text-slate-900">${n.title}</div>
    </div>
  `).join("") || `<p class="text-xs text-slate-400">কোনো নোটিশ নেই</p>`;

  // Full Notices
  const fullNotices = document.getElementById("full-notice-list");
  fullNotices.innerHTML = (siteData.notices || []).map(n => `
    <div class="p-4 rounded-xl border ${n.is_urgent ? "border-rose-300 bg-rose-50/40" : "border-slate-200 bg-slate-50/40"}">
      <div class="flex flex-wrap items-center justify-between gap-2 mb-1">
        <span class="text-xs font-bold px-2.5 py-0.5 rounded bg-emerald-800 text-white">${n.category}</span>
        <span class="text-xs text-slate-500">প্রকাশের তারিখ: ${n.publish_date}</span>
      </div>
      <h3 class="text-base sm:text-lg font-bold text-slate-900">${n.title}</h3>
      <p class="text-sm text-slate-700 mt-1 leading-relaxed">${n.content}</p>
    </div>
  `).join("");

  // Teachers
  const tGrid = document.getElementById("teachers-grid");
  tGrid.innerHTML = (siteData.teachers || []).map(t => `
    <div class="p-5 rounded-2xl border border-slate-200 bg-slate-50/50 flex items-center gap-4">
      <div class="w-14 h-14 rounded-full bg-emerald-800 text-white flex items-center justify-center text-xl font-bold shrink-0">
        ${t.full_name.charAt(0)}
      </div>
      <div>
        <h4 class="font-bold text-slate-900">${t.full_name}</h4>
        <div class="text-xs font-semibold text-emerald-700">${t.designation || ROLE_LABELS[t.role]}</div>
        <div class="text-xs text-slate-500 mt-1">📞 ${t.phone || "সংরক্ষিত"}</div>
      </div>
    </div>
  `).join("");

  // Gallery
  const gGrid = document.getElementById("gallery-grid");
  gGrid.innerHTML = (siteData.gallery || []).map(g => `
    <div class="rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm">
      <img src="${g.image_url}" alt="${g.title}" class="w-full h-48 object-cover" />
      <div class="p-4">
        <h4 class="font-bold text-slate-900 text-sm">${g.title}</h4>
        <p class="text-xs text-slate-500 mt-1">${g.caption || ""}</p>
      </div>
    </div>
  `).join("");
}

async function searchPublicResult(e) {
  e.preventDefault();
  const cls = document.getElementById("res-class").value;
  const exam = document.getElementById("res-exam").value;
  const year = document.getElementById("res-year").value;
  const roll = document.getElementById("res-roll").value.trim();

  try {
    const data = await apiFetch(`/api/public/result?class_name=${encodeURIComponent(cls)}&exam_name=${encodeURIComponent(exam)}&session_year=${encodeURIComponent(year)}&roll_no=${encodeURIComponent(roll)}`);
    const s = siteData.settings || {};
    document.getElementById("ms-school-name").textContent = s.school_name || "আদর্শ মাধ্যমিক বিদ্যালয়";
    document.getElementById("ms-school-addr").textContent = s.school_address || "";
    document.getElementById("ms-name").textContent = data.student.name;
    document.getElementById("ms-roll").textContent = data.student.roll_no;
    document.getElementById("ms-father").textContent = data.student.father_name || "-";
    document.getElementById("ms-class").textContent = `${data.student.class_name} (${data.student.section || "ক"})`;
    document.getElementById("ms-exam").textContent = data.result.exam_name;
    document.getElementById("ms-year").textContent = data.result.session_year;

    const tbody = document.getElementById("ms-subjects-body");
    tbody.innerHTML = Object.entries(data.result.marks).map(([sub, mark]) => {
      const m = Number(mark);
      const lg = m >= 80 ? "A+" : m >= 70 ? "A" : m >= 60 ? "A-" : m >= 50 ? "B" : m >= 40 ? "C" : m >= 33 ? "D" : "F";
      return `<tr>
        <td class="border border-slate-400 px-3 py-1.5">${sub}</td>
        <td class="border border-slate-400 px-3 py-1.5 text-center font-semibold">${m}</td>
        <td class="border border-slate-400 px-3 py-1.5 text-center font-bold">${lg}</td>
      </tr>`;
    }).join("");

    document.getElementById("ms-total").textContent = data.result.total_marks;
    document.getElementById("ms-gpa").textContent = `GPA: ${data.result.gpa} (${data.result.grade})`;
    document.getElementById("marksheet-container").classList.remove("hidden");
  } catch (err) {
    showToast(err.message, true);
    document.getElementById("marksheet-container").classList.add("hidden");
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById("login-username").value;
  const password = document.getElementById("login-password").value;
  try {
    const res = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password })
    });
    currentUser = res.user;
    closeLoginModal();
    setupAuthenticatedUI();
    showSection("dashboard");
    showToast(`স্বাগতম, ${currentUser.full_name}`);
  } catch (err) {
    showToast(err.message, true);
  }
}

async function logoutUser() {
  await apiFetch("/api/auth/logout", { method: "POST" });
  currentUser = null;
  document.getElementById("btn-open-login").classList.remove("hidden");
  document.getElementById("btn-open-dashboard").classList.add("hidden");
  document.getElementById("btn-logout").classList.add("hidden");
  document.getElementById("auth-status-badge").classList.add("hidden");
  showSection("home");
  showToast("সফলভাবে লগআউট হয়েছে");
}

function userCan(perm) {
  if (!currentUser) return false;
  if (currentUser.role === "admin" || currentUser.permissions.includes("all")) return true;
  return currentUser.permissions.includes(perm);
}

function setupAuthenticatedUI() {
  document.getElementById("btn-open-login").classList.add("hidden");
  document.getElementById("btn-open-dashboard").classList.remove("hidden");
  document.getElementById("btn-logout").classList.remove("hidden");

  const badge = document.getElementById("auth-status-badge");
  badge.textContent = `${currentUser.full_name} (${ROLE_LABELS[currentUser.role]})`;
  badge.classList.remove("hidden");

  document.getElementById("dash-welcome").textContent = `স্বাগতম, ${currentUser.full_name}`;
  document.getElementById("dash-role-desc").textContent = `পদবি: ${ROLE_LABELS[currentUser.role]} | অনুমোদিত এক্সেস অনুযায়ী প্যানেল সক্রিয়`;

  const tabsContainer = document.getElementById("dash-tabs");
  const tabs = [];

  if (currentUser.role === "guardian") {
    tabs.push({ id: "guardian", label: "👨‍👩‍👦 সন্তানের ফলাফল ও হাজিরা" });
  }
  if (userCan("manage_notices")) tabs.push({ id: "notices", label: "📢 নোটিশ নিয়ন্ত্রণ" });
  if (userCan("manage_students")) tabs.push({ id: "students", label: "🎓 শিক্ষার্থী তালিকা" });
  if (userCan("manage_results")) tabs.push({ id: "results", label: "📊 রেজাল্ট তৈরি" });
  if (userCan("manage_attendance")) tabs.push({ id: "attendance", label: "✅ দৈনিক হাজিরা" });
  if (userCan("manage_gallery")) tabs.push({ id: "gallery-manage", label: "🖼️ গ্যালারি" });
  if (currentUser.role === "admin") {
    tabs.push({ id: "users", label: "🔐 ইউজার ও এক্সেস কন্ট্রোল" });
    tabs.push({ id: "settings", label: "⚙️ ওয়েবসাইট কাস্টমাইজ" });
  }
  tabs.push({ id: "password", label: "🔑 পাসওয়ার্ড পরিবর্তন" });

  tabsContainer.innerHTML = tabs.map((t, idx) => `
    <button onclick="openDashTab('${t.id}')" data-dtab="${t.id}" class="dtab-btn px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition ${idx === 0 ? "bg-emerald-800 text-white border-emerald-800" : "bg-slate-50 text-slate-700 hover:bg-slate-100"}">
      ${t.label}
    </button>
  `).join("");

  if (tabs.length > 0) openDashTab(tabs[0].id);
}

function openDashTab(tabId) {
  document.querySelectorAll(".dash-tab").forEach(el => el.classList.add("hidden"));
  const active = document.getElementById(`tab-${tabId}`);
  if (active) active.classList.remove("hidden");

  document.querySelectorAll(".dtab-btn").forEach(btn => {
    const isMatch = btn.dataset.dtab === tabId;
    btn.className = `dtab-btn px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition ${isMatch ? "bg-emerald-800 text-white border-emerald-800" : "bg-slate-50 text-slate-700 hover:bg-slate-100"}`;
  });

  if (tabId === "guardian") loadGuardianData();
  if (tabId === "notices") loadDashNotices();
  if (tabId === "students") loadDashStudents();
  if (tabId === "results") loadDashResults();
  if (tabId === "attendance") {
    document.getElementById("att-date").value = new Date().toISOString().slice(0, 10);
    loadAttendanceSheet();
  }
  if (tabId === "users") loadAdminUsers();
  if (tabId === "settings") fillSettingsForm();
}

// GUARDIAN DATA
async function loadGuardianData() {
  try {
    const data = await apiFetch("/api/guardian/child-data");
    const st = data.student || {};
    document.getElementById("guardian-student-info").innerHTML = `
      <strong>শিক্ষার্থীর নাম:</strong> ${st.name || "তথ্য নেই"} | <strong>শ্রেণি:</strong> ${st.class_name || "-"} | <strong>রোল:</strong> ${st.roll_no || "-"}
    `;
    document.getElementById("guardian-results-list").innerHTML = (data.results || []).map(r => `
      <div class="p-4 border rounded-xl bg-slate-50 flex justify-between items-center">
        <div>
          <div class="font-bold text-slate-900">${r.exam_name} (${r.session_year})</div>
          <div class="text-xs text-slate-600">মোট নম্বর: ${r.total_marks} | GPA: ${r.gpa} (${r.grade})</div>
        </div>
        <button onclick="document.getElementById('res-class').value='${r.class_name}';document.getElementById('res-roll').value='${r.roll_no}';showSection('result');searchPublicResult(new Event('submit'))" class="bg-emerald-800 text-white text-xs px-3 py-1.5 rounded-lg">মার্কশিট দেখুন</button>
      </div>
    `).join("") || `<p class="text-xs text-slate-500">কোনো ফলাফল পাওয়া যায়নি।</p>`;

    document.getElementById("guardian-attendance-list").innerHTML = (data.attendance || []).map(a => `
      <div class="p-2.5 border rounded-lg text-xs text-center ${a.status === "Present" ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-rose-50 border-rose-200 text-rose-800"}">
        <div class="font-bold">${a.att_date}</div>
        <div>${a.status === "Present" ? "উপস্থিত" : "অনুপস্থিত"}</div>
      </div>
    `).join("") || `<p class="text-xs text-slate-500">হাজিরার রেকর্ড নেই।</p>`;
  } catch (err) {
    showToast(err.message, true);
  }
}

// NOTICES CRUD
function loadDashNotices() {
  document.getElementById("dash-notice-list").innerHTML = (siteData.notices || []).map(n => `
    <div class="p-3 border rounded-xl flex justify-between items-start gap-3">
      <div>
        <div class="font-bold text-sm">${n.title}</div>
        <div class="text-xs text-slate-500">${n.category} • ${n.publish_date}</div>
      </div>
      <button onclick="deleteNotice(${n.id})" class="text-xs bg-rose-100 text-rose-700 px-2.5 py-1 rounded-lg font-semibold">মুছুন</button>
    </div>
  `).join("");
}

async function createNotice(e) {
  e.preventDefault();
  try {
    const res = await apiFetch("/api/manage/notices", {
      method: "POST",
      body: JSON.stringify({
        title: document.getElementById("n-title").value,
        category: document.getElementById("n-cat").value,
        content: document.getElementById("n-content").value,
        is_urgent: document.getElementById("n-urgent").checked
      })
    });
    showToast(res.message);
    e.target.reset();
    siteData = await apiFetch("/api/public/init");
    renderPublicSite();
    loadDashNotices();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function deleteNotice(id) {
  try {
    const res = await apiFetch(`/api/manage/notices?id=${id}`, { method: "DELETE" });
    showToast(res.message);
    siteData = await apiFetch("/api/public/init");
    renderPublicSite();
    loadDashNotices();
  } catch (err) {
    showToast(err.message, true);
  }
}

// STUDENTS CRUD
async function loadDashStudents() {
  const data = await apiFetch("/api/manage/students");
  document.getElementById("dash-student-table").innerHTML = (data.students || []).map(st => `
    <tr class="border-b">
      <td class="p-2.5">${st.class_name}</td>
      <td class="p-2.5 font-bold">${st.roll_no}</td>
      <td class="p-2.5">${st.name}</td>
      <td class="p-2.5">${st.father_name || "-"}</td>
      <td class="p-2.5">${st.guardian_phone || "-"}</td>
      <td class="p-2.5"><button onclick="deleteStudent(${st.id})" class="text-xs text-rose-600 font-semibold">মুছুন</button></td>
    </tr>
  `).join("");
}

async function saveStudent(e) {
  e.preventDefault();
  try {
    const res = await apiFetch("/api/manage/students", {
      method: "POST",
      body: JSON.stringify({
        name: document.getElementById("st-name").value,
        class_name: document.getElementById("st-class").value,
        roll_no: document.getElementById("st-roll").value.trim(),
        father_name: document.getElementById("st-father").value,
        mother_name: document.getElementById("st-mother").value,
        guardian_phone: document.getElementById("st-phone").value
      })
    });
    showToast(res.message);
    e.target.reset();
    loadDashStudents();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function deleteStudent(id) {
  try {
    const res = await apiFetch(`/api/manage/students?id=${id}`, { method: "DELETE" });
    showToast(res.message);
    loadDashStudents();
  } catch (err) {
    showToast(err.message, true);
  }
}

// RESULTS CRUD
async function loadDashResults() {
  const data = await apiFetch("/api/manage/results");
  document.getElementById("dash-result-table").innerHTML = (data.results || []).map(r => `
    <tr class="border-b">
      <td class="p-2.5">${r.class_name}</td>
      <td class="p-2.5 font-bold">${r.roll_no}</td>
      <td class="p-2.5">${r.exam_name}</td>
      <td class="p-2.5">${r.total_marks}</td>
      <td class="p-2.5 font-bold text-emerald-700">${r.gpa} (${r.grade})</td>
      <td class="p-2.5"><button onclick="deleteResult(${r.id})" class="text-xs text-rose-600 font-semibold">মুছুন</button></td>
    </tr>
  `).join("");
}

async function saveResult(e) {
  e.preventDefault();
  const marks = {
    "বাংলা": Number(document.getElementById("sub-bangla").value),
    "ইংরেজি": Number(document.getElementById("sub-english").value),
    "গণিত": Number(document.getElementById("sub-math").value),
    "বিজ্ঞান": Number(document.getElementById("sub-science").value),
    "তথ্য ও যোগাযোগ প্রযুক্তি": Number(document.getElementById("sub-ict").value),
    "ধর্ম ও নৈতিক শিক্ষা": Number(document.getElementById("sub-religion").value)
  };
  try {
    const res = await apiFetch("/api/manage/results", {
      method: "POST",
      body: JSON.stringify({
        class_name: document.getElementById("mr-class").value,
        roll_no: document.getElementById("mr-roll").value.trim(),
        exam_name: document.getElementById("mr-exam").value,
        marks
      })
    });
    showToast(res.message);
    loadDashResults();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function deleteResult(id) {
  try {
    const res = await apiFetch(`/api/manage/results?id=${id}`, { method: "DELETE" });
    showToast(res.message);
    loadDashResults();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ATTENDANCE
async function loadAttendanceSheet() {
  const cls = document.getElementById("att-class").value;
  const date = document.getElementById("att-date").value;
  const stData = await apiFetch(`/api/manage/students?class_name=${encodeURIComponent(cls)}`);
  const attData = await apiFetch(`/api/manage/attendance?class_name=${encodeURIComponent(cls)}&att_date=${encodeURIComponent(date)}`);
  const statusMap = {};
  (attData.attendance || []).forEach(a => statusMap[a.roll_no] = a.status);

  document.getElementById("attendance-sheet-list").innerHTML = (stData.students || []).map(st => {
    const cur = statusMap[st.roll_no] || "Present";
    return `
      <div class="flex items-center justify-between p-3 border rounded-xl bg-slate-50 att-row" data-roll="${st.roll_no}">
        <div><strong class="text-emerald-800">রোল ${st.roll_no}:</strong> ${st.name}</div>
        <select class="att-status border rounded-lg px-3 py-1.5 text-sm bg-white">
          <option value="Present" ${cur === "Present" ? "selected" : ""}>উপস্থিত (Present)</option>
          <option value="Absent" ${cur === "Absent" ? "selected" : ""}>অনুপস্থিত (Absent)</option>
          <option value="Late" ${cur === "Late" ? "selected" : ""}>বিলম্বে উপস্থিত (Late)</option>
        </select>
      </div>
    `;
  }).join("") || `<p class="text-xs text-slate-500">এই শ্রেণিতে কোনো নিবন্ধিত শিক্ষার্থী নেই।</p>`;
}

async function submitAttendance() {
  const records = Array.from(document.querySelectorAll(".att-row")).map(row => ({
    roll_no: row.dataset.roll,
    status: row.querySelector(".att-status").value
  }));
  try {
    const res = await apiFetch("/api/manage/attendance", {
      method: "POST",
      body: JSON.stringify({
        class_name: document.getElementById("att-class").value,
        att_date: document.getElementById("att-date").value,
        records
      })
    });
    showToast(res.message);
  } catch (err) {
    showToast(err.message, true);
  }
}

// ADMIN RBAC USERS
function toggleGuardianFields() {
  const role = document.getElementById("u-role").value;
  document.getElementById("guardian-link-fields").classList.toggle("hidden", role !== "guardian");
}

async function loadAdminUsers() {
  const data = await apiFetch("/api/admin/users");
  window._allUsers = data.users || [];
  document.getElementById("admin-users-table").innerHTML = window._allUsers.map(u => {
    const permsText = u.permissions.map(p => PERM_LABELS[p] || p).join(", ") || "শুধুমাত্র নিজস্ব প্যানেল";
    return `
      <tr class="border-b">
        <td class="p-2.5">
          <div class="font-bold">${u.full_name}</div>
          <div class="text-xs text-slate-500">@${u.username}</div>
        </td>
        <td class="p-2.5"><span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-bold">${ROLE_LABELS[u.role]}</span></td>
        <td class="p-2.5 text-xs text-slate-700">${permsText}</td>
        <td class="p-2.5 space-x-2">
          <button onclick="editUserAccount(${u.id})" class="text-xs bg-amber-100 text-amber-800 px-2 py-1 rounded font-semibold">এডিট</button>
          <button onclick="deleteUserAccount(${u.id})" class="text-xs text-rose-600 font-semibold">মুছুন</button>
        </td>
      </tr>
    `;
  }).join("");
}

function editUserAccount(id) {
  const u = (window._allUsers || []).find(x => x.id === id);
  if (!u) return;
  document.getElementById("user-form-title").textContent = `এক্সেস সম্পাদনা: ${u.full_name}`;
  document.getElementById("u-id").value = u.id;
  document.getElementById("u-username").value = u.username;
  document.getElementById("u-username").disabled = true;
  document.getElementById("u-fullname").value = u.full_name;
  document.getElementById("u-designation").value = u.designation || "";
  document.getElementById("u-role").value = u.role;
  document.getElementById("u-st-class").value = u.linked_student_class || "";
  document.getElementById("u-st-roll").value = u.linked_student_roll || "";
  toggleGuardianFields();

  document.querySelectorAll(".perm-chk").forEach(chk => {
    chk.checked = u.permissions.includes("all") || u.permissions.includes(chk.value);
  });
}

function resetUserForm() {
  document.getElementById("user-form-title").textContent = "নতুন ইউজার ও এক্সেস পারমিশন";
  document.getElementById("u-id").value = "";
  document.getElementById("u-username").value = "";
  document.getElementById("u-username").disabled = false;
  document.getElementById("u-password").value = "";
  document.getElementById("u-fullname").value = "";
  document.getElementById("u-designation").value = "";
  document.querySelectorAll(".perm-chk").forEach(chk => chk.checked = false);
}

async function saveUserAccount(e) {
  e.preventDefault();
  const id = document.getElementById("u-id").value;
  const permissions = Array.from(document.querySelectorAll(".perm-chk:checked")).map(c => c.value);
  const payload = {
    id: id ? Number(id) : null,
    username: document.getElementById("u-username").value,
    password: document.getElementById("u-password").value,
    new_password: document.getElementById("u-password").value,
    full_name: document.getElementById("u-fullname").value,
    designation: document.getElementById("u-designation").value,
    role: document.getElementById("u-role").value,
    linked_student_class: document.getElementById("u-st-class").value,
    linked_student_roll: document.getElementById("u-st-roll").value,
    permissions,
    active: 1
  };
  try {
    const res = await apiFetch("/api/admin/users", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(payload)
    });
    showToast(res.message);
    resetUserForm();
    loadAdminUsers();
  } catch (err) {
    showToast(err.message, true);
  }
}

async function deleteUserAccount(id) {
  try {
    const res = await apiFetch(`/api/admin/users?id=${id}`, { method: "DELETE" });
    showToast(res.message);
    loadAdminUsers();
  } catch (err) {
    showToast(err.message, true);
  }
}

// ADMIN SITE SETTINGS
function fillSettingsForm() {
  const s = siteData.settings || {};
  ["school_name", "school_eiin", "school_address", "school_phone", "ticker_text", "hero_title", "head_teacher_name", "head_teacher_msg", "about_text"].forEach(k => {
    const el = document.getElementById(`set-${k}`);
    if (el) el.value = s[k] || "";
  });
}

async function saveSiteSettings(e) {
  e.preventDefault();
  const updates = {};
  ["school_name", "school_eiin", "school_address", "school_phone", "ticker_text", "hero_title", "head_teacher_name", "head_teacher_msg", "about_text"].forEach(k => {
    updates[k] = document.getElementById(`set-${k}`).value;
  });
  try {
    const res = await apiFetch("/api/admin/settings", {
      method: "POST",
      body: JSON.stringify(updates)
    });
    showToast(res.message);
    siteData = await apiFetch("/api/public/init");
    renderPublicSite();
  } catch (err) {
    showToast(err.message, true);
  }
}

// GALLERY ADD
async function addGalleryItem(e) {
  e.preventDefault();
  try {
    const res = await apiFetch("/api/manage/gallery", {
      method: "POST",
      body: JSON.stringify({
        title: document.getElementById("gal-title").value,
        image_url: document.getElementById("gal-url").value,
        caption: document.getElementById("gal-caption").value
      })
    });
    showToast(res.message);
    e.target.reset();
    siteData = await apiFetch("/api/public/init");
    renderPublicSite();
  } catch (err) {
    showToast(err.message, true);
  }
}

// CHANGE PASSWORD
async function changeOwnPassword(e) {
  e.preventDefault();
  try {
    const res = await apiFetch("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify({
        old_password: document.getElementById("cp-old").value,
        new_password: document.getElementById("cp-new").value
      })
    });
    showToast(res.message);
    e.target.reset();
  } catch (err) {
    showToast(err.message, true);
  }
}

initApp();
