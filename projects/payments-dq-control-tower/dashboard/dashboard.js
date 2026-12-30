(function () {
  "use strict";
  var D = window.DQ;
  var $ = function (s) { return document.querySelector(s); };
  if (!D) { $("#lede").textContent = "Results are missing. Run python run.py to build dashboard/data.js."; return; }
  var H = D.headline, C = {};
  D.checks.forEach(function (c) { C[c.id] = c; });

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "cls") n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function fmt(n) { return Number(n).toLocaleString("en-US"); }
  function usd(n, dp) { var s = Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: dp || 0, minimumFractionDigits: dp || 0 }); return (n < 0 ? "−$" : "$") + s; }
  function musd(n) { return (n < 0 ? "−$" : "$") + (Math.abs(n) / 1e6).toFixed(2) + "M"; }
  function kusd(n) { return (n < 0 ? "−$" : "$") + Math.round(Math.abs(n) / 1000) + "k"; }
  function pill(t, cls) { return el("span", { cls: "pill " + (cls || t), text: t }); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function topVendor(c) { return c.by_vendor && c.by_vendor.length ? c.by_vendor[0].vendor + " (" + c.by_vendor[0].share_pct + "%)" : "–"; }

  var li = H.line_items, rev = H.reversals;
  var gross = li.vendor_rule.overstated + Math.abs(li.flex.overstated) + Math.abs(li.unexplained.overstated);

  $("#lede").textContent = "I checked " + fmt(H.feed.rows) + " real payment records worth " + musd(H.feed.amount) +
    ". On " + li.mismatch_pct + "% of trips the line items don't add up to the total charged. The errors run in opposite directions (" +
    musd(li.vendor_rule.overstated) + " too high, " + musd(Math.abs(li.flex.overstated)) + " too low), so a summary built from line items looks almost right while being wrong on a third of trips.";

  var tiles = [
    [(H.feed.rows / 1e6).toFixed(2) + "M", "payment records checked", musd(H.feed.amount) + " charged in January 2025", ""],
    [li.mismatch_pct + "%", "of trips: line items ≠ total", musd(gross) + " of gross error, " + musd(H.naive_report.overstated_vs_trusted) + " net", "bad"],
    [kusd(rev.unpaired.amount), "in refunds with no original sale", fmt(rev.unpaired.rows) + " records held for review", "warn"],
    [musd(H.trusted.amount), "trusted January revenue", "ties to the feed to the cent", "good"]
  ];
  $("#kpis").replaceChildren.apply($("#kpis"), tiles.map(function (t) {
    return el("div", { cls: "kpi " + t[3] }, [el("b", { text: t[0] }), el("span", { text: t[1] }), el("small", { text: t[2] })]);
  }));

  // Diverging bar chart: overstated (right) vs understated (left).
  $("#gap-sub").textContent = fmt(li.mismatch_rows) + " of " + fmt(H.feed.rows) + " trips. Adding up fare, extras, taxes, tip, tolls and surcharges gives a different number from the total charged. Three causes explain all of it.";
  var rows = [
    ["One vendor counts surcharges twice", fmt(li.vendor_rule.rows) + " trips · Creative Mobile Technologies", li.vendor_rule.overstated],
    ["Flex fares aren't itemised", fmt(li.flex.rows) + " trips · surcharges missing from the line items", li.flex.overstated],
    ["Still unexplained", fmt(li.unexplained.rows) + " trips · sent to vendors to investigate", li.unexplained.overstated]
  ];
  var max = Math.max.apply(null, rows.map(function (r) { return Math.abs(r[2]); }));
  var chart = rows.map(function (r) {
    var w = Math.max(Math.abs(r[2]) / max * 50, 1);
    var bar = el("div", { cls: "gapbar " + (r[2] >= 0 ? "over" : "under") });
    bar.style.width = w + "%";
    var val = el("span", { cls: "gapval", text: (r[2] >= 0 ? "+" : "") + musd(r[2]) });
    if (r[2] >= 0) val.style.left = "calc(50% + " + w + "% + 8px)"; else val.style.right = "calc(50% + " + w + "% + 8px)";
    if (w > 36) { val.style.color = "#04201A"; if (r[2] >= 0) val.style.left = "calc(50% + 8px)"; else val.style.right = "calc(50% + 8px)"; }
    return el("div", { cls: "gaprow" }, [
      el("div", { cls: "lbl" }, [el("b", { text: r[0] }), el("span", { text: r[1] })]),
      el("div", { cls: "gaptrack", role: "img", "aria-label": r[0] + ": line items " + (r[2] >= 0 ? "overstate" : "understate") + " the total by " + usd(r[2]) }, [bar, val])
    ]);
  });
  chart.push(el("div", { cls: "gapaxis", "aria-hidden": "true" }, [el("div"), el("div", {}, [el("span", { text: "← line items too low" }), el("span", { text: "line items too high →" })])]));
  $("#gapchart").replaceChildren.apply($("#gapchart"), chart);
  $("#gap-callout").textContent = "Netted together these look like a " + musd(H.naive_report.overstated_vs_trusted) +
    " difference on " + musd(H.feed.amount) + ", easy to wave through. The gross error is " + musd(gross) +
    ". The fix is a definition, not a formula: revenue comes from total_amount, and line items are used only for analysis.";

  var cbd = C["SRC-11"], cash = C["SRC-10"], dropoff = C["SRC-02"];
  var findings = [
    [fmt(li.vendor_rule.rows), "trips where one vendor double-counts surcharges",
      "Creative Mobile Technologies puts the congestion and CBD fees inside \"extra\" and lists them again in their own columns. Its line items overstate revenue by " + musd(li.vendor_rule.overstated) + ".",
      "Agree one field definition with the vendor. Don't rebuild revenue from line items.", "Owner: data BA + vendor"],
    [fmt(C["SRC-09"].rows), "flex-fare trips arrive incomplete",
      C["SRC-09"].rate_pct.toFixed(1) + "% of all records. They come with no passenger count, rate code, congestion or airport fee, so their line items fall " + musd(Math.abs(li.flex.overstated)) + " short of what was charged.",
      "Use total_amount as the charge. Ask the vendors to itemise flex fares.", "Mostly from " + topVendor(C["SRC-09"])],
    [usd(rev.unpaired.amount), "in refunds with no original sale",
      fmt(rev.unpaired.rows) + " negative records don't match any earlier positive charge. The other " + fmt(rev.paired.rows) + " refunds do. Left in, the orphans would wipe " + kusd(Math.abs(rev.unpaired.amount)) + " off January revenue.",
      "Hold them in quarantine and ask the vendors for the original trip.", "Mostly from " + topVendor(C["SRC-13"])],
    [fmt(cbd.rows), "trips charged the congestion fee before it existed",
      "The CBD fee started on 5 January 2025, but " + fmt(cbd.rows) + " earlier trips carry it. There are also " + fmt(cash.rows) + " cash trips with a recorded tip (the dictionary says cash tips aren't captured) and " + fmt(dropoff.rows) + " trips that end before they start.",
      "Raise these with the vendors as rule breaks. Quarantine the impossible timestamps.", "Mostly from " + topVendor(cbd)]
  ];
  $("#findings").replaceChildren.apply($("#findings"), findings.map(function (f) {
    return el("article", { cls: "finding" }, [el("div", { cls: "big", text: f[0] }), el("h3", { text: f[1] }), el("p", { text: f[2] }),
      el("p", { cls: "act", text: "Action: " + f[3] }), el("span", { cls: "own", text: f[4] })]);
  }));

  function box(v, a, b) { return el("div", { cls: "box" }, [el("b", { text: v }), el("span", { text: a }), el("br"), el("span", { text: b })]); }
  $("#flow").replaceChildren(
    box(usd(H.feed.amount), "Feed as published", fmt(H.feed.rows) + " records"), el("div", { cls: "op", text: "=" }),
    box(usd(H.trusted.amount), "Trusted revenue", fmt(H.trusted.rows) + " records"), el("div", { cls: "op", text: "+" }),
    box(usd(H.quarantine.amount), "Quarantine", fmt(H.quarantine.rows) + " records")
  );
  $("#qtn tbody").replaceChildren.apply($("#qtn tbody"), H.quarantine.by_reason.map(function (r) {
    return el("tr", {}, [el("td", { text: cap(r.reason) }), el("td", { cls: "num", text: fmt(r.rows) }), el("td", { cls: "num", text: usd(r.amount, 2) })]);
  }));

  var state = null;
  $("#checks tbody").replaceChildren.apply($("#checks tbody"), D.checks.map(function (c) {
    return el("tr", { tabindex: "0", "data-id": c.id, "aria-selected": "false" }, [
      el("td", { cls: "mono", text: c.id }), el("td", { text: c.title }), el("td", { text: cap(c.layer) }),
      el("td", { cls: "num", text: fmt(c.rows) }),
      el("td", { cls: "num", text: c.layer === "source" || c.layer === "mapping" ? (c.rows && c.rate_pct < 0.01 ? "<0.01" : c.rate_pct.toFixed(2)) + "%" : "–" }),
      el("td", { text: c.by_vendor && c.by_vendor.length ? c.by_vendor[0].vendor : "–" }),
      el("td", {}, [pill(c.status)])
    ]);
  }));
  function show(id, focus) {
    state = state === id ? null : id;
    document.querySelectorAll("#checks tbody tr").forEach(function (r) { r.setAttribute("aria-selected", String(r.dataset.id === state)); });
    var box = $("#detail"), c = C[state];
    if (!c) { box.hidden = true; return; }
    var vend = c.by_vendor && c.by_vendor.length ? c.by_vendor.map(function (v) { return v.vendor + " " + fmt(v.rows) + " (" + v.share_pct + "%)"; }).join("; ") : "–";
    box.replaceChildren(
      el("h3", { text: c.id + " · " + c.title }),
      el("dl", {}, [
        el("dt", { text: "Result" }), el("dd", {}, [pill(c.status), " " + fmt(c.rows) + " records" + (c.threshold_pct ? ", tolerance " + c.threshold_pct + "%" : "")]),
        el("dt", { text: "Dimension" }), el("dd", { text: c.dimension + " · priority " + c.priority }),
        el("dt", { text: "Owner" }), el("dd", { text: c.owner }),
        el("dt", { text: "By vendor" }), el("dd", { text: vend }),
        el("dt", { text: "Amount on these records" }), el("dd", { text: c.rows && (c.layer === "source" || c.layer === "mapping") ? usd(c.amount, 2) : "–" }),
        el("dt", { text: "Sample trip IDs" }), el("dd", { cls: "mono", text: c.sample && c.sample.length ? c.sample.join(", ") : "–" }),
        el("dt", { text: "dbt test" }), el("dd", { cls: "mono", text: c.dbt_test })
      ]),
      el("pre", {}, [el("code", { text: c.sql })])
    );
    box.hidden = false;
    if (focus) box.focus();
  }
  $("#checks tbody").addEventListener("click", function (e) { var tr = e.target.closest("tr"); if (tr) show(tr.dataset.id, true); });
  $("#checks tbody").addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); var tr = e.target.closest("tr"); if (tr) show(tr.dataset.id, true); }
  });
})();
