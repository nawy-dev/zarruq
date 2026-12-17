// زروق — واجهة بسيطة: تنقل بين الأقسام، وتسجيل عامل الخدمة للعمل دون إنترنت.
document.querySelectorAll(".bottom button").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".bottom button").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".tab").forEach((s) => s.classList.toggle("active", s.id === "tab-" + btn.dataset.tab));
    window.scrollTo({ top: 0 });
  });
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
