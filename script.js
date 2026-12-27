/* Filter controls for Finance & Business Studies.
   Progressive enhancement: without JS every row remains visible. */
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

  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());
})();
