/* Langue de l'appli : français (par défaut) ou anglais.
   - Au premier lancement : la langue du téléphone ; ensuite, le choix fait dans Paramètres (gardé sur l'appareil).
   - En anglais, les textes affichés sont traduits au vol grâce au dictionnaire JS/traductions-en.js :
     phrase entière d'abord, sinon morceaux connus (« Commencer la séance » + « Push »).
   - Les textes des utilisateurs ne sont pas touchés : tout ce qui est dans un élément translate="no",
     un champ de saisie ou une note de séance reste tel quel.
   Charger ce fichier dans <head>, juste après traductions-en.js. */
(function () {
  const CLE = "sportapp:langue";
  let choix = null;
  try { choix = localStorage.getItem(CLE); } catch (e) {}
  const langue = choix === "fr" || choix === "en" ? choix
    : (/^fr\b/i.test(navigator.language || "fr") ? "fr" : "en");

  window.LANGUE = langue;
  document.documentElement.lang = langue;

  window.changerLangue = function (nouvelle) {
    try { localStorage.setItem(CLE, nouvelle); } catch (e) {}
    location.reload();
  };

  window.tr = function (texte) { return texte; };

  // Petits boutons FR | EN (connexion, accueil public, confidentialité) et textes courts marqués data-en
  function brancherBascules() {
    document.querySelectorAll(".bascule-langue [data-langue]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.langue === langue));
      b.addEventListener("click", function () {
        if (b.dataset.langue !== langue) window.changerLangue(b.dataset.langue);
      });
    });
    if (langue === "en") {
      document.querySelectorAll("[data-en]").forEach(function (e) { e.textContent = e.dataset.en; });
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", brancherBascules);
  else brancherBascules();

  if (langue !== "en") return;

  /* ---------- Dates et nombres au format anglais ---------- */
  function locale(l) { return (!l || /^fr/i.test(String(l))) ? "en-GB" : l; }
  const d = Date.prototype;
  ["toLocaleDateString", "toLocaleTimeString", "toLocaleString"].forEach(function (nom) {
    const original = d[nom];
    d[nom] = function (l, o) { return original.call(this, locale(l), o); };
  });
  const n = Number.prototype.toLocaleString;
  Number.prototype.toLocaleString = function (l, o) { return n.call(this, locale(l), o); };
  const Intl0 = Intl.NumberFormat;
  try {
    Intl.NumberFormat = function (l, o) { return new Intl0(locale(l), o); };
    Intl.NumberFormat.prototype = Intl0.prototype;
  } catch (e) {}

  /* ---------- Dictionnaire ---------- */
  const brut = window.TRADUCTIONS_EN || {};
  const exact = new Map();
  function variantes(t) {
    return [t, t.replace(/’/g, "'"), t.replace(/'/g, "’")];
  }
  Object.keys(brut).forEach(function (fr) {
    const cle = fr.replace(/\s+/g, " ").trim();
    variantes(cle).forEach(function (v) { if (!exact.has(v)) exact.set(v, brut[fr]); });
  });
  // Morceaux : du plus long au plus court (3 caractères minimum, pour ne pas toucher aux initiales)
  const morceaux = Array.from(exact.keys()).filter(function (k) { return k.length >= 3; })
    .sort(function (a, b) { return b.length - a.length; });
  function echapper(t) { return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  const L = "A-Za-zÀ-ÖØ-öø-ÿŒœ";
  let motif = null;
  try {
    motif = new RegExp("(^|[^" + L + "])(" + morceaux.map(echapper).join("|") + ")(?=[^" + L + "]|$)", "g");
  } catch (e) {}

  // Phrases avec des parties variables (nombres, prénoms) : [expression régulière, remplacement]
  const motifs = (window.TRADUCTIONS_EN_MOTIFS || []);

  function traduire(texte) {
    if (!texte) return texte;
    let t = texte.replace(/\s+/g, " ").trim();
    if (!t || !/[A-Za-zÀ-ÿ]/.test(t)) return texte;
    if (!exact.has(t) && motifs.length) {
      let change = false;
      motifs.forEach(function (m) {
        m[0].lastIndex = 0;
        if (m[0].test(texte)) {
          m[0].lastIndex = 0;
          texte = texte.replace(m[0], m[1]);
          change = true;
        }
      });
      if (change) t = texte.replace(/\s+/g, " ").trim();
    }
    if (exact.has(t)) {
      const debut = texte.match(/^\s*/)[0], fin = texte.match(/\s*$/)[0];
      return debut + exact.get(t) + fin;
    }
    if (!motif) return texte;
    motif.lastIndex = 0;
    return texte.replace(motif, function (tout, avant, mot) {
      const v = exact.get(mot);
      return v === undefined ? tout : avant + v;
    });
  }
  window.tr = traduire;

  /* ---------- Application à la page ---------- */
  const ATTRIBUTS = ["placeholder", "aria-label", "title", "alt", "label"];
  const IGNORER = "script, style, textarea, code, [translate='no'], .notes-seance, .detail-notes, [contenteditable]";

  function aIgnorer(el) {
    return !el || (el.closest && el.closest(IGNORER));
  }

  function traduireTexte(noeud) {
    const parent = noeud.parentElement;
    if (aIgnorer(parent)) return;
    const v = traduire(noeud.data);
    if (v === noeud.data) return;
    // Une <option> sans value envoie son texte : on fige la valeur française avant de traduire l'affichage
    if (parent && parent.tagName === "OPTION" && !parent.hasAttribute("value")) {
      parent.setAttribute("value", parent.textContent);
    }
    noeud.data = v;
  }

  // Les attributs (placeholder…) d'un champ de saisie se traduisent ; seul translate="no" les protège
  function traduireAttributs(el) {
    if (!el || (el.closest && el.closest("script, style, [translate='no']"))) return;
    ATTRIBUTS.forEach(function (a) {
      const v = el.getAttribute(a);
      if (v) {
        const t = traduire(v);
        if (t !== v) el.setAttribute(a, t);
      }
    });
    if (el.tagName === "INPUT" && (el.type === "button" || el.type === "submit") && el.value) {
      const t = traduire(el.value);
      if (t !== el.value) el.value = t;
    }
  }

  function parcourir(racine) {
    if (!racine) return;
    if (racine.nodeType === 3) return traduireTexte(racine);
    if (racine.nodeType !== 1) return;
    traduireAttributs(racine);
    if (aIgnorer(racine)) return;
    const marcheur = document.createTreeWalker(racine, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (n.nodeType === 1 && aIgnorer(n)) {
          traduireAttributs(n);          // ex. : le placeholder d'une zone de texte
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let n;
    while ((n = marcheur.nextNode())) {
      if (n.nodeType === 3) traduireTexte(n);
      else traduireAttributs(n);
    }
  }

  function traduireTitre() {
    const t = traduire(document.title);
    if (t !== document.title) document.title = t;
  }

  const observateur = new MutationObserver(function (liste) {
    liste.forEach(function (m) {
      if (m.type === "characterData") traduireTexte(m.target);
      else if (m.type === "attributes") traduireAttributs(m.target);
      else m.addedNodes.forEach(parcourir);
    });
  });
  observateur.observe(document.documentElement, {
    childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ATTRIBUTS.concat(["value"])
  });

  function toutTraduire() { parcourir(document.body); traduireTitre(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", toutTraduire);
  else toutTraduire();
  new MutationObserver(traduireTitre).observe(document.querySelector("title") || document.head, { childList: true, characterData: true, subtree: true });

  // Boîtes alert/confirm natives éventuelles
  const alerte0 = window.alert, confirmer0 = window.confirm;
  window.alert = function (m) { return alerte0.call(window, traduire(String(m))); };
  window.confirm = function (m) { return confirmer0.call(window, traduire(String(m))); };
})();
