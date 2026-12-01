"use strict";
/* Halaman user: dashboard, belajar (level terkunci), pelajaran + kuis, leaderboard, profil */
(function () {
  const U = HQ.init(); if (!U) return;
  const $ = id => document.getElementById(id), esc = HQ.esc, PASS = Math.round(HQ.PASS_RATE * 100);
  const badge = s => `<span class="badge text-bg-${s.cls}">${s.label}</span>`;
  const set = (id, v) => { $(id).textContent = v; };

  const pages = {
    dashboard() {
      set("welcomeName", U.name);
      const ls = HQ.levels();
      const cur = ls.find(l => HQ.levelUnlocked(U.id, l.id) && !HQ.levelDone(U.id, l.id)) || ls[ls.length - 1];
      if (cur) { const p = HQ.levelProgress(U.id, cur.id); set("levelLabel", "Progress " + cur.name); set("levelPct", p.pct + "%"); $("levelBar").style.width = p.pct + "%"; }
      set("totalPts", HQ.sumPoints(U.id) + " pts");
      set("weekPts", HQ.sumPoints(U.id, HQ.weekStart()) + " pts");
      let next = null, nextLv = null;
      for (const lv of ls) {
        if (!HQ.levelUnlocked(U.id, lv.id)) break;
        const l = HQ.lessonsOf(lv.id).find(x => !HQ.isDone(U.id, x.id));
        if (l) { next = l; nextLv = lv; break; }
      }
      $("continueSlot").innerHTML = next
        ? `<div class="learning-card"><div><span class="badge text-bg-primary mb-2">${esc(nextLv.name)}</span>
            <h3>Pelajaran ${HQ.lessonNumber(next, true)} — ${esc(next.title)}</h3>
            <p class="text-secondary mb-2">${esc(next.topic)}</p>${badge(HQ.status(U.id, next.id))}</div>
            <a href="lesson.html?id=${next.id}" class="btn btn-primary">${HQ.progress(U.id, next.id) ? "Lanjutkan" : "Mulai Pelajaran"}</a></div>`
        : `<div class="learning-card"><div><h3>🎉 Semua pelajaran selesai!</h3><p class="text-secondary mb-0">Kamu sudah menuntaskan semua pelajaran yang tersedia. Ulangi kuis untuk memperkuat hafalan atau cek peringkatmu.</p></div><a href="leaderboard.html" class="btn btn-primary">Lihat Leaderboard</a></div>`;
    },

    learn() {
      const ls = HQ.levels();
      $("levelsSlot").innerHTML = ls.map((lv, idx) => {
        const open = HQ.levelUnlocked(U.id, lv.id), p = HQ.levelProgress(U.id, lv.id), lessons = HQ.lessonsOf(lv.id);
        return `<section class="mb-5 ${open ? "" : "level-locked"}">
          <div class="course-header mb-4"><div>
            <span class="badge text-bg-${open ? "primary" : "secondary"} mb-2">${esc(lv.name)}${open ? "" : " 🔒 Terkunci"}</span>
            <h2>Level ${esc(lv.name)}</h2><p class="text-secondary mb-0">${esc(lv.desc)}</p></div>
            <div class="course-progress"><span class="text-secondary">${p.done}/${p.total} Pelajaran Selesai</span>
            <div class="progress mt-2"><div class="progress-bar" style="width:${p.pct}%"></div></div></div></div>
          ${open ? "" : `<div class="alert alert-warning">Selesaikan semua pelajaran di <strong>${esc(ls[idx - 1].name)}</strong> (materi ditandai selesai dan kuis lulus minimal ${PASS}%) untuk membuka level ini.</div>`}
          ${lessons.length ? lessons.map((l, i) => {
            const s = HQ.status(U.id, l.id), btn = !open ? '<button type="button" class="btn btn-secondary" disabled>Terkunci</button>'
              : `<a href="lesson.html?id=${l.id}" class="btn btn-primary">${s.key === "done" ? "Ulangi" : s.key === "doing" ? "Lanjutkan" : "Mulai Pelajaran"}</a>`;
            return `<div class="lesson-card mb-3"><div class="lesson-number">${String(i + 1).padStart(2, "0")}</div>
              <div class="lesson-info"><span class="text-secondary">Pelajaran ${i + 1}</span><h3>${esc(l.title)}</h3>
              <p class="text-secondary mb-2">${esc(l.topic)}</p>${open ? badge(s) : '<span class="badge text-bg-secondary">Terkunci</span>'}</div>${btn}</div>`;
          }).join("") : '<p class="text-secondary">Belum ada pelajaran di level ini.</p>'}
        </section>`;
      }).join("") || '<p class="text-secondary">Belum ada level.</p>';
    },

    lesson() {
      const slot = $("lessonSlot"), lesson = HQ.lesson(new URLSearchParams(location.search).get("id"));
      if (!lesson || lesson.status !== "published" || !HQ.levelUnlocked(U.id, lesson.levelId)) {
        slot.innerHTML = `<div class="content-card text-center"><h2 class="mb-3">Pelajaran tidak dapat diakses</h2>
          <p class="text-secondary">Pelajaran tidak ditemukan atau levelnya masih terkunci. Selesaikan level sebelumnya terlebih dahulu.</p>
          <a class="btn btn-primary" href="learn.html">Kembali ke Belajar</a></div>`; return;
      }
      const lv = HQ.level(lesson.levelId), nx = HQ.nextLevel(lv.id), qs = HQ.questionsOf(lesson.id);
      const mat = HQ.parseMaterial(lesson.material), ex = HQ.parseExamples(lesson.examples);
      let result = null;

      const quizHTML = () => {
        if (!qs.length) return '<p class="text-secondary mb-0">Belum ada soal untuk pelajaran ini.</p>';
        const maxPts = qs.reduce((s, q) => s + q.points, 0);
        const items = qs.map((q, i) => {
          const [head, ...rest] = q.text.split("\n"), d = result && result.detail[q.id];
          return `<div class="question-box ${d ? (d.ok ? "is-correct" : "is-wrong") : ""}"><p class="question-title">${i + 1}. ${esc(head)}</p>
            ${rest.length ? `<div class="conversation-box">${rest.map(esc).join("<br>")}</div>` : ""}
            ${q.options.map((o, k) => `<div class="form-check"><input class="form-check-input" type="radio" name="q_${q.id}" id="${q.id}_${k}" value="${k}" ${result ? "disabled" : ""} ${d && d.chosen === k ? "checked" : ""}>
              <label class="form-check-label" for="${q.id}_${k}">${esc(o)}${d && k === q.correct ? ' <span class="text-success fw-bold">✓ Jawaban benar</span>' : ""}</label></div>`).join("")}
            ${d && !d.ok ? `<p class="small text-danger mt-2 mb-0">${d.chosen === undefined ? "Belum dijawab." : "Jawabanmu kurang tepat."}</p>` : ""}</div>`;
        }).join("");
        const banner = result ? `<div class="alert alert-${result.passed ? "success" : "warning"} mt-3"><strong>Skor ${result.correct}/${result.total}</strong> (${result.pts}/${result.maxPts} poin) —
          ${result.passed ? "Lulus! 🎉" : `Belum lulus, minimal ${PASS}% benar.`} ${result.earned ? `Kamu mendapat <strong>+${result.earned} poin</strong>.` : "Tidak ada poin tambahan (skor belum melampaui skor terbaikmu)."}</div>` : "";
        return `<form id="quizForm" novalidate>${items}${banner}<div class="exercise-submit"><span class="text-secondary">${qs.length} Soal • Maksimum ${maxPts} Poin • Lulus ≥ ${PASS}%</span>
          ${result ? '<button type="button" class="btn btn-outline-primary" id="retryBtn">Coba Lagi</button>' : '<button type="submit" class="btn btn-primary">Kirim Jawaban</button>'}</div></form>`;
      };

      const render = () => {
        const row = HQ.progress(U.id, lesson.id) || {}, s = HQ.status(U.id, lesson.id);
        slot.innerHTML = `<header class="mb-4"><p class="lesson-path mb-2">${esc(lv.name)} / Pelajaran ${HQ.lessonNumber(lesson, true)}</p><h1>${esc(lesson.title)}</h1>
          <p class="text-secondary">${esc(lesson.topic)} ${badge(s)}</p></header>
          <section class="content-card mb-4"><div class="content-title"><span class="badge text-bg-primary">Materi Belajar</span><h2>Materi</h2></div>
            <p class="text-secondary">Pelajari kosakata dan ungkapan berikut, lalu tandai materi selesai dan kerjakan kuis.</p>
            <div class="table-responsive"><table class="table vocabulary-table align-middle"><thead><tr><th>Hanzi</th><th>Pinyin</th><th>Arti</th></tr></thead><tbody>
              ${mat.map(m => `<tr><td class="hanzi">${esc(m.hanzi)}</td><td>${esc(m.pinyin)}</td><td>${esc(m.arti)}</td></tr>`).join("")}</tbody></table></div>
            ${ex.length ? `<div class="example-section"><h2>Contoh</h2>${ex.map(e => `<div class="example-box"><h3>${esc(e.title)}</h3>
              ${e.lines.map((l, i) => `<p class="${i === e.lines.length - 1 ? "mb-0" : ""}"><strong>${esc(l.who)}:</strong> <span class="example-hanzi">${esc(l.hanzi)}</span><br><span class="text-secondary">${esc(l.note)}</span></p>`).join("")}</div>`).join("")}</div>` : ""}
            <div class="completion-area"><span class="text-secondary">${row.materialDone ? "Materi sudah ditandai selesai." : `Sudah memahami materi ini? Tandai selesai untuk mendapat +${HQ.MATERIAL_POINTS} poin.`}</span>
              <button type="button" class="btn btn-success" id="doneBtn" ${row.materialDone ? "disabled" : ""}>${row.materialDone ? "✓ Materi Selesai" : "Tandai Selesai"}</button></div></section>
          <section class="content-card" id="quizSection"><div class="content-title"><span class="badge text-bg-warning">Kuis</span><h2>Soal Latihan</h2></div>
            <p class="text-secondary">Pilih jawaban yang paling tepat. ${row.attempts ? `Skor terbaikmu: ${row.bestCorrect}/${row.total}.` : ""} Pelajaran selesai jika materi ditandai selesai dan kuis lulus.</p>${quizHTML()}</section>`;
        bind();
      };

      /* Setelah aksi: beri tahu bila level berikutnya baru terbuka. */
      const after = wasLocked => { if (wasLocked && nx && HQ.levelUnlocked(U.id, nx.id)) HQ.toast(`🎉 Level ${nx.name} terbuka! Kamu bisa mulai belajar di sana.`, "info"); };
      const bind = () => {
        $("doneBtn").onclick = () => {
          const w = nx && !HQ.levelUnlocked(U.id, nx.id), r = HQ.completeMaterial(U.id, lesson.id);
          HQ.toast(`Materi selesai! +${r.earned} poin`); render(); after(w);
        };
        const f = $("quizForm"); if (!f) return;
        if ($("retryBtn")) $("retryBtn").onclick = () => { result = null; render(); $("quizSection").scrollIntoView({ behavior: "smooth" }); };
        f.onsubmit = e => {
          e.preventDefault(); const ans = {};
          for (const q of qs) { const c = f.querySelector(`input[name="q_${q.id}"]:checked`); if (c) ans[q.id] = +c.value; }
          if (Object.keys(ans).length < qs.length) return HQ.toast("Jawab semua soal terlebih dahulu.", "warning");
          const w = nx && !HQ.levelUnlocked(U.id, nx.id);
          result = HQ.submitQuiz(U.id, lesson.id, ans); render(); after(w);
          $("quizSection").scrollIntoView({ behavior: "smooth" });
        };
      };
      render();
    },

    leaderboard() { HQ.boardPage(U.id); },

    profile() {
      set("pAvatar", U.name[0].toUpperCase()); set("pName", U.name);
      const ls = HQ.levels(), all = ls.flatMap(l => HQ.lessonsOf(l.id)), done = all.filter(l => HQ.isDone(U.id, l.id)).length, pct = all.length ? Math.round(done / all.length * 100) : 0;
      const cur = ls.find(l => HQ.levelUnlocked(U.id, l.id) && !HQ.levelDone(U.id, l.id)) || ls[ls.length - 1];
      set("pRole", cur ? cur.name + " Learner" : "Learner");
      set("pProgress", pct + "%"); set("pProgress2", pct + "%"); $("pBar").style.width = pct + "%";
      set("pLessons", `${done} / ${all.length}`);
      set("pTotal", HQ.sumPoints(U.id) + " pts"); set("pWeek", HQ.sumPoints(U.id, HQ.weekStart()) + " pts");
      const hist = HQ.db().points.filter(p => p.userId === U.id).sort((a, b) => b.ts - a.ts).slice(0, 8);
      $("pHistory").innerHTML = hist.length ? hist.map(p => `<tr><td>${HQ.fmtDate(p.ts)}</td><td>${esc(p.reason)}</td><td class="text-success fw-bold">+${p.amount}</td></tr>`).join("")
        : '<tr><td colspan="3" class="text-center text-secondary">Belum ada poin. Mulai belajar untuk mengumpulkan poin!</td></tr>';
      $("logoutProfile").onclick = e => { e.preventDefault(); HQ.logout(); };
    }
  };
  (pages[document.body.dataset.page] || (() => {}))();
})();
