"use strict";
/* HanyuQuest — inti aplikasi: simulasi database (localStorage), autentikasi,
   logika gamifikasi (poin, level, kuis, leaderboard), layout, dan helper bersama. */
const HQ = (() => {
  const KEY = "hq_db_v1", SESSION = "hq_session";
  const PASS_RATE = 0.6, MATERIAL_POINTS = 20, DAY = 864e5;

  /* ---------- storage (fallback ke memori bila localStorage diblokir) ---------- */
  const mem = {};
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return mem[k] ?? null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } },
    del: k => { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } }
  };
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const weekStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); };
  const fmtDate = ts => new Date(ts).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

  /* Format teks materi: "hanzi|pinyin|arti" per baris.
     Contoh: blok dipisah baris kosong, baris pertama = judul, sisanya "Pembicara|Hanzi|Pinyin — Arti". */
  const parseMaterial = t => String(t || "").split("\n").map(l => l.split("|").map(s => s.trim())).filter(p => p[0])
    .map(p => ({ hanzi: p[0], pinyin: p[1] || "", arti: p[2] || "" }));
  const parseExamples = t => String(t || "").replace(/\r/g, "").split(/\n\s*\n/).map(b => b.trim().split("\n")).filter(l => l[0] && l[0].trim())
    .map(l => ({ title: l[0].trim(), lines: l.slice(1).map(x => x.split("|").map(s => s.trim())).filter(p => p.length >= 2).map(p => ({ who: p[0], hanzi: p[1], note: p[2] || "" })) }));

  /* ---------- data awal (seed) ---------- */
  function seed() {
    const ws = weekStart(), old = ws - 2 * DAY;
    const users = [{ id: "u0", username: "admin", password: "admin123", name: "Administrator", role: "admin", active: true, createdAt: old }]
      .concat(["Andi", "Siti", "Syahrul", "Budi", "Rina"].map((n, i) => ({ id: "u" + (i + 1), username: n.toLowerCase(), password: "user123", name: n, role: "user", active: true, createdAt: old })));
    const levels = [
      { id: "lv1", name: "HSK 1", desc: "Kosakata dan ungkapan dasar bahasa Mandarin.", order: 1 },
      { id: "lv2", name: "HSK 2", desc: "Ungkapan sehari-hari: berterima kasih, berkenalan, dan berpamitan.", order: 2 }
    ];
    const lessons = [
      { id: "l1", levelId: "lv1", title: "你好 — Hello", topic: "Sapaan dasar dalam bahasa Mandarin", status: "published",
        material: "你|nǐ|Kamu\n好|hǎo|Baik\n你好|nǐ hǎo|Halo\n您|nín|Anda (sopan)\n您好|nín hǎo|Halo (sopan)\n对不起|duìbuqǐ|Maaf\n没关系|méi guānxi|Tidak apa-apa",
        examples: "Situasi 1 — Bertemu Teman\nA|你好！|Nǐ hǎo! — Halo!\nB|你好！|Nǐ hǎo! — Halo!\n\nSituasi 2 — Menyapa Guru\nSiswa|老师，您好！|Lǎoshī, nín hǎo! — Guru, halo!\nGuru|你好！|Nǐ hǎo! — Halo!\n\nSituasi 3 — Meminta Maaf\nA|对不起！|Duìbuqǐ! — Maaf!\nB|没关系！|Méi guānxi! — Tidak apa-apa!" },
      { id: "l2", levelId: "lv2", title: "谢谢 — Terima Kasih", topic: "Berterima kasih, berkenalan, dan berpamitan", status: "published",
        material: "谢谢|xièxie|Terima kasih\n不客气|bú kèqi|Sama-sama\n认识|rènshi|Mengenal / berkenalan\n高兴|gāoxìng|Senang\n非常|fēicháng|Sangat\n再见|zàijiàn|Sampai jumpa",
        examples: "Situasi 1 — Berterima Kasih\nA|谢谢！|Xièxie! — Terima kasih!\nB|不客气！|Bú kèqi! — Sama-sama!\n\nSituasi 2 — Berkenalan\nA|认识你很高兴！|Rènshi nǐ hěn gāoxìng! — Senang berkenalan denganmu!\nB|我也很高兴！|Wǒ yě hěn gāoxìng! — Saya juga senang!\n\nSituasi 3 — Berpamitan\nA|再见！|Zàijiàn! — Sampai jumpa!\nB|再见！|Zàijiàn! — Sampai jumpa!" }
    ];
    const Q = (id, lessonId, text, options, correct) => ({ id, lessonId, text, options, correct, points: 10 });
    const questions = [
      Q("q1", "l1", "Apa arti dari 你好 (nǐ hǎo)?", ["Selamat tinggal", "Halo", "Terima kasih", "Maaf"], 1),
      Q("q2", "l1", "Ungkapan mana yang lebih sopan digunakan ketika menyapa guru?", ["你好", "您好", "对不起", "没关系"], 1),
      Q("q3", "l1", "Apa arti dari 对不起 (duìbuqǐ)?", ["Maaf", "Halo", "Tidak apa-apa", "Terima kasih"], 0),
      Q("q4", "l1", "Pilih jawaban yang tepat untuk melengkapi percakapan.\nA: 对不起！\nB: _________", ["你好！", "您好！", "没关系！", "对不起！"], 2),
      Q("q5", "l1", "Hanzi mana yang berarti \"kamu\"?", ["好", "您", "你", "对不起"], 2),
      Q("q6", "l2", "Apa arti dari 非常 (fēicháng)?", ["Sangat", "Sedikit", "Tidak", "Semua"], 0),
      Q("q7", "l2", "Jawaban yang tepat untuk 谢谢 adalah...", ["再见", "不客气", "对不起", "你好"], 1),
      Q("q8", "l2", "Apa arti dari 认识 (rènshi)?", ["Mengenal / berkenalan", "Melupakan", "Mengajar", "Berpamitan"], 0),
      Q("q9", "l2", "Apa arti dari 高兴 (gāoxìng)?", ["Sedih", "Senang", "Marah", "Lapar"], 1),
      Q("q10", "l2", "Pilih jawaban yang tepat untuk melengkapi percakapan.\nA: 认识你很 _____！\nB: 我也是！", ["再见", "对不起", "没关系", "高兴"], 3)
    ];
    /* Poin & progres awal dibuat konsisten: poin hanya berasal dari materi (20) dan kuis (10/soal benar). */
    const points = [], progress = []; let t = 0;
    const pt = (u, a, r, when) => points.push({ id: "p" + (++t), userId: u, amount: a, reason: r, ts: when + t * 6e4 });
    const P = (u, l, o) => progress.push(Object.assign({ userId: u, lessonId: l, materialDone: true, bestPoints: 0, bestCorrect: 0, total: 5, attempts: 0, passed: false, completedAt: null }, o));
    const R = { m1: "Materi selesai: " + lessons[0].title, k1: "Kuis: " + lessons[0].title, m2: "Materi selesai: " + lessons[1].title, k2: "Kuis: " + lessons[1].title };
    pt("u1", 20, R.m1, old); pt("u1", 50, R.k1, old); pt("u1", 20, R.m2, ws); pt("u1", 50, R.k2, ws);
    P("u1", "l1", { bestPoints: 50, bestCorrect: 5, attempts: 1, passed: true, completedAt: old });
    P("u1", "l2", { bestPoints: 50, bestCorrect: 5, attempts: 1, passed: true, completedAt: ws + 36e4 });
    pt("u2", 20, R.m1, ws); pt("u2", 50, R.k1, ws); pt("u2", 20, R.m2, ws);
    P("u2", "l1", { bestPoints: 50, bestCorrect: 5, attempts: 1, passed: true, completedAt: ws + 6e4 }); P("u2", "l2", {});
    pt("u4", 20, R.m1, ws); pt("u4", 20, R.k1, ws);
    P("u4", "l1", { bestPoints: 20, bestCorrect: 2, attempts: 1 });
    pt("u5", 20, R.m1, ws); P("u5", "l1", {});
    return { users, levels, lessons, questions, points, progress };
  }

  let DB = load();
  function load() {
    try { const raw = store.get(KEY); if (raw) return JSON.parse(raw); } catch (e) { /* data rusak -> seed ulang */ }
    const d = seed(); store.set(KEY, JSON.stringify(d)); return d;
  }
  const save = () => store.set(KEY, JSON.stringify(DB));
  const reset = () => { store.del(KEY); store.del(SESSION); DB = load(); };

  /* ---------- autentikasi ---------- */
  const err = error => ({ ok: false, error });
  const currentUser = () => { const id = store.get(SESSION); return id ? DB.users.find(u => u.id === id && u.active) || null : null; };
  const home = u => (u.role === "admin" ? "admin" : "user") + "/dashboard.html";
  function login(username, password) {
    username = (username || "").trim().toLowerCase();
    if (!username || !password) return err("Username dan password wajib diisi.");
    const u = DB.users.find(x => x.username === username && x.password === password);
    if (!u) return err("Username atau password salah.");
    if (!u.active) return err("Akun dinonaktifkan. Hubungi administrator.");
    store.set(SESSION, u.id); return { ok: true, user: u };
  }
  const logout = () => { store.del(SESSION); location.href = "../index.html"; };
  /* Dipakai register (user baru) dan admin (tambah/edit pengguna). f.id terisi = edit. */
  function saveUser(f) {
    const name = (f.name || "").trim(), username = (f.username || "").trim().toLowerCase(), pw = f.password || "";
    if (name.length < 2) return err("Nama minimal 2 karakter.");
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return err("Username 3–20 karakter: huruf kecil, angka, atau underscore.");
    if (DB.users.some(u => u.username === username && u.id !== f.id)) return err("Username sudah dipakai.");
    if ((!f.id || pw) && pw.length < 6) return err("Password minimal 6 karakter.");
    if (f.id) {
      const u = DB.users.find(x => x.id === f.id);
      Object.assign(u, { name, username }); if (pw) u.password = pw; if (f.active !== undefined) u.active = f.active;
    } else DB.users.push({ id: uid("u"), username, password: pw, name, role: "user", active: f.active !== false, createdAt: Date.now() });
    save(); return { ok: true };
  }

  /* ---------- level, pelajaran, progres ---------- */
  const levels = () => [...DB.levels].sort((a, b) => a.order - b.order);
  const level = id => DB.levels.find(l => l.id === id);
  const lesson = id => DB.lessons.find(l => l.id === id);
  const lessonsOf = (levelId, all) => DB.lessons.filter(l => l.levelId === levelId && (all || l.status === "published"));
  const lessonNumber = (l, publishedOnly) => lessonsOf(l.levelId, !publishedOnly).indexOf(l) + 1;
  const questionsOf = lid => DB.questions.filter(q => q.lessonId === lid);
  const progress = (u, l) => DB.progress.find(p => p.userId === u && p.lessonId === l);
  const ensure = (u, l) => progress(u, l) || (DB.progress.push({ userId: u, lessonId: l, materialDone: false, bestPoints: 0, bestCorrect: 0, total: 0, attempts: 0, passed: false, completedAt: null }), progress(u, l));
  const isDone = (u, l) => !!(progress(u, l) || {}).completedAt;
  function levelProgress(u, levelId) {
    const ls = lessonsOf(levelId), done = ls.filter(l => isDone(u, l.id)).length;
    return { done, total: ls.length, pct: ls.length ? Math.round(done / ls.length * 100) : 0 };
  }
  const levelDone = (u, id) => { const p = levelProgress(u, id); return p.done === p.total; };
  /* Aturan kunci level: level pertama selalu terbuka; level berikutnya terbuka
     hanya jika level sebelumnya terbuka DAN semua pelajarannya sudah selesai. */
  function levelUnlocked(u, id) {
    const ls = levels(), i = ls.findIndex(l => l.id === id);
    if (i <= 0) return i === 0;
    return levelUnlocked(u, ls[i - 1].id) && levelDone(u, ls[i - 1].id);
  }
  const nextLevel = id => { const ls = levels(); return ls[ls.findIndex(l => l.id === id) + 1] || null; };
  function status(u, l) {
    const p = progress(u, l);
    if (p && p.completedAt) return { label: "Selesai", cls: "success", key: "done" };
    if (p && (p.materialDone || p.attempts)) return { label: "Sedang Dikerjakan", cls: "warning", key: "doing" };
    return { label: "Belum Selesai", cls: "secondary", key: "new" };
  }

  /* ---------- poin, kuis, leaderboard ---------- */
  const sumPoints = (u, since = 0) => DB.points.filter(p => p.userId === u && p.ts >= since).reduce((s, p) => s + p.amount, 0);
  const award = (u, amount, reason) => { if (amount > 0) DB.points.push({ id: uid("p"), userId: u, amount, reason, ts: Date.now() }); };
  const finishCheck = row => { if (row.materialDone && row.passed && !row.completedAt) row.completedAt = Date.now(); };
  function completeMaterial(u, lid) {
    const row = ensure(u, lid);
    if (row.materialDone) return { earned: 0 };
    row.materialDone = true; award(u, MATERIAL_POINTS, "Materi selesai: " + lesson(lid).title); finishCheck(row); save();
    return { earned: MATERIAL_POINTS };
  }
  /* Poin kuis hanya bertambah bila skor lebih tinggi dari skor terbaik (mencegah farming poin). */
  function submitQuiz(u, lid, answers) {
    const qs = questionsOf(lid), row = ensure(u, lid); let correct = 0, pts = 0; const detail = {};
    qs.forEach(q => { const ok = answers[q.id] === q.correct; if (ok) { correct++; pts += q.points; } detail[q.id] = { chosen: answers[q.id], ok }; });
    const total = qs.length, maxPts = qs.reduce((s, q) => s + q.points, 0);
    const passed = total > 0 && correct / total >= PASS_RATE;
    const earned = Math.max(0, pts - (row.bestPoints || 0));
    if (earned) award(u, earned, "Kuis: " + lesson(lid).title);
    if (pts > (row.bestPoints || 0)) { row.bestPoints = pts; row.bestCorrect = correct; }
    row.total = total; row.attempts = (row.attempts || 0) + 1; if (passed) row.passed = true;
    finishCheck(row); save();
    return { correct, total, pts, maxPts, earned, passed, detail };
  }
  function ranking(period) {
    const since = period === "all" ? 0 : weekStart();
    return DB.users.filter(u => u.role === "user" && u.active).map(u => ({ user: u, points: sumPoints(u.id, since) }))
      .sort((a, b) => b.points - a.points || a.user.name.localeCompare(b.user.name));
  }
  function boardPage(meId) {
    const $ = id => document.getElementById(id);
    const set = p => {
      document.querySelectorAll("[data-period]").forEach(b => b.classList.toggle("active", b.dataset.period === p));
      $("pointsHead").textContent = p === "all" ? "Total Poin" : "Poin Mingguan";
      $("boardNote").textContent = p === "all" ? "Peringkat berdasarkan seluruh poin yang pernah diperoleh."
        : "Peringkat berdasarkan poin minggu ini (Senin–Minggu). Poin mingguan dihitung ulang setiap awal minggu.";
      const rows = ranking(p);
      $("podium").innerHTML = [1, 0, 2].filter(i => rows[i]).map(i => `<div class="col-md-4"><div class="rank-card ${i === 0 ? "first-rank" : ""}"><span class="rank-number">#${i + 1}</span><h3>${esc(rows[i].user.name)}</h3><p class="mb-0">${rows[i].points} pts</p></div></div>`).join("");
      $("boardBody").innerHTML = rows.length ? rows.map((r, i) => `<tr class="${r.user.id === meId ? "current-user" : ""}"><td>#${i + 1}</td><td>${esc(r.user.name)}${r.user.id === meId ? ' <span class="badge text-bg-primary ms-2">Anda</span>' : ""}</td><td>${r.points} pts</td></tr>`).join("")
        : '<tr><td colspan="3" class="text-center text-secondary">Belum ada data.</td></tr>';
    };
    document.querySelectorAll("[data-period]").forEach(b => b.onclick = () => set(b.dataset.period));
    set("week");
  }

  /* ---------- layout & UI helper ---------- */
  function renderSidebar(role, page) {
    const el = document.getElementById("sidebar"); if (!el) return;
    const items = role === "admin"
      ? [["dashboard", "Dashboard"], ["levels", "Level"], ["lessons", "Pelajaran"], ["quiz", "Kuis"], ["users", "Pengguna"], ["points", "Laporan Poin"], ["leaderboard", "Leaderboard"]]
      : [["dashboard", "Dashboard"], ["learn", "Belajar"], ["leaderboard", "Leaderboard"], ["profile", "Profil"]];
    const cur = page === "lesson" ? "learn" : page;
    el.innerHTML = `<div class="sidebar-brand"><div class="brand-icon-small">汉</div><span>HanyuQuest</span></div>
      ${role === "admin" ? '<p class="sidebar-label">PANEL ADMIN</p>' : ""}
      <nav class="nav flex-column">${items.map(([k, t]) => `<a href="${k}.html" class="nav-link ${k === cur ? "active" : ""}">${t}</a>`).join("")}</nav>
      <a href="#" class="nav-link logout-link" id="logoutBtn">Keluar</a>`;
    document.getElementById("logoutBtn").onclick = e => { e.preventDefault(); logout(); };
  }
  /* Proteksi halaman: wajib login dan sesuai role, kalau tidak kembali ke halaman login. */
  function init() {
    const role = document.body.dataset.role, u = currentUser();
    if (!u || u.role !== role) { location.replace("../index.html"); return null; }
    renderSidebar(role, document.body.dataset.page); return u;
  }
  function toast(msg, type = "success") {
    let c = document.getElementById("toastBox");
    if (!c) { c = document.createElement("div"); c.id = "toastBox"; c.className = "toast-box"; document.body.appendChild(c); }
    const t = document.createElement("div"); t.className = `alert alert-${type} shadow-sm mb-2`; t.textContent = msg; c.appendChild(t);
    setTimeout(() => t.remove(), 3500);
  }
  function confirmBox(message, okLabel = "Hapus") {
    return new Promise(resolve => {
      const w = document.createElement("div"); w.className = "modal fade"; w.tabIndex = -1;
      w.innerHTML = `<div class="modal-dialog modal-dialog-centered"><div class="modal-content"><div class="modal-body p-4"><h5 class="fw-bold mb-2">Konfirmasi</h5><p class="mb-4">${esc(message)}</p><div class="d-flex justify-content-end gap-2"><button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Batal</button><button type="button" class="btn btn-danger" id="okBtn">${esc(okLabel)}</button></div></div></div></div>`;
      document.body.appendChild(w);
      const m = new bootstrap.Modal(w); let ok = false;
      w.querySelector("#okBtn").onclick = () => { ok = true; m.hide(); };
      w.addEventListener("hidden.bs.modal", () => { w.remove(); resolve(ok); });
      m.show();
    });
  }

  return { PASS_RATE, MATERIAL_POINTS, esc, uid, weekStart, fmtDate, parseMaterial, parseExamples, db: () => DB, save, reset,
    currentUser, home, login, logout, saveUser, levels, level, lesson, lessonsOf, lessonNumber, questionsOf, progress, isDone,
    levelProgress, levelDone, levelUnlocked, nextLevel, status, sumPoints, completeMaterial, submitQuiz, ranking, boardPage,
    init, toast, confirmBox };
})();
