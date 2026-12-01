"use strict";
/* Halaman admin: dashboard, manajemen level, pelajaran, kuis, pengguna, laporan poin, leaderboard */
(function () {
  const A = HQ.init(); if (!A) return;
  const $ = id => document.getElementById(id), esc = HQ.esc, d = HQ.db();
  const set = (id, v) => { $(id).textContent = v; };
  const empty = (cols, msg) => `<tr><td colspan="${cols}" class="text-center text-secondary py-4">${msg}</td></tr>`;
  const learners = () => d.users.filter(u => u.role === "user");
  const publishedAll = () => HQ.levels().flatMap(l => HQ.lessonsOf(l.id));
  const actions = (id, extra = "") => `<button type="button" class="btn btn-sm btn-outline-primary" data-act="edit" data-id="${id}">Edit</button> ${extra}<button type="button" class="btn btn-sm btn-outline-danger" data-act="del" data-id="${id}">Hapus</button>`;
  const onClick = (tbody, fn) => tbody.addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (b) fn(b.dataset.act, b.dataset.id); });
  /* Form tambah/edit: kembali ke mode "tambah" saat form di-reset. */
  const formMode = (form, titleId, addText, state) => {
    form.addEventListener("reset", () => { state.id = null; set(titleId, addText); });
  };
  const startEdit = (form, titleId, text) => { set(titleId, text); form.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const goForm = (form, focusId) => { form.reset(); form.scrollIntoView({ behavior: "smooth" }); $(focusId).focus(); };

  const pages = {
    dashboard() {
      const ws = HQ.weekStart(), us = learners(), ids = new Set(us.map(u => u.id));
      const wk = d.points.filter(p => p.ts >= ws && ids.has(p.userId));
      set("stUsers", us.length); set("stLevels", d.levels.length); set("stLessons", d.lessons.length); set("stQuestions", d.questions.length);
      set("actUsers", new Set(wk.map(p => p.userId)).size);
      set("actLessons", d.progress.filter(p => p.completedAt >= ws && ids.has(p.userId)).length);
      set("actPoints", wk.reduce((s, p) => s + p.amount, 0).toLocaleString("id-ID"));
    },

    levels() {
      const f = $("levelForm"), tb = $("levelBody"), st = { id: null };
      formMode(f, "formTitle", "Tambah Level", st);
      const draw = () => { tb.innerHTML = HQ.levels().map(l => `<tr><td>${l.order}</td><td><strong>${esc(l.name)}</strong></td><td>${esc(l.desc)}</td><td>${HQ.lessonsOf(l.id, true).length}</td><td>${actions(l.id)}</td></tr>`).join("") || empty(5, "Belum ada level."); };
      onClick(tb, async (act, id) => {
        const l = HQ.level(id);
        if (act === "edit") { st.id = id; $("levelName").value = l.name; $("levelDesc").value = l.desc; $("levelOrder").value = l.order; startEdit(f, "formTitle", "Edit Level"); return; }
        const n = HQ.lessonsOf(id, true).length;
        if (n) return HQ.toast(`Level masih memiliki ${n} pelajaran. Hapus atau pindahkan pelajaran terlebih dahulu.`, "danger");
        if (await HQ.confirmBox(`Hapus level "${l.name}"?`)) { d.levels.splice(d.levels.indexOf(l), 1); HQ.save(); draw(); HQ.toast("Level dihapus."); }
      });
      f.onsubmit = e => {
        e.preventDefault();
        const name = $("levelName").value.trim(), desc = $("levelDesc").value.trim(), maxO = Math.max(0, ...d.levels.map(l => l.order));
        const order = parseInt($("levelOrder").value, 10) || maxO + 1;
        if (!name) return HQ.toast("Nama level wajib diisi.", "danger");
        if (order < 1) return HQ.toast("Urutan level minimal 1.", "danger");
        if (d.levels.some(l => l.id !== st.id && l.name.toLowerCase() === name.toLowerCase())) return HQ.toast("Nama level sudah ada.", "danger");
        if (st.id) Object.assign(HQ.level(st.id), { name, desc, order }); else d.levels.push({ id: HQ.uid("lv"), name, desc, order });
        HQ.save(); HQ.toast("Level disimpan."); f.reset(); draw();
      };
      $("addBtn").onclick = () => goForm(f, "levelName");
      draw();
    },

    lessons() {
      const f = $("lessonForm"), tb = $("lessonBody"), st = { id: null };
      formMode(f, "formTitle", "Tambah Pelajaran", st);
      const fillLevels = () => { $("lessonLevel").innerHTML = HQ.levels().map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join(""); };
      const draw = () => {
        fillLevels();
        tb.innerHTML = d.lessons.map((l, i) => `<tr><td>${String(i + 1).padStart(2, "0")}</td><td>${esc((HQ.level(l.levelId) || {}).name || "-")}</td><td>Pelajaran ${HQ.lessonNumber(l)}</td><td><strong>${esc(l.title)}</strong><br><small class="text-secondary">${esc(l.topic)}</small></td>
          <td><span class="badge text-bg-${l.status === "published" ? "success" : "secondary"}">${l.status === "published" ? "Dipublikasikan" : "Draf"}</span></td><td>${actions(l.id)}</td></tr>`).join("") || empty(6, "Belum ada pelajaran.");
      };
      onClick(tb, async (act, id) => {
        const l = HQ.lesson(id);
        if (act === "edit") {
          st.id = id; $("lessonLevel").value = l.levelId; $("lessonTitle").value = l.title; $("topic").value = l.topic;
          $("material").value = l.material; $("example").value = l.examples; $("lessonStatus").value = l.status; startEdit(f, "formTitle", "Edit Pelajaran"); return;
        }
        const nq = HQ.questionsOf(id).length;
        if (await HQ.confirmBox(`Hapus pelajaran "${l.title}"? ${nq} soal dan progres belajar terkait ikut dihapus (riwayat poin tetap tersimpan).`)) {
          d.lessons.splice(d.lessons.indexOf(l), 1); d.questions = d.questions.filter(q => q.lessonId !== id); d.progress = d.progress.filter(p => p.lessonId !== id);
          HQ.save(); draw(); HQ.toast("Pelajaran dihapus.");
        }
      });
      f.onsubmit = e => {
        e.preventDefault();
        const v = { levelId: $("lessonLevel").value, title: $("lessonTitle").value.trim(), topic: $("topic").value.trim(), material: $("material").value.trim(), examples: $("example").value.trim(), status: $("lessonStatus").value };
        if (!v.levelId) return HQ.toast("Buat level terlebih dahulu.", "danger");
        if (!v.title) return HQ.toast("Judul pelajaran wajib diisi.", "danger");
        if (!HQ.parseMaterial(v.material).length) return HQ.toast("Isi materi minimal 1 baris dengan format hanzi|pinyin|arti.", "danger");
        if (st.id) Object.assign(HQ.lesson(st.id), v); else d.lessons.push(Object.assign({ id: HQ.uid("l") }, v));
        HQ.save(); HQ.toast("Pelajaran disimpan."); f.reset(); draw();
      };
      $("addBtn").onclick = () => goForm(f, "lessonTitle");
      draw();
    },

    quiz() {
      const f = $("quizForm"), tb = $("quizBody"), sel = $("lessonSelect"), st = { id: null };
      formMode(f, "formTitle", "Tambah Soal", st);
      const label = l => `${(HQ.level(l.levelId) || {}).name} - Pelajaran ${HQ.lessonNumber(l)}: ${l.title}`;
      const keep = sel.value;
      sel.innerHTML = d.lessons.map(l => `<option value="${l.id}">${esc(label(l))}</option>`).join(""); if (keep) sel.value = keep;
      const draw = () => {
        const qs = HQ.questionsOf(sel.value);
        set("qTotal", qs.length + " Soal");
        tb.innerHTML = qs.map((q, i) => `<tr><td>${i + 1}</td><td>${esc(q.text).replace(/\n/g, " ")}</td><td>${esc(q.options[q.correct])}</td><td>${q.points}</td><td>${actions(q.id)}</td></tr>`).join("") || empty(5, "Belum ada soal untuk pelajaran ini.");
      };
      sel.onchange = () => { f.reset(); draw(); };
      onClick(tb, async (act, id) => {
        const q = d.questions.find(x => x.id === id);
        if (act === "edit") {
          st.id = id; $("qText").value = q.text; ["A", "B", "C", "D"].forEach((c, i) => { $("opt" + c).value = q.options[i]; });
          $("qCorrect").value = q.correct; $("qPoints").value = q.points; startEdit(f, "formTitle", "Edit Soal"); return;
        }
        if (await HQ.confirmBox("Hapus soal ini?")) { d.questions.splice(d.questions.indexOf(q), 1); HQ.save(); draw(); HQ.toast("Soal dihapus."); }
      });
      f.onsubmit = e => {
        e.preventDefault();
        if (!sel.value) return HQ.toast("Buat pelajaran terlebih dahulu.", "danger");
        const text = $("qText").value.trim(), options = ["A", "B", "C", "D"].map(c => $("opt" + c).value.trim()), points = parseInt($("qPoints").value, 10);
        if (!text) return HQ.toast("Pertanyaan wajib diisi.", "danger");
        if (options.some(o => !o)) return HQ.toast("Keempat opsi jawaban wajib diisi.", "danger");
        if (new Set(options.map(o => o.toLowerCase())).size < 4) return HQ.toast("Opsi jawaban tidak boleh sama.", "danger");
        if (!(points >= 1)) return HQ.toast("Poin minimal 1.", "danger");
        const data = { text, options, correct: +$("qCorrect").value, points };
        if (st.id) Object.assign(d.questions.find(x => x.id === st.id), data); else d.questions.push(Object.assign({ id: HQ.uid("q"), lessonId: sel.value }, data));
        HQ.save(); HQ.toast("Soal disimpan."); f.reset(); draw();
      };
      $("addBtn").onclick = () => goForm(f, "qText");
      draw();
    },

    users() {
      const f = $("userForm"), tb = $("userBody"), st = { id: null }, all = publishedAll(), ws = HQ.weekStart();
      formMode(f, "formTitle", "Tambah Pengguna", st);
      const draw = () => {
        const us = learners();
        set("stUsers", us.length); set("stActive", us.filter(u => HQ.sumPoints(u.id, ws) > 0).length);
        set("stFinished", us.filter(u => all.length && all.every(l => HQ.isDone(u.id, l.id))).length);
        tb.innerHTML = us.map(u => {
          const done = all.filter(l => HQ.isDone(u.id, l.id)).length, pct = all.length ? Math.round(done / all.length * 100) : 0;
          return `<tr><td><strong>${esc(u.name)}</strong><br><small class="text-secondary">@${esc(u.username)}</small></td><td>${pct}%</td><td>${done} / ${all.length}</td><td>${HQ.sumPoints(u.id)} pts</td><td>${HQ.sumPoints(u.id, ws)} pts</td>
            <td><span class="badge text-bg-${u.active ? "success" : "secondary"}">${u.active ? "Aktif" : "Nonaktif"}</span></td>
            <td class="text-nowrap">${actions(u.id, `<button type="button" class="btn btn-sm btn-outline-secondary" data-act="toggle" data-id="${u.id}">${u.active ? "Nonaktifkan" : "Aktifkan"}</button> `)}</td></tr>`;
        }).join("") || empty(7, "Belum ada pengguna.");
      };
      onClick(tb, async (act, id) => {
        const u = d.users.find(x => x.id === id);
        if (act === "edit") {
          st.id = id; $("uName").value = u.name; $("uUsername").value = u.username; $("uPassword").value = ""; $("uActive").value = String(u.active);
          $("uPassword").placeholder = "Kosongkan jika tidak diubah"; startEdit(f, "formTitle", "Edit Pengguna"); return;
        }
        if (act === "toggle") { u.active = !u.active; HQ.save(); draw(); return HQ.toast(`Akun ${u.name} ${u.active ? "diaktifkan" : "dinonaktifkan"}.`); }
        if (await HQ.confirmBox(`Hapus pengguna "${u.name}" beserta progres dan poinnya?`)) {
          d.users.splice(d.users.indexOf(u), 1); d.progress = d.progress.filter(p => p.userId !== id); d.points = d.points.filter(p => p.userId !== id);
          HQ.save(); draw(); HQ.toast("Pengguna dihapus.");
        }
      });
      f.addEventListener("reset", () => { $("uPassword").placeholder = "Minimal 6 karakter"; });
      f.onsubmit = e => {
        e.preventDefault();
        const r = HQ.saveUser({ id: st.id, name: $("uName").value, username: $("uUsername").value, password: $("uPassword").value, active: $("uActive").value === "true" });
        if (!r.ok) return HQ.toast(r.error, "danger");
        HQ.toast("Pengguna disimpan."); f.reset(); draw();
      };
      $("addBtn").onclick = () => goForm(f, "uName");
      draw();
    },

    points() {
      const sel = $("periodSelect"), now = new Date();
      const since = p => p === "week" ? HQ.weekStart() : p === "month" ? new Date(now.getFullYear(), now.getMonth(), 1).getTime() : 0;
      const names = { week: "Minggu Ini", month: "Bulan Ini", all: "Semua Waktu" };
      let rows = [];
      const draw = () => {
        const s = since(sel.value), ids = new Set(learners().map(u => u.id));
        rows = learners().map(u => ({ u, total: HQ.sumPoints(u.id), per: HQ.sumPoints(u.id, s) })).sort((a, b) => b.per - a.per || b.total - a.total);
        set("ptAll", rows.reduce((t, r) => t + r.total, 0).toLocaleString("id-ID") + " pts");
        set("ptPeriod", rows.reduce((t, r) => t + r.per, 0).toLocaleString("id-ID") + " pts"); set("ptLabel", "Poin " + names[sel.value]);
        $("pointBody").innerHTML = rows.map((r, i) => `<tr><td>#${i + 1}</td><td>${esc(r.u.name)}</td><td>${r.total} pts</td><td>${r.per} pts</td></tr>`).join("") || empty(4, "Belum ada data.");
        const hist = d.points.filter(p => p.ts >= s && ids.has(p.userId)).sort((a, b) => b.ts - a.ts).slice(0, 15);
        $("historyBody").innerHTML = hist.map(p => `<tr><td>${HQ.fmtDate(p.ts)}</td><td>${esc((d.users.find(u => u.id === p.userId) || {}).name)}</td><td>${esc(p.reason)}</td><td class="text-success fw-bold">+${p.amount}</td></tr>`).join("") || empty(4, "Belum ada transaksi poin pada periode ini.");
      };
      sel.onchange = draw;
      $("exportBtn").onclick = () => {
        const csv = ["Peringkat,Pengguna,Total Poin,Poin " + names[sel.value]].concat(rows.map((r, i) => `${i + 1},"${r.u.name.replace(/"/g, '""')}",${r.total},${r.per}`)).join("\n");
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
        a.download = `laporan-poin-${sel.value}.csv`; a.click(); URL.revokeObjectURL(a.href);
      };
      draw();
    },

    leaderboard() { HQ.boardPage(null); }
  };
  (pages[document.body.dataset.page] || (() => {}))();
})();
