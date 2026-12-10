(function () {
  "use strict";
  var D = window.DQ_DATA;
  var LAYERS = ["source", "mapping", "transformation", "downstream"];
  var DIMS = ["Completeness", "Validity", "Uniqueness", "Consistency", "Timeliness", "Accuracy"];
  var state = { run: "v1", filter: "all", rule: null };
  var $ = function (sel) { return document.querySelector(sel); };

  if (!D) {
    $("#run-summary").textContent = "Results are missing. Run python dq.py demo to create dashboard/data.js.";
    return;
  }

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
  function pill(text, cls) { return el("span", { cls: "pill " + (cls || text), text: text }); }
  function fmt(n) { return Number(n).toLocaleString("en-US"); }
  function usd(n) { return (n < 0 ? "−$" : "$") + Math.abs(n).toLocaleString("en-US", { maximumFractionDigits: 0 }); }
  function pct(n) { return (n * 100).toFixed(n && n < 0.001 ? 3 : 2) + "%"; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function fill(tbody, rows) { tbody.replaceChildren.apply(tbody, rows); }

  function run() { return D.runs[state.run]; }

  function renderSummary() {
    var r = run(), failing = r.rules.filter(function (x) { return x.status !== "PASS"; });
    $("#run-summary").textContent = r.label + " (" + r.as_of + "): " + failing.length + " of " + r.rules.length +
      " rules not passing. " + fmt(r.row_counts.src_transactions) + " source rows, " + fmt(r.row_counts.tgt_payments) +
      " in target, " + fmt(r.row_counts.qtn_payments) + " quarantined.";
  }

  function renderKpis() {
    var r = run();
    var passing = r.rules.filter(function (x) { return x.status === "PASS"; }).length;
    var balanced = r.reconciliation.filter(function (x) { return x.balanced; }).length;
    var gap = r.reconciliation.reduce(function (a, x) { return a + Math.abs(x.usd_diff); }, 0);
    var byId = {}; r.rules.forEach(function (x) { byId[x.id] = x; });
    var missing = byId["TRN-002"].failed_keys + byId["DWN-001"].failed_keys;
    var tiles = [
      [passing + " / " + r.rules.length, "rules passing", passing === r.rules.length ? "good" : passing > r.rules.length / 2 ? "warn" : "bad"],
      [balanced + " / " + r.reconciliation.length, "currencies reconciled", balanced === r.reconciliation.length ? "good" : "bad"],
      [usd(gap), "USD misstated in target", gap < 0.01 ? "good" : "bad"],
      [fmt(missing), "payments missing from target or report", missing === 0 ? "good" : "bad"]
    ];
    fill($("#kpis"), tiles.map(function (t) {
      return el("div", { cls: "kpi " + t[2] }, [el("b", { text: t[0] }), el("span", { text: t[1] })]);
    }));
  }

  function renderLayers() {
    var r = run(), failing = r.rules.filter(function (x) { return x.status !== "PASS"; });
    fill($("#layers"), LAYERS.map(function (layer) {
      var own = failing.filter(function (x) { return x.layer === layer; });
      var started = 0;
      failing.forEach(function (x) { x.origin.forEach(function (o) { if (o.layer === layer && o.rule === x.id) started += 1; }); });
      return el("li", { cls: started ? "hot" : "" }, [
        el("span", { cls: "name", text: layer }),
        el("b", { text: String(started) }),
        el("small", { text: started === 1 ? "problem started here" : "problems started here" }),
        el("br"), el("small", { text: own.length + " of " + r.rules.filter(function (x) { return x.layer === layer; }).length + " rules failing" })
      ]);
    }));
    var traced = failing.filter(function (x) { return x.layer !== "source"; });
    var rows = traced.map(function (x) {
      var chips = x.origin.map(function (o) {
        var label = o.rule === x.id ? cap(o.layer) + " (introduced here)" : cap(o.layer) + " via " + o.rule;
        return el("span", { cls: "chip", text: label + ": " + fmt(o.keys) });
      });
      return el("tr", {}, [el("td", {}, [el("b", { text: x.id + " " }), x.name]), el("td", { cls: "num", text: fmt(x.failed_keys) }), el("td", {}, chips)]);
    });
    if (!rows.length) rows = [el("tr", {}, [el("td", { colspan: "3", text: failing.length ? "Only source rules are failing. They stay open with the source owner, and the fixed pipeline contains them: replays are de-duplicated, unknown merchants land as UNKNOWN, rows that cannot be valued are quarantined, and the report is restated when late rows arrive." : "Every rule passes." })])];
    fill($("#trace tbody"), rows);
  }

  function renderDims() {
    var r = run();
    fill($("#dims"), DIMS.map(function (d) {
      var rules = r.rules.filter(function (x) { return x.dimension === d; });
      var ok = rules.filter(function (x) { return x.status === "PASS"; }).length;
      var share = rules.length ? ok / rules.length : 1;
      var bar = el("div", { cls: "bar", role: "img", "aria-label": d + ": " + ok + " of " + rules.length + " rules passing" }, [el("i", { cls: share < 0.5 ? "low" : "" })]);
      bar.firstChild.style.width = Math.max(share * 100, 2) + "%";
      return el("li", {}, [el("span", { text: d }), bar, el("span", { cls: "num", text: ok + "/" + rules.length })]);
    }));
  }

  function renderRecon() {
    fill($("#recon tbody"), run().reconciliation.map(function (x) {
      var why = x.balanced ? "Balanced" : x.unvalued_rows ? x.unvalued_rows + " rows have no USD value" :
        x.count_diff ? (x.count_diff < 0 ? fmt(-x.count_diff) + " missing" : fmt(x.count_diff) + " extra") + (Math.abs(x.usd_diff) > 0.01 ? ", value off" : "") : "Value off";
      return el("tr", {}, [
        el("td", { cls: "mono", text: x.currency }), el("td", { cls: "num", text: fmt(x.source_count) }),
        el("td", { cls: "num", text: fmt(x.target_count) }), el("td", { cls: "num", text: fmt(x.quarantine_count) }),
        el("td", { cls: "num", text: Math.abs(x.usd_diff) < 0.01 ? "0" : usd(x.usd_diff) }),
        el("td", {}, [pill(why, x.balanced ? "ok" : "break")])
      ]);
    }));
  }

  function renderRules() {
    fill($("#rules tbody"), run().rules.map(function (x) {
      var tr = el("tr", { tabindex: "0", "aria-selected": String(state.rule === x.id), "data-id": x.id }, [
        el("td", { cls: "mono", text: x.id }), el("td", { text: x.name }), el("td", { text: cap(x.layer) }),
        el("td", { text: x.dimension }), el("td", { cls: "num", text: fmt(x.failed_rows) }),
        el("td", { cls: "num", text: pct(x.fail_rate) }), el("td", {}, [pill(x.status)])
      ]);
      return tr;
    }));
    renderDetail(false);
  }

  function renderDetail(focus) {
    var box = $("#detail");
    var x = run().rules.filter(function (r) { return r.id === state.rule; })[0];
    if (!x) { box.hidden = true; return; }
    var origin = x.origin.length ? x.origin.map(function (o) { return o.rule === x.id ? cap(o.layer) + " (introduced here): " + fmt(o.keys) : cap(o.layer) + " via " + o.rule + ": " + fmt(o.keys); }).join("; ") : "Nothing to trace";
    var dl = el("dl", {}, [
      el("dt", { text: "Status" }), el("dd", {}, [pill(x.status), " " + fmt(x.failed_rows) + " of " + fmt(x.population) + " rows (" + pct(x.fail_rate) + "), threshold " + pct(x.threshold)]),
      el("dt", { text: "Severity" }), el("dd", { text: x.severity }),
      el("dt", { text: "Owner" }), el("dd", { text: x.owner }),
      el("dt", { text: "Checks columns" }), el("dd", { text: x.columns.join(", ") }),
      el("dt", { text: "Started in" }), el("dd", { text: origin }),
      el("dt", { text: "Value affected" }), el("dd", { text: x.unvalued_keys ? usd(x.value_at_risk_usd) + " plus " + x.unvalued_keys + " rows that cannot be valued" : usd(x.value_at_risk_usd) }),
      el("dt", { text: "Sample keys" }), el("dd", { cls: "mono", text: x.sample_keys.length ? x.sample_keys.join(", ") : "None" })
    ]);
    box.replaceChildren(el("h3", { text: x.id + " · " + x.name }), dl, el("pre", {}, [el("code", { text: x.sql })]));
    box.hidden = false;
    if (focus) box.focus();
  }

  function renderRegister() {
    var R = D.register, mi = R.mi;
    fill($("#mi"), [
      el("div", {}, [el("b", { text: String(mi.open) }), "open"]),
      el("div", {}, [el("b", { text: String(mi.closed) }), "closed"]),
      el("div", {}, [el("b", { text: mi.avg_tat_days + " days" }), "average TAT"]),
      el("div", {}, [el("b", { text: mi.oldest_open_days + " days" }), "oldest open"]),
      el("div", {}, [el("b", { text: String(mi.open_by_severity.Critical + mi.open_by_severity.High) }), "open critical or high"])
    ]);
    var rows = R.issues.filter(function (i) { return state.filter === "all" || i.status === state.filter; }).map(function (i) {
      return el("tr", {}, [
        el("td", {}, [el("span", { cls: "mono", text: i.issue_id }), el("br"), i.title]),
        el("td", {}, [pill(i.severity)]), el("td", { text: cap(i.origin_layer) }), el("td", { text: i.owner }),
        el("td", {}, [pill(i.status)]),
        el("td", { cls: "num", text: i.status === "Open" ? i.age_days + " d open" : i.tat_days + " d TAT" }),
        el("td", { text: i.closure_evidence })
      ]);
    });
    fill($("#register tbody"), rows);
  }

  function renderMapping() {
    fill($("#mapping tbody"), D.mapping.map(function (m) {
      return el("tr", {}, [el("td", { cls: "mono", text: m.target_column }), el("td", { cls: "mono", text: m.source_columns.split(";").join(", ") }), el("td", { text: m.business_rule })]);
    }));
  }

  function renderRun() { renderSummary(); renderKpis(); renderLayers(); renderDims(); renderRecon(); renderRules(); }

  function press(group, attr, value) {
    document.querySelectorAll(group + " button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute(attr) === value)); });
  }

  document.querySelectorAll(".switch button").forEach(function (b) {
    b.addEventListener("click", function () { state.run = b.dataset.run; press(".switch", "data-run", state.run); renderRun(); });
  });
  document.querySelectorAll(".filters button").forEach(function (b) {
    b.addEventListener("click", function () { state.filter = b.dataset.filter; press(".filters", "data-filter", state.filter); renderRegister(); });
  });
  function pick(tr) {
    if (!tr) return;
    state.rule = state.rule === tr.dataset.id ? null : tr.dataset.id;
    document.querySelectorAll("#rules tbody tr").forEach(function (r) { r.setAttribute("aria-selected", String(r.dataset.id === state.rule)); });
    renderDetail(true);
  }
  $("#rules tbody").addEventListener("click", function (e) { pick(e.target.closest("tr")); });
  $("#rules tbody").addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(e.target.closest("tr")); }
  });

  renderRun(); renderRegister(); renderMapping();
})();
