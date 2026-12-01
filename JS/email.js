/* Vérification des adresses e-mail à l'inscription.
   Refuse : les extensions qui n'existent pas ou qui sont des fautes de frappe (.col, .con, .cm…),
   les fautes sur les messageries connues (gmial.com, hotmail.fr…) et les adresses jetables (yopmail…).
   verifierEmail(adresse) → { erreur: "" ou message, suggestion: "" ou adresse corrigée }
   La même règle est appliquée par la base (SQL « emails ») : impossible de la contourner. */

(function () {
  // Extensions acceptées (les plus courantes en France et ailleurs)
  const EXTENSIONS = new Set((
    "com net org info biz edu gov int eu io me app dev pro email online xyz tech site cloud fit art studio club live " +
    "fr be ch lu mc ad de es it pt nl uk ie at pl se no dk fi is gr cz sk ro hu bg hr si ee lv lt cy mt " +
    "ca us mx br ar cl pe uy jp kr cn hk tw sg in au nz za il tr ru ua " +
    "ma dz tn sn ci cm ml bf ne tg bj ga cg cd mg mu re gp mq gf yt pf nc pm"
  ).split(" "));
  // .cm et .ne existent (Cameroun, Niger), mais pas pour les grandes messageries : voir FAUTES plus bas

  // Messageries connues : nom → extensions qui existent vraiment
  const MESSAGERIES = {
    gmail: ["com"], googlemail: ["com"],
    hotmail: ["fr", "com", "be", "ch", "co.uk", "it", "es", "de"],
    outlook: ["fr", "com", "be", "es", "it", "de"],
    live: ["fr", "com", "be", "ca"], msn: ["com"],
    yahoo: ["fr", "com", "be", "ca", "co.uk", "es", "it", "de"],
    icloud: ["com"], me: ["com"], mac: ["com"],
    orange: ["fr"], wanadoo: ["fr"], free: ["fr"], sfr: ["fr"], neuf: ["fr"], bbox: ["fr"],
    laposte: ["net", "fr"], aol: ["com", "fr"], gmx: ["fr", "com", "de", "net"],
    protonmail: ["com", "ch"], proton: ["me"]
  };

  // Adresses jetables (durée de vie de quelques minutes)
  const JETABLES = new Set((
    "yopmail.com yopmail.fr yopmail.net cool.fr.nf jetable.fr.nf nospam.ze.tc nomail.xl.cx mega.zik.dj speed.1s.fr " +
    "courriel.fr.nf moncourrier.fr.nf monemail.fr.nf monmail.fr.nf jetable.org jetable.com " +
    "mailinator.com guerrillamail.com guerrillamail.net guerrillamail.org guerrillamailblock.com sharklasers.com grr.la " +
    "10minutemail.com 10minutemail.net 20minutemail.com temp-mail.org tempmail.com tempmail.net tempmail.dev tempr.email " +
    "throwawaymail.com trashmail.com trashmail.net trashmail.de getnada.com nada.email dispostable.com maildrop.cc " +
    "mailnesia.com mintemail.com fakeinbox.com emailondeck.com mohmal.com tempail.com spamgourmet.com discard.email " +
    "mailcatch.com mytemp.email burnermail.io minuteinbox.com mailpoof.com tmpmail.org tmpmail.net emailfake.com " +
    "crazymailing.com mail.tm inboxkitten.com spambox.us"
  ).split(" "));

  // Distance d'édition (nombre de lettres à changer, ajouter ou enlever)
  function distance(a, b) {
    const d = [];
    for (let i = 0; i <= a.length; i++) d[i] = [i];
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1,
          d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }

  // Sépare « hotmail.co.uk » en nom « hotmail » et extension « co.uk »
  function decouper(domaine) {
    const morceaux = domaine.split(".");
    if (morceaux.length >= 3 && morceaux[morceaux.length - 2] === "co" && morceaux[morceaux.length - 1] === "uk") {
      return { nom: morceaux.slice(0, -2).join("."), ext: "co.uk" };
    }
    return { nom: morceaux.slice(0, -1).join("."), ext: morceaux[morceaux.length - 1] };
  }

  // Extension la plus proche parmi celles d'une messagerie (gmail.con → com)
  function meilleureExtension(ext, possibles) {
    let mieux = possibles[0], d = 99;
    possibles.forEach(function (p) {
      const x = distance(ext, p);
      if (x < d) { d = x; mieux = p; }
    });
    return mieux;
  }

  window.verifierEmail = function (adresse) {
    const email = String(adresse || "").trim().toLowerCase();
    if (!email) return { erreur: "Écris ton adresse e-mail.", suggestion: "" };
    if (!/^[a-z0-9._%+'-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email) || /\.\.|^\.|\.@|@-|-\./.test(email)) {
      return { erreur: "Cette adresse e-mail n’est pas valide (ex. : prenom.nom@gmail.com).", suggestion: "" };
    }
    const at = email.lastIndexOf("@");
    const local = email.slice(0, at);
    const domaine = email.slice(at + 1);
    const parties = decouper(domaine);

    if (JETABLES.has(domaine)) {
      return { erreur: "Les adresses e-mail jetables ne sont pas acceptées : utilise ta vraie adresse.", suggestion: "" };
    }

    // 1. Nom de messagerie connu (gmail.col, hotmail.con…) : extension vérifiée
    const extensions = MESSAGERIES[parties.nom];
    if (extensions) {
      if (extensions.indexOf(parties.ext) >= 0) return { erreur: "", suggestion: "" };
      const ext = meilleureExtension(parties.ext, extensions);
      return {
        erreur: "« @" + domaine + " » n’existe pas : vérifie la fin de ton adresse.",
        suggestion: local + "@" + parties.nom + "." + ext
      };
    }

    // 2. Faute de frappe sur une messagerie connue (gmial.com, hotmial.fr, outlok.fr…)
    let proche = "", meilleur = 99;
    Object.keys(MESSAGERIES).forEach(function (nom) {
      if (nom.length < 5) return;   // trop court pour deviner (me, msn, aol, sfr, free, live…)
      const d = distance(parties.nom, nom);
      if (d < meilleur) { meilleur = d; proche = nom; }
    });
    if (proche && meilleur <= (proche.length >= 6 ? 2 : 1)) {
      const ext = MESSAGERIES[proche].indexOf(parties.ext) >= 0 ? parties.ext : meilleureExtension(parties.ext, MESSAGERIES[proche]);
      return {
        erreur: "« @" + domaine + " » ressemble à une faute de frappe.",
        suggestion: local + "@" + proche + "." + ext
      };
    }

    // 3. Extension inconnue (.col, .con, .frr…)
    const derniere = domaine.slice(domaine.lastIndexOf(".") + 1);
    if (!EXTENSIONS.has(derniere)) {
      let ext = "", d = 99;
      ["com", "fr", "net", "org", "eu", "be", "ch"].forEach(function (p) {
        const x = distance(derniere, p);
        if (x < d) { d = x; ext = p; }
      });
      return {
        erreur: "L’extension « ." + derniere + " » n’est pas acceptée : vérifie la fin de ton adresse (.com, .fr…).",
        suggestion: d <= 1 ? email.slice(0, email.lastIndexOf(".") + 1) + ext : ""
      };
    }
    return { erreur: "", suggestion: "" };
  };
})();
