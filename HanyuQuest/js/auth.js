"use strict";
/* Login & registrasi (simulasi, data tersimpan di localStorage) */
(function () {
  const u = HQ.currentUser();
  if (u) { location.replace(HQ.home(u)); return; }

  const page = document.body.dataset.page, form = document.querySelector("form"), box = document.getElementById("formAlert");
  const show = m => { box.textContent = m; box.classList.remove("d-none"); };
  const val = id => form.elements[id].value.trim();

  form.addEventListener("submit", e => {
    e.preventDefault(); box.classList.add("d-none");
    const pw = form.elements.password.value;
    if (page === "register") {
      if (pw !== form.elements.confirm.value) return show("Konfirmasi password tidak cocok.");
      const r = HQ.saveUser({ name: val("name"), username: val("username"), password: pw });
      if (!r.ok) return show(r.error);
    }
    const r = HQ.login(val("username"), pw);
    if (!r.ok) return show(r.error);
    location.href = HQ.home(r.user);
  });

  const resetLink = document.getElementById("resetDemo");
  if (resetLink) resetLink.addEventListener("click", e => {
    e.preventDefault(); HQ.reset(); show("Data demo dikembalikan ke kondisi awal."); box.classList.replace("alert-danger", "alert-success");
    setTimeout(() => { box.classList.add("d-none"); box.classList.replace("alert-success", "alert-danger"); }, 3000);
  });
})();
