// Bouton "Envoyer ma commande sur WhatsApp" de la page commande :
// 1) enregistre la commande sur le serveur (référence CH-xxxx, visible dans l'admin)  2) ouvre WhatsApp avec le détail.
(function () {
  var tries = 0;
  (function start() {
    var submit = document.querySelector('form button[type="submit"], form input[type="submit"]');
    if (!submit) { if (++tries < 30) setTimeout(start, 300); return; }   // la page se construit : on attend le formulaire
    if (!document.getElementById("wa-order")) build(submit);
  })();

  function build(submit) {
    var form = submit.form || document.querySelector("form");
    var fr = window.SHOP_LANG === "fr";

    // retrouve les champs du formulaire sans connaître leurs noms exacts
    function field(test) {
      var els = form.querySelectorAll("input, select, textarea");
      for (var i = 0; i < els.length; i++) {
        var e = els[i];
        if (test(e, (e.id + " " + e.name).toLowerCase())) return e;
      }
      return null;
    }
    var f = {
      name: field(function (e, k) { return e.type === "text" && /name|nom/.test(k); }),
      email: field(function (e) { return e.type === "email"; }),
      phone: field(function (e, k) { return e.type === "tel" || /phone|tel/.test(k); }),
      delivery: field(function (e) { return e.tagName === "SELECT"; }),
      address: field(function (e, k) { return /address|adresse/.test(k); }),
      date: field(function (e) { return e.type === "date"; }),
      notes: field(function (e, k) { return e.tagName === "TEXTAREA" && !/address|adresse/.test(k); })
    };
    var val = function (e) { return e ? String(e.value || "").trim() : ""; };

    // le bouton, juste sous "Envoyer ma commande"
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "wa-order";
    btn.textContent = "Send my order on WhatsApp";
    btn.style.cssText = "background:#25D366;color:#fff;box-shadow:0 4px 14px rgba(37,211,102,.35)";
    var hint = document.createElement("p");
    hint.style.cssText = "margin:0;font-size:.85rem;color:#7a6a6e;text-align:center";
    hint.textContent = "No email needed: your order is saved, then WhatsApp opens with the details.";
    var msg = document.createElement("p");
    msg.setAttribute("role", "status");
    msg.style.cssText = "margin:0;font-weight:700;text-align:center";
    submit.insertAdjacentElement("afterend", msg);
    submit.insertAdjacentElement("afterend", hint);
    submit.insertAdjacentElement("afterend", btn);

    function show(text, error) {
      msg.textContent = text;
      msg.style.color = error ? "#9b1c1c" : "#1b5e34";
    }
    var tr = function (s) { return typeof window.t === "function" ? window.t(s) : s; };
    var money = function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " UGX"; };

    // le message WhatsApp : une liste claire (WhatsApp ne sait pas afficher un tableau)
    function whatsappText(ref, cart, body) {
      var P = typeof PRODUCTS !== "undefined" ? PRODUCTS : null;
      var sum = 0, known = true, lines = [];
      cart.forEach(function (l) {
        var p = P && P[l.item];
        var unit = p ? (p.sizes ? p.sizes[l.size] : p.price) : null;
        var name = typeof labelOf === "function" ? labelOf(l.item) : l.item;
        var line = "- " + name + (l.size ? " (" + l.size + ")" : "") + " x" + l.qty;
        if (unit > 0) { line += " : " + money(unit * l.qty); sum += unit * l.qty; } else known = false;
        lines.push(line);
        if (l.colors) lines.push("   " + (fr ? "Couleur : " : "Color: ") + l.colors);
      });
      var out = [(fr ? "Bonjour, voici ma commande " : "Hello, here is my order ") + ref, ""].concat(lines);
      if (known && sum > 0) out.push("", (fr ? "Sous-total : " : "Subtotal: ") + money(sum));
      var dtext = f.delivery && f.delivery.selectedIndex >= 0 ? f.delivery.options[f.delivery.selectedIndex].text : body.delivery;
      out.push("", (fr ? "Retrait / livraison : " : "Pick up / delivery: ") + dtext);
      if (body.address) out.push((fr ? "Adresse : " : "Address: ") + body.address);
      if (body.ready_date) out.push((fr ? "Prête pour le : " : "Ready by: ") + body.ready_date);
      out.push("", (fr ? "Nom : " : "Name: ") + body.name);
      if (body.phone) out.push((fr ? "Téléphone : " : "Phone: ") + body.phone);
      if (body.notes) out.push((fr ? "Notes : " : "Notes: ") + body.notes);
      return out.join("\n");
    }

    btn.addEventListener("click", function () {
      var cart = window.Cart ? window.Cart.read() : [];
      if (!cart.length) return show(tr("Your cart is empty."), true);
      var body = {
        channel: "whatsapp", website: "", lang: fr ? "fr" : "en",
        name: val(f.name), email: val(f.email), phone: val(f.phone), delivery: f.delivery ? f.delivery.value : "",
        address: val(f.address), ready_date: val(f.date), notes: val(f.notes),
        items: cart.map(function (l) { return { item: l.item, size: l.size || "", qty: l.qty, colors: l.colors || "", photo: l.photo || "" }; })
      };
      btn.disabled = true;
      show("…", false);
      fetch("/api/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d || {} }; }); })
        .then(function (r) {
          btn.disabled = false;
          if (!r.ok || !r.d.ok || !r.d.reference) return show(tr(r.d.error || "Something went wrong. Please try again."), true);
          show((fr ? "Commande enregistrée : " : "Order saved: ") + r.d.reference, false);
          var url = "https://wa.me/" + window.SHOP_WHATSAPP + "?text=" + encodeURIComponent(whatsappText(r.d.reference, cart, body));
          if (window.Cart) window.Cart.clear();
          setTimeout(function () { location.href = url; }, 600);
        })
        .catch(function () { btn.disabled = false; show(tr("Network problem. Please check your connection and try again."), true); });
    });
  }
})();