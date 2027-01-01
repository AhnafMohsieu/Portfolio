/* Portfolio runtime: Finance filters, Light/Dark theme toggle, and year.
   Progressive enhancement: works cleanly without JS. */
(function () {
  "use strict";

  var chips = Array.prototype.slice.call(document.querySelectorAll(".chip[data-cat]"));
  var rows = Array.prototype.slice.call(document.querySelectorAll(".report-row[data-cat]"));
  var statusEl = document.getElementById("filter-status");

  if (chips.length && rows.length) {
    var cats = chips.map(function (chip) { return chip.dataset.cat; });

    function labelFor(cat) {
      var active = chips.find(function (chip) { return chip.dataset.cat === cat; });
      if (!active) return cat;
      return active.textContent.replace(/\s*\(\d+\)\s*$/, "").trim();
    }

    function apply(cat, updateHash, announce) {
      var safeCat = cats.indexOf(cat) > -1 ? cat : "all";
      var visibleCount = 0;

      chips.forEach(function (chip) {
        chip.setAttribute("aria-pressed", String(chip.dataset.cat === safeCat));
      });
      rows.forEach(function (row) {
        var hide = safeCat !== "all" && row.dataset.cat !== safeCat;
        row.classList.toggle("is-hidden", hide);
        if (!hide) visibleCount += 1;
      });
      if (statusEl && announce) {
        var noun = visibleCount === 1 ? "study" : "studies";
        statusEl.textContent = safeCat === "all"
          ? "Showing all " + visibleCount + " " + noun
          : "Showing " + visibleCount + " " + labelFor(safeCat) + " " + noun;
      }
      if (updateHash) {
        var hash = safeCat === "all" ? "#finance" : "#finance-" + safeCat;
        if (location.hash !== hash) {
          history.replaceState(null, "", hash);
        }
      }
    }

    function syncFromHash(announce) {
      var hashMatch = location.hash || "";
      if (hashMatch.indexOf("#finance") === 0) {
        var fromHash = hashMatch.replace(/^#finance-/, "").replace(/^#finance$/, "all");
        var valid = cats.indexOf(fromHash) > -1;
        apply(valid ? fromHash : "all", !valid, announce);
      } else {
        apply("all", false, false);
      }
    }

    chips.forEach(function (chip) {
      chip.addEventListener("click", function () { apply(chip.dataset.cat, true, true); });
    });

    window.addEventListener("hashchange", function () { syncFromHash(true); });
    syncFromHash(false);
  }

  var toggleBtn = document.getElementById("theme-toggle");
  var rootEl = document.documentElement;
  if (toggleBtn && rootEl) {
    var storage = null;
    try { storage = window.localStorage; } catch (_) { storage = null; }

    function setTheme(mode, persist) {
      var dark = mode === "dark";
      if (dark) {
        rootEl.setAttribute("data-theme", "dark");
      } else {
        rootEl.removeAttribute("data-theme");
      }
      toggleBtn.setAttribute("aria-pressed", String(dark));
      var lbl = toggleBtn.querySelector ? toggleBtn.querySelector(".theme-toggle__label") : null;
      if (lbl) lbl.textContent = dark ? "Light" : "Dark";
      if (persist && storage) {
        try { storage.setItem("portfolio_theme", dark ? "dark" : "light"); } catch (_) {}
      }
    }

    var saved = null;
    if (storage) {
      try { saved = storage.getItem("portfolio_theme"); } catch (_) {}
    }
    var prefersDark = typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    setTheme(saved || (prefersDark ? "dark" : "light"), false);

    toggleBtn.addEventListener("click", function () {
      var isDark = rootEl.getAttribute("data-theme") === "dark";
      setTheme(isDark ? "light" : "dark", true);
    });
  }

  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
})();
