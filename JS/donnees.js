// Pas de programme par défaut : sans programme, chaque séance est une séance libre
const PROGRAMME_DEFAUT = [];

/* ---------- Outils communs à toutes les pages ---------- */

// Date au format AAAA-MM-JJ (heure locale)
function versTexte(date) {
  const d = new Date(date.getTime());
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

function aujourdhui() {
  return versTexte(new Date());
}

// Texte AAAA-MM-JJ -> Date (à midi, pour éviter les décalages d'heure)
function enDate(texte) {
  return new Date(texte + "T12:00:00");
}

// Date courte : 17/11/26
function dateFr(texte) {
  return enDate(texte).toLocaleDateString("fr-FR", {
    day: "2-digit", month: "2-digit", year: "2-digit"
  });
}

// Nombre arrondi à 1 décimale, avec une virgule : 82,5
function nb(v) {
  return String(Math.round(Number(v) * 10) / 10).replace(".", window.LANGUE === "en" ? "." : ",");
}

// Rend un texte sans danger avant de l'insérer dans du HTML écrit à la main (ex. : un graphique SVG)
function echapperHTML(texte) {
  return String(texte).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

// Crée un élément HTML (le texte est inséré en toute sécurité)
function el(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte) e.textContent = texte;
  return e;
}

// Vibration courte (sur les téléphones qui le permettent)
function vibrer(motif) {
  try { if (navigator.vibrate) navigator.vibrate(motif); } catch (e) {}
}

// Affiche un message dans l'encadré #confirmation pendant 3,5 s
function confirmer(texte) {
  const c = document.getElementById("confirmation");
  vibrer(15);
  if (!c) return toast(texte);
  c.textContent = texte;
  c.hidden = false;
  setTimeout(function () { c.hidden = true; }, 3500);
}

/* ---------- Fenêtres aux couleurs de l'appli (à la place de alert / confirm) ---------- */

// Fenêtre avec un message et des boutons ; renvoie une promesse avec le bouton choisi
function fenetre(texte, boutons) {
  return new Promise(function (resolve) {
    const fond = el("div", "dialogue-fond");
    const boite = el("div", "dialogue");
    boite.setAttribute("role", "alertdialog");
    boite.setAttribute("aria-modal", "true");
    boite.appendChild(el("p", "dialogue-texte", texte));
    const zone = el("div", "dialogue-boutons");
    const avant = document.activeElement;

    function fermer(valeur) {
      document.removeEventListener("keydown", clavier);
      fond.remove();
      if (avant && avant.focus) avant.focus();
      resolve(valeur);
    }
    function clavier(e) {
      if (e.key === "Escape") fermer(false);
    }
    boutons.forEach(function (b) {
      const bouton = el("button", "btn" + (b.classe ? " " + b.classe : ""), b.texte);
      bouton.type = "button";
      bouton.addEventListener("click", function () { fermer(b.valeur); });
      zone.appendChild(bouton);
    });
    boite.appendChild(zone);
    fond.appendChild(boite);
    fond.addEventListener("click", function (e) { if (e.target === fond) fermer(false); });
    document.addEventListener("keydown", clavier);
    document.body.appendChild(fond);
    zone.lastChild.focus();
  });
}

// Remplace alert() : un message avec « OK »
function informer(texte) {
  return fenetre(texte, [{ texte: "OK", valeur: true }]);
}

// Remplace confirm() : renvoie true si on accepte
// options : { ok: "Supprimer", annuler: "Garder", danger: true }
function demander(texte, options) {
  const o = options || {};
  return fenetre(texte, [
    { texte: o.annuler || "Annuler", valeur: false, classe: "secondaire" },
    { texte: o.ok || "OK", valeur: true, classe: o.danger ? "danger" : "" }
  ]);
}

/* ---------- Petit message en bas de l'écran, avec un bouton facultatif ---------- */

let toastActuel = null;
function toast(texte, action, quandAction, duree) {
  if (toastActuel) toastActuel.remove();
  const t = el("div", "toast");
  t.setAttribute("role", "status");
  t.appendChild(el("span", "toast-texte", texte));
  if (action) {
    const b = el("button", "toast-action", action);
    b.type = "button";
    b.addEventListener("click", function () {
      t.remove();
      quandAction();
    });
    t.appendChild(b);
  }
  const barre = el("span", "toast-barre");
  barre.style.animationDuration = (duree || 3500) + "ms";
  t.appendChild(barre);
  document.body.appendChild(t);
  toastActuel = t;
  setTimeout(function () { if (t.isConnected) t.remove(); }, duree || 3500);
}

/* ---------- Supprimer avec « Annuler » pendant 5 secondes ---------- */

// L'élément disparaît tout de suite ; la suppression n'est faite qu'après 5 s (ou si tu quittes la page)
const suppressionsEnAttente = [];
function supprimerAvecAnnulation(texte, element, supprimer, apres) {
  element.hidden = true;
  vibrer(20);
  const tache = { fait: false };
  tache.executer = async function () {
    if (tache.fait) return;
    tache.fait = true;
    clearTimeout(tache.minuteur);
    suppressionsEnAttente.splice(suppressionsEnAttente.indexOf(tache), 1);
    try {
      await supprimer();
      if (apres) await apres();
    } catch (e) {
      element.hidden = false;
      informer("Suppression impossible : " + ((e && e.message) || e));
    }
  };
  tache.minuteur = setTimeout(tache.executer, 5000);
  suppressionsEnAttente.push(tache);
  toast(texte, "Annuler", function () {
    if (tache.fait) return;
    tache.fait = true;
    clearTimeout(tache.minuteur);
    suppressionsEnAttente.splice(suppressionsEnAttente.indexOf(tache), 1);
    element.hidden = false;
    vibrer(10);
  }, 5000);
}

// Avant de quitter la page, les suppressions en attente sont faites tout de suite
function viderSuppressions() {
  return Promise.all(suppressionsEnAttente.slice().map(function (t) { return t.executer(); }));
}
document.addEventListener("visibilitychange", function () {
  if (document.visibilityState === "hidden") viderSuppressions();
});
document.addEventListener("click", function (e) {
  const lien = e.target.closest && e.target.closest("a[href]");
  if (!lien || !suppressionsEnAttente.length || lien.target || lien.getAttribute("href").charAt(0) === "#") return;
  e.preventDefault();
  viderSuppressions().then(function () { location.href = lien.href; });
});

// Vrai si une séance a été commencée sans être enregistrée (brouillon de la page Séances)
async function seanceEnCours() {
  try {
    const r = await client.auth.getSession();
    if (!r.data.session) return false;
    const brut = localStorage.getItem("sportapp:brouillon:" + r.data.session.user.id);
    const b = JSON.parse(brut || "null");
    return !!(b && ((b.blocs && b.blocs.length) || b.notes));
  } catch (e) {
    return false;
  }
}

/* ---------- Connexion ---------- */

// Sans réseau, Supabase ne peut pas rafraîchir la session : on reprend celle gardée sur l'appareil
function sessionHorsLigne() {
  if (navigator.onLine) return null;
  try {
    const cle = Object.keys(localStorage).find(function (k) { return /^sb-.+-auth-token$/.test(k); });
    const s = cle && JSON.parse(localStorage.getItem(cle));
    return s && s.user ? s : null;
  } catch (e) {
    return null;
  }
}

// À appeler au début de chaque page : renvoie l'utilisateur ou redirige vers Connexion.html
async function exigerConnexion() {
  const { data } = await client.auth.getSession();
  if (!data.session) {
    const horsLigne = sessionHorsLigne();
    if (horsLigne) return horsLigne.user;
    window.location.replace("Connexion.html");
    return null;
  }
  await verifierConsentement(data.session.user);
  return data.session.user;
}

/* ---------- Consentement RGPD (données de santé) ---------- */
// Les nouveaux comptes cochent la case à l'inscription. Les comptes créés avant
// l'accepteront à leur prochaine ouverture ; la date est gardée dans le compte comme preuve.
const VERSION_POLITIQUE = "2026-12-01";

async function verifierConsentement(user) {
  const meta = (user && user.user_metadata) || {};
  if (meta.consentement) return;
  if (/Parametres\.html$/.test(location.pathname)) return;   // pour pouvoir exporter ou supprimer son compte
  while (true) {
    const choix = await fenetre(
      "🔒 Tes données, tes choix. SportApp a une politique de confidentialité. Comme ton poids, ta taille " +
      "et ton alimentation sont des données de santé, nous avons besoin de ton accord pour continuer à les utiliser. " +
      "Rien ne change pour toi : elles ne servent qu'à faire fonctionner l'appli, jamais à de la pub.",
      [
        { texte: "Lire la politique", valeur: "lire", classe: "secondaire" },
        { texte: "Refuser", valeur: "refuser", classe: "secondaire" },
        { texte: "J'accepte", valeur: "ok" }
      ]);
    if (choix === "lire") { window.location.href = "Confidentialite.html"; return new Promise(function () {}); }
    if (choix === "refuser") {
      await informer("Sans ton accord, l'appli ne peut pas garder tes données. Tu peux les télécharger puis supprimer ton compte dans Paramètres → Mes données.");
      window.location.href = "Parametres.html#donnees";
      return new Promise(function () {});
    }
    if (choix === "ok") {
      const { error } = await client.auth.updateUser({ data: { consentement: new Date().toISOString(), politique: VERSION_POLITIQUE } });
      if (!error) return;
      await informer("Enregistrement impossible pour le moment, réessaie.");
    }
  }
}

async function deconnexion() {
  await client.auth.signOut();
  // On vide la page : si le navigateur la garde en cache, il n'y a plus rien à voir
  document.body.innerHTML = "";
  window.location.replace("Connexion.html");
}
/* ---------- Profil ---------- */

async function chargerProfil() {
  const { data, error } = await client.from("profils").select("*").maybeSingle();
  if (error) throw error;
  return {
    prenom: (data && data.prenom) || "",
    nom: (data && data.nom) || "",
    naissance: (data && data.naissance) || "",
    poids: data && data.poids !== null ? String(data.poids) : "",
    sexe: (data && data.sexe) || "",
    programme: Array.isArray(data && data.programme) ? data.programme : [],
    taille: data && data.taille ? String(data.taille) : "",
    activite: (data && data.activite) || "modere",
    objectif: (data && data.objectif) || "maintien",
    kcal_perso: (data && data.kcal_perso) || null,
    pseudo: (data && data.pseudo) || "",
    partage_prs: !!(data && data.partage_prs),
    partage_activite: !(data && data.partage_activite === false),
    notif_rappel: !!(data && data.notif_rappel),
    notif_heure: (data && data.notif_heure) || "18:00",
    notif_amis: !(data && data.notif_amis === false),
    notif_reactions: !(data && data.notif_reactions === false),
    notif_abonnes: !(data && data.notif_abonnes === false),
    photo_url: (data && data.photo_url) || "",
    photo_chemin: (data && data.photo_chemin) || ""
  };
}

async function sauverProfil(profil) {
  const { data: { user } } = await client.auth.getUser();
  const { error } = await client.from("profils").upsert({
    user_id: user.id,
    prenom: profil.prenom,
    nom: profil.nom,
    naissance: profil.naissance || null,
    poids: profil.poids === "" ? null : parseFloat(profil.poids),
    sexe: profil.sexe || null,
    taille: parseFloat(profil.taille) > 0 ? parseFloat(profil.taille) : null,
    programme: profil.programme
  });
  if (error) throw error;
}

/* ---------- Nutrition ---------- */

const NIVEAUX_ACTIVITE = {
  sedentaire: { nom: "Sédentaire", detail: "Peu ou pas de sport", facteur: 1.2 },
  leger:      { nom: "Léger",      detail: "1 à 2 séances / semaine", facteur: 1.375 },
  modere:     { nom: "Modéré",     detail: "3 à 4 séances / semaine", facteur: 1.55 },
  actif:      { nom: "Actif",      detail: "5 à 6 séances / semaine", facteur: 1.725 },
  tres_actif: { nom: "Très actif", detail: "Sport tous les jours + travail physique", facteur: 1.9 }
};

const OBJECTIFS = {
  perte:    { nom: "Sèche",     ajust: -0.15, proteinesKg: 2.0 },
  maintien: { nom: "Maintien",  ajust: 0,     proteinesKg: 1.8 },
  prise:    { nom: "Prise",     ajust: 0.10,  proteinesKg: 1.8 }
};

// Âge en années à partir de la date de naissance (AAAA-MM-JJ)
function calculerAge(naissance) {
  const n = enDate(naissance);
  const a = new Date();
  let age = a.getFullYear() - n.getFullYear();
  if (a.getMonth() < n.getMonth() || (a.getMonth() === n.getMonth() && a.getDate() < n.getDate())) age--;
  return age;
}

// Besoins du jour selon le profil (formule de Mifflin-St Jeor).
// Renvoie null s'il manque une info, avec la liste de ce qui manque.
function calculerBesoins(p) {
  const manque = [];
  const poids = parseFloat(p.poids);
  const taille = parseFloat(p.taille);
  const perso = parseInt(p.kcal_perso, 10) > 0 ? parseInt(p.kcal_perso, 10) : 0;
  const objectifPerso = OBJECTIFS[p.objectif] || OBJECTIFS.maintien;

  // Calories choisies à la main : pas besoin du profil complet
  if (perso) {
    const prot = poids > 0 ? Math.round(poids * objectifPerso.proteinesKg) : Math.round(perso * 0.25 / 4);
    const lip = Math.round(perso * 0.25 / 9);
    return {
      manque: [], perso: true, calories: perso, proteines: prot, lipides: lip,
      glucides: Math.max(0, Math.round((perso - prot * 4 - lip * 9) / 4))
    };
  }

  if (!(poids > 0)) manque.push("poids");
  if (!(taille > 0)) manque.push("taille");
  if (!p.naissance) manque.push("date de naissance");
  if (p.sexe !== "homme" && p.sexe !== "femme") manque.push("sexe");
  if (manque.length) return { manque: manque };

  const age = calculerAge(p.naissance);
  const base = 10 * poids + 6.25 * taille - 5 * age + (p.sexe === "homme" ? 5 : -161);
  const niveau = NIVEAUX_ACTIVITE[p.activite] || NIVEAUX_ACTIVITE.modere;
  const objectif = OBJECTIFS[p.objectif] || OBJECTIFS.maintien;
  const entretien = base * niveau.facteur;
  const calories = Math.round(entretien * (1 + objectif.ajust) / 10) * 10;

  // Protéines selon le poids, lipides = 25 % des calories, glucides = le reste
  const proteines = Math.round(poids * objectif.proteinesKg);
  const lipides = Math.round(calories * 0.25 / 9);
  const glucides = Math.max(0, Math.round((calories - proteines * 4 - lipides * 9) / 4));

  return {
    manque: [], age: age, base: Math.round(base), entretien: Math.round(entretien),
    calories: calories, proteines: proteines, glucides: glucides, lipides: lipides
  };
}

// kcalPerso : nombre de calories choisi à la main, ou null pour le calcul automatique
async function sauverBesoins(activite, objectif, kcalPerso) {
  const { data: { user } } = await client.auth.getUser();
  const { error } = await client.from("profils").upsert({
    user_id: user.id,
    activite: activite,
    objectif: objectif,
    kcal_perso: kcalPerso || null
  });
  if (error) throw error;
}

async function chargerRepas(date) {
  const { data, error } = await client
    .from("repas").select("*")
    .eq("date", date)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

// Les derniers repas différents, pour les rajouter en un clic
async function chargerRepasRecents() {
  const { data, error } = await client
    .from("repas").select("nom, moment, calories, proteines, glucides, lipides")
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) throw error;
  const vus = new Set();
  return data.filter(function (r) {
    const cle = normaliser(r.nom);
    if (vus.has(cle)) return false;
    vus.add(cle);
    return true;
  }).slice(0, 8);
}

async function ajouterRepas(repas) {
  const { error } = await client.from("repas").insert(repas);
  if (error) throw error;
}

async function supprimerRepas(id) {
  const { error } = await client.from("repas").delete().eq("id", id);
  if (error) throw error;
}

/* ---------- Hydratation ---------- */

// Eau bue un jour donné, en millilitres
async function chargerEau(date) {
  const { data, error } = await client.from("eau").select("ml").eq("date", date).maybeSingle();
  if (error) throw error;
  return data ? data.ml : 0;
}

async function sauverEau(date, ml) {
  const { data: { user } } = await client.auth.getUser();
  const { error } = await client.from("eau").upsert({ user_id: user.id, date: date, ml: ml }, { onConflict: "user_id,date" });
  if (error) throw error;
}

/* ---------- Séances ---------- */

async function chargerSeances() {
  const { data, error } = await client
    .from("seances").select("*")
    .order("date", { ascending: false })
    .order("id", { ascending: false });
  if (error) throw error;
  return data;
}

async function ajouterSeance(seance) {
  const ligne = { date: seance.date, type: seance.type, notes: seance.notes };
  if (seance.echauffement_note) ligne.echauffement_note = seance.echauffement_note;
  const { data, error } = await client.from("seances").insert(ligne).select("id").single();
  if (error) throw error;
  return data.id;
}

async function supprimerSeance(id) {
  const { error } = await client.from("seances").delete().eq("id", id);
  if (error) throw error;
}

/* ---------- Séances enregistrées sans réseau ---------- */

// Une séance et ses séries d'un coup : si les séries échouent, la séance est retirée
async function enregistrerSeanceComplete(donnees, lignes) {
  const id = await ajouterSeance(donnees);
  try {
    await ajouterSeries(id, lignes);
  } catch (e) {
    try { await supprimerSeance(id); } catch (e2) {}
    throw e;
  }
  return id;
}

// Vrai si l'erreur vient d'une absence de réseau (et pas d'un refus de la base)
function estErreurReseau(e) {
  return !navigator.onLine || /fetch|network|load failed|internet/i.test((e && e.message) || String(e));
}

function cleAttente(userId) {
  return "sportapp:attente:" + userId;
}

function seancesEnAttente(userId) {
  try { return JSON.parse(localStorage.getItem(cleAttente(userId)) || "[]"); } catch (e) { return []; }
}

function mettreEnAttente(userId, donnees, lignes) {
  const liste = seancesEnAttente(userId);
  liste.push({ donnees: donnees, lignes: lignes });
  localStorage.setItem(cleAttente(userId), JSON.stringify(liste));
}

// Envoie les séances gardées sur l'appareil ; renvoie le nombre de séances envoyées
let envoiEnCours = false;
async function envoyerSeancesEnAttente() {
  if (envoiEnCours || !navigator.onLine) return 0;
  const { data } = await client.auth.getSession();
  if (!data.session) return 0;
  const userId = data.session.user.id;
  envoiEnCours = true;
  let envoyees = 0;
  try {
    let liste = seancesEnAttente(userId);
    while (liste.length) {
      try {
        await enregistrerSeanceComplete(liste[0].donnees, liste[0].lignes);
        envoyees++;
      } catch (e) {
        if (estErreurReseau(e)) break;   // toujours pas de réseau : on réessaiera plus tard
        console.error("Séance en attente refusée par la base", e);
      }
      liste.shift();
      localStorage.setItem(cleAttente(userId), JSON.stringify(liste));
    }
  } finally {
    envoiEnCours = false;
  }
  if (envoyees) document.dispatchEvent(new CustomEvent("seances-envoyees", { detail: envoyees }));
  return envoyees;
}


/* ---------- Poids ---------- */

async function ajouterPoids(valeur) {
  const { data: { user } } = await client.auth.getUser();
  const { error: e1 } = await client.from("poids").insert({ date: aujourdhui(), valeur: valeur });
  if (e1) throw e1;
  const { error: e2 } = await client.from("profils").upsert({ user_id: user.id, poids: valeur });
  if (e2) throw e2;
}

async function chargerPoids() {
  const { data, error } = await client
    .from("poids").select("date, valeur")
    .order("date", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw error;
  return data;
}

/* ---------- Exercices ---------- */

async function chargerExercices() {
  const { data, error } = await client
    .from("exercices").select("*")
    .order("nom", { ascending: true });
  if (error) throw error;
  return data;
}

// Redimensionne la photo (800 px max) et la convertit en JPEG léger
function preparerPhoto(fichier) {
  return new Promise(function (resolve, reject) {
    const url = URL.createObjectURL(fichier);
    const img = new Image();
    img.onload = function () {
      const echelle = Math.min(1, 800 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * echelle);
      canvas.height = Math.round(img.height * echelle);
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error("Photo illisible"));
      }, "image/jpeg", 0.82);
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      reject(new Error("Format de photo non pris en charge"));
    };
    img.src = url;
  });
}

// exercice : { nom, groupe, lienImage } ; fichierPhoto : un fichier ou null
async function ajouterExercice(exercice, fichierPhoto) {
  let imageUrl = exercice.lienImage || null;
  let chemin = null;

  if (fichierPhoto) {
    const { data: { user } } = await client.auth.getUser();
    const blob = await preparerPhoto(fichierPhoto);
    chemin = user.id + "/" + Date.now() + ".jpg";
    const { error: e1 } = await client.storage
      .from("exercices").upload(chemin, blob, { contentType: "image/jpeg" });
    if (e1) throw e1;
    imageUrl = client.storage.from("exercices").getPublicUrl(chemin).data.publicUrl;
  }

    const { error } = await client.from("exercices").insert({
    nom: exercice.nom,
    groupe: exercice.groupe,
    muscle: exercice.muscle || "Autre",
    image_url: imageUrl,
    image_chemin: chemin
  });

  if (error) {
    // L'exercice n'a pas été créé : on retire la photo envoyée
    if (chemin) await client.storage.from("exercices").remove([chemin]);
    throw error;
  }
}

// Ajoute, change (fichier) ou retire (null) la photo d'un exercice existant
async function changerPhotoExercice(exercice, fichierPhoto) {
  let imageUrl = null, chemin = null;
  if (fichierPhoto) {
    const { data: { user } } = await client.auth.getUser();
    const blob = await preparerPhoto(fichierPhoto);
    chemin = user.id + "/" + Date.now() + ".jpg";
    const { error: e1 } = await client.storage
      .from("exercices").upload(chemin, blob, { contentType: "image/jpeg" });
    if (e1) throw e1;
    imageUrl = client.storage.from("exercices").getPublicUrl(chemin).data.publicUrl;
  }
  const { error } = await client.from("exercices")
    .update({ image_url: imageUrl, image_chemin: chemin }).eq("id", exercice.id);
  if (error) {
    if (chemin) await client.storage.from("exercices").remove([chemin]);
    throw error;
  }
  // L'ancienne photo envoyée depuis l'appareil ne sert plus
  if (exercice.image_chemin) {
    try { await client.storage.from("exercices").remove([exercice.image_chemin]); } catch (e) {}
  }
  exercice.image_url = imageUrl;
  exercice.image_chemin = chemin;
}

async function supprimerExercice(exercice) {
  const { error } = await client.from("exercices").delete().eq("id", exercice.id);
  if (error) throw error;
  if (exercice.image_chemin) {
    await client.storage.from("exercices").remove([exercice.image_chemin]);
  }
}


/* ---------- Séries d'une séance ---------- */

// Les champs de cardio et d'échauffement ne sont envoyés que s'ils sont remplis
// (l'appli marche donc aussi tant que le script SQL « cardio » n'a pas été lancé)
const CHAMPS_SERIE_CARDIO = ["duree_s", "distance_km", "vitesse", "inclinaison", "resistance", "calories"];

function ligneSerie(seanceId, s) {
  const ligne = {
    seance_id: seanceId,
    exercice_id: s.exercice_id,
    numero: s.numero,
    repetitions: s.repetitions || 0,
    charge: s.charge || 0
  };
  CHAMPS_SERIE_CARDIO.forEach(function (k) { if (s[k] > 0) ligne[k] = s[k]; });
  if (s.echauffement) ligne.echauffement = true;
  return ligne;
}

async function ajouterSeries(seanceId, series) {
  if (series.length === 0) return;
  const lignes = series.map(function (s) { return ligneSerie(seanceId, s); });
  // defaultToNull: false → une case absente d'une ligne prend la valeur par défaut de la base
  // (sinon, quand les lignes n'ont pas toutes les mêmes cases, Supabase y met « vide » et
  // « echauffement » est refusé)
  const { error } = await client.from("series").insert(lignes, { defaultToNull: false });
  if (error) throw error;
}

// Séries de plusieurs séances, avec le nom et la photo de chaque exercice
async function chargerSeries(seanceIds) {
  if (seanceIds.length === 0) return [];
  const { data, error } = await client
    .from("series")
    .select("*, exercices(nom, image_url, muscle)")
    .in("seance_id", seanceIds)
    .order("id", { ascending: true });
  if (error) throw error;
  return data;
}

// Une ligne de la base → une série à afficher (nombres)
function serieDepuisLigne(l) {
  const s = { repetitions: l.repetitions, charge: Number(l.charge) };
  CHAMPS_SERIE_CARDIO.forEach(function (k) { if (l[k] !== null && l[k] !== undefined) s[k] = Number(l[k]); });
  return s;
}

// Regroupe les lignes : { idSéance: [ { nom, image_url, echauffement, series: [...] } ] }
// Un même exercice à l'échauffement et dans la séance donne deux groupes
function grouperSeries(lignes) {
  const parSeance = {};
  lignes.forEach(function (l) {
    const liste = parSeance[l.seance_id] || (parSeance[l.seance_id] = []);
    const echauffement = !!l.echauffement;
    let ex = liste.find(function (e) { return e.exercice_id === l.exercice_id && e.echauffement === echauffement; });
    if (!ex) {
      ex = {
        exercice_id: l.exercice_id,
        nom: l.exercices ? l.exercices.nom : "Exercice",
        image_url: l.exercices ? l.exercices.image_url : null,
        muscle: l.exercices ? l.exercices.muscle : "",
        echauffement: echauffement,
        series: []
      };
      liste.push(ex);
    }
    ex.series.push(serieDepuisLigne(l));
  });
  // L'échauffement d'abord
  Object.keys(parSeance).forEach(function (id) {
    parSeance[id].sort(function (a, b) { return (b.echauffement ? 1 : 0) - (a.echauffement ? 1 : 0); });
  });
  return parSeance;
}

// Pour un exercice : ce que tu as fait la dernière fois (indice) et tes records (record).
// Muscu : record = { charge : la plus lourde, e1rm : meilleur 1RM estimé (formule d'Epley) }
// Cardio : record = { duree (s), distance (km), vitesse (km/h moyenne) }
// L'échauffement ne compte pas.
async function chargerInfosExercice(exerciceId) {
  const historique = (await chargerHistoriqueExercice(exerciceId)).filter(function (l) { return !l.echauffement; });
  const record = { charge: 0, e1rm: 0, duree: 0, distance: 0, vitesse: 0 };
  if (historique.length === 0) return { indice: null, record: record };

  // La séance la plus récente (par date, puis par identifiant)
  let derniere = historique[0];
  historique.forEach(function (l) {
    const a = l.seances.date, b = derniere.seances.date;
    if (a > b || (a === b && l.seance_id > derniere.seance_id)) derniere = l;
    const s = serieDepuisLigne(l);
    if (s.charge > record.charge) record.charge = s.charge;
    if (s.charge > 0 && s.charge * (1 + s.repetitions / 30) > record.e1rm) record.e1rm = s.charge * (1 + s.repetitions / 30);
    if (s.duree_s > record.duree) record.duree = s.duree_s;
    if (s.distance_km > record.distance) record.distance = s.distance_km;
    if (s.duree_s > 0 && vitesseMoyenne(s) > record.vitesse) record.vitesse = vitesseMoyenne(s);
  });

  return {
    indice: {
      date: derniere.seances.date,
      series: historique
        .filter(function (l) { return l.seance_id === derniere.seance_id; })
        .sort(function (x, y) { return x.numero - y.numero; })
        .map(serieDepuisLigne)
    },
    record: record
  };
}

/* ---------- Affichage des exercices (partagé par plusieurs pages) ---------- */

// poidsDuCorps : exercice au poids du corps (la charge est alors le lest éventuel)
function texteSerie(s, poidsDuCorps) {
  if (s.duree_s > 0) return texteCardio(s);
  if (poidsDuCorps) {
    return s.charge > 0
      ? s.repetitions + " reps · lesté " + String(s.charge).replace(".", ",") + " kg"
      : s.repetitions + " reps";
  }
  return s.charge > 0
    ? s.repetitions + " × " + String(s.charge).replace(".", ",") + " kg"
    : s.repetitions + " reps";
}

/* ---------- Poids du corps : pompes, tractions, dips… (répétitions, lest en option) ---------- */

const MOTS_POIDS_DU_CORPS = /pompe|push.?up|traction|pull.?up|chin.?up|\bdips?\b|muscle.?up|crunch|releve|sit.?up|gainage|planche|mountain|burpee|abdo|hollow|superman|pistol|squat saute|fente sautee|fentes sautees|jumping|hyperextension|extension lombaire|pont fessier|nordic|handstand|poirier|l.?sit|australian/;
const MOTS_AVEC_MATERIEL = /machine|poulie|assist|haltere|kettlebell|cable|smith|guidee|presse|elastique|disque|barre au front/;

function estPoidsDuCorps(ex) {
  if (!ex || estCardio(ex)) return false;
  const n = normaliser(ex.nom || ex.exercice || "");
  return MOTS_POIDS_DU_CORPS.test(n) && !MOTS_AVEC_MATERIEL.test(n);
}

/* ---------- Cardio : durée, distance, vitesse… au lieu de reps × kg ---------- */

// Un exercice de cardio est rangé dans le muscle « Cardio »
function estCardio(ex) {
  return !!ex && ex.muscle === "Cardio";
}

// Les champs proposés selon la machine (la durée est toujours là)
function champsCardio(nom) {
  const n = normaliser(nom || "");
  if (/tapis|course|marche|running|footing/.test(n)) return ["duree", "distance", "vitesse", "inclinaison", "calories"];
  if (/stepper|corde/.test(n)) return ["duree", "resistance", "calories"];
  if (/velo|rameur|elliptique|bike|ski/.test(n)) return ["duree", "distance", "resistance", "calories"];
  return ["duree", "distance", "calories"];
}

const CHAMPS_CARDIO = {
  duree:       { libelle: "Durée (min)", pas: 5, mode: "duree" },
  distance:    { libelle: "Distance (km)", pas: 0.5, mode: "decimal" },
  vitesse:     { libelle: "Vitesse (km/h)", pas: 0.5, mode: "decimal" },
  inclinaison: { libelle: "Inclinaison (%)", pas: 1, mode: "decimal" },
  resistance:  { libelle: "Résistance", pas: 1, mode: "decimal" },
  calories:    { libelle: "Calories", pas: 10, mode: "numeric" }
};

function nbFr(v) { return String(Math.round(v * 10) / 10).replace(".", window.LANGUE === "en" ? "." : ","); }

// « 24 min 57 s », « 25 min », « 1 h 05 »
function texteDuree(s) {
  s = Math.round(s || 0);
  if (s >= 3600) {
    const min = Math.round(s / 60);
    return Math.floor(min / 60) + " h " + String(min % 60).padStart(2, "0");
  }
  const min = Math.floor(s / 60), sec = s % 60;
  return sec ? (min ? min + " min " : "") + sec + " s" : min + " min";
}

// Champ « Durée » : « 24,57 » ou « 24:57 » = 24 min 57 s ; « 24,5 » = 24 min 50 s ; « 25 » = 25 min
function dureeEnSecondes(texte) {
  const t = String(texte === undefined || texte === null ? "" : texte).trim().replace(/[’']/g, ":");
  if (!t) return 0;
  const m = t.match(/^(\d+)(?:[.,:](\d{1,2}))?$/);
  if (!m) return Math.round((parseFloat(t.replace(",", ".")) || 0) * 60);
  const sec = m[2] ? (m[2].length === 1 ? Number(m[2]) * 10 : Number(m[2])) : 0;
  // Plus de 59 « secondes » : c'étaient des minutes décimales (24,75 = 24 min 45 s)
  if (sec >= 60) return Math.round(parseFloat(m[1] + "." + m[2]) * 60);
  return Number(m[1]) * 60 + sec;
}

// Secondes → texte du champ (« 24,57 », « 25 », « 24,05 »)
function texteChampDuree(s) {
  s = Math.round(s || 0);
  const min = Math.floor(s / 60), sec = s % 60;
  return sec ? min + "," + String(sec).padStart(2, "0") : String(min);
}

// Vitesse moyenne (km/h) : celle saisie, sinon calculée avec la distance et la durée
function vitesseMoyenne(s) {
  if (s.vitesse > 0) return Number(s.vitesse);
  return s.distance_km > 0 && s.duree_s > 0 ? s.distance_km / (s.duree_s / 3600) : 0;
}

// « 30 min · 5,2 km · 10,4 km/h · 6 % · niv. 8 · 320 kcal »
function texteCardio(s) {
  const morceaux = [texteDuree(s.duree_s)];
  if (s.distance_km > 0) morceaux.push(nbFr(s.distance_km) + " km");
  const v = vitesseMoyenne(s);
  if (v > 0 && (s.vitesse > 0 || s.distance_km > 0)) morceaux.push(nbFr(v) + " km/h");
  if (s.inclinaison > 0) morceaux.push(nbFr(s.inclinaison) + " %");
  if (s.resistance > 0) morceaux.push("niv. " + nbFr(s.resistance));
  if (s.calories > 0) morceaux.push(Math.round(s.calories) + " kcal");
  return morceaux.join(" · ");
}

// Photo de l'exercice ; sinon son dessin (dessins.js) ; sinon son initiale
function creerVignette(ex) {
  const initiale = (ex.nom || "?").charAt(0).toUpperCase();
  function vide() {
    const d = document.createElement("div");
    if (typeof dessinExercice === "function") {
      d.className = "miniature dessin";
      d.innerHTML = dessinExercice(ex.nom, ex.muscle);
      return d;
    }
    d.className = "miniature vide";
    d.textContent = initiale;
    return d;
  }
  if (!ex.image_url) return vide();
  const img = document.createElement("img");
  img.className = "miniature";
  img.src = ex.image_url;
  img.alt = ex.nom;
  img.loading = "lazy";
  img.onerror = function () { img.replaceWith(vide()); };
  return img;
}

// Une ligne : photo, nom de l'exercice et ses séries
function creerLigneExercice(ex) {
  const ligne = document.createElement("div");
  ligne.className = "exo-ligne";
  ligne.appendChild(creerVignette(ex));

  const detail = document.createElement("div");
  detail.className = "exo-detail";

  const nom = document.createElement("div");
  nom.className = "exo-nom-ligne";
  nom.textContent = ex.nom;
  if (ex.echauffement) {
    const badge = document.createElement("span");
    badge.className = "badge-echauffement";
    badge.textContent = "Échauffement";
    nom.appendChild(badge);
  }
  detail.appendChild(nom);

  const puces = document.createElement("div");
  puces.className = "puces";
  ex.series.forEach(function (s) {
    const puce = document.createElement("span");
    puce.className = "puce";
    puce.textContent = texteSerie(s, estPoidsDuCorps(ex));
    puces.appendChild(puce);
  });
  detail.appendChild(puces);

  ligne.appendChild(detail);
  return ligne;
}


/* ---------- Catégories d'exercices ---------- */

const MUSCLES = ["Pecs", "Dos", "Épaules", "Biceps", "Triceps", "Jambes", "Abdos", "Cardio", "Autre"];
const GROUPES_SEANCE = ["Push", "Pull", "Leg", "Cardio", "Autre"];

// Séance proposée par défaut pour chaque muscle (modifiable ensuite)
const GROUPE_PAR_MUSCLE = {
  "Pecs": "Push", "Épaules": "Push", "Triceps": "Push",
  "Dos": "Pull", "Biceps": "Pull",
  "Jambes": "Leg",
  "Cardio": "Cardio",
  "Abdos": "Autre", "Autre": "Autre"
};

// Minuscules sans accents, pour que « epaules » trouve « Épaules »
function normaliser(texte) {
  return String(texte).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

async function modifierExercice(id, champs) {
  const { error } = await client.from("exercices").update(champs).eq("id", id);
  if (error) throw error;
}

/* ---------- Progression d'un exercice ---------- */

// Toutes les séries d'un exercice, avec la date de leur séance
async function chargerHistoriqueExercice(exerciceId) {
  const { data, error } = await client
    .from("series")
    .select("*, seances(date)")
    .eq("exercice_id", exerciceId)
    .order("id", { ascending: true });
  if (error) throw error;
  return data;
}

// L'exercice de la dernière série enregistrée (ou null s'il n'y en a pas)
async function chargerDernierExerciceUtilise() {
  const { data, error } = await client
    .from("series")
    .select("exercice_id")
    .order("id", { ascending: false })
    .limit(1);
  if (error) throw error;
  return data.length ? data[0].exercice_id : null;
}

/* ---------- Types de séance du programme ---------- */

// Vrai si le jour est un jour de repos (quelle que soit la façon dont c'est écrit)
function estRepos(nom) {
  return normaliser(nom || "") === "repos";
}

// Les séances du programme, dans l'ordre (les jours « Repos » et vides sont sautés)
function seancesDuProgramme(programme) {
  return (programme || []).filter(function (s) { return s && String(s).trim() && !estRepos(s); });
}

// Prochaine séance à faire : on suit l'ordre du programme, pas le jour de la semaine.
// On rejoue les séances déjà faites (de la plus ancienne à la plus récente) pour savoir où on en est :
// chaque séance du programme fait avancer le curseur, les séances libres ne comptent pas.
// seances : liste triée de la plus récente à la plus ancienne (comme chargerSeances).
// Renvoie null s'il n'y a pas de programme (séance libre).
function prochaineSeance(programme, seances) {
  const liste = seancesDuProgramme(programme);
  if (!liste.length) return null;
  const cles = liste.map(normaliser);
  let curseur = -1;
  (seances || []).slice(0, 120).reverse().forEach(function (s) {
    const cle = normaliser(s.type || "");
    // La prochaine place de ce type dans le cycle, à partir de la position actuelle
    for (let pas = 1; pas <= cles.length; pas++) {
      const j = (curseur + pas) % cles.length;
      if (cles[j] === cle) {
        curseur = j;
        return;
      }
    }
  });
  return liste[(curseur + 1) % liste.length];
}

// Classe de couleur d'une séance : push, pull, leg, repos, ou autre (texte libre)
function classeSeance(nom) {
  const n = normaliser(nom || "");
  return ["push", "pull", "leg", "repos"].indexOf(n) !== -1 ? n : "autre";
}

/* ---------- Records ---------- */

// Records de chaque exercice, calculés par la base (vue records_exercices)
async function chargerRecords() {
  const { data, error } = await client.from("records_exercices").select("*");
  if (error) throw error;
  return data;
}

/* ---------- PR à 1 répétition (saisis à la main) ---------- */

async function chargerPRs() {
  const { data, error } = await client
    .from("prs").select("*")
    .order("date", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw error;
  return data;
}

async function ajouterPR(pr) {
  const { error } = await client.from("prs").insert(pr);
  if (error) throw error;
}

async function supprimerPR(id) {
  const { error } = await client.from("prs").delete().eq("id", id);
  if (error) throw error;
}

/* ---------- Profil social : pseudo et abonnements ---------- */

// Pseudo (pour être trouvé) et partage de ses PR
async function sauverProfilSocial(pseudo, partage) {
  const { data: { user } } = await client.auth.getUser();
  const { error } = await client.from("profils").upsert({
    user_id: user.id,
    pseudo: pseudo || null,
    partage_prs: partage
  });
  if (error) throw error;
}

async function trouverPseudo(pseudo) {
  const { data, error } = await client.rpc("trouver_pseudo", { p: pseudo });
  if (error) throw error;
  return data && data.length ? data[0] : null;
}

// Les gens que je suis ou qui me suivent : { id, pseudo, prenom, je_suis, me_suit }
async function chargerAbonnements() {
  const { data, error } = await client.rpc("mes_abonnements");
  if (error) throw error;
  return data;
}

// Niveau, badges, abonnés et PR (si visibles) d'un autre utilisateur
async function chargerProfilPublic(id) {
  const { data, error } = await client.rpc("profil_public", { u: id });
  if (error) throw error;
  return data;
}

// Profils à suivre : ceux qui me suivent, les amis de mes amis, les nouveaux inscrits
// { id, pseudo, prenom, photo_url, raison, communs, me_suit, nouveau }
async function chargerSuggestions(nb) {
  const { data, error } = await client.rpc("suggestions_amis", { nb: nb || 12 });
  if (error) throw error;
  return data || [];
}

// Rangée « Suggestions pour toi » (accueil et profil) : bloc = conteneur caché tant qu'il n'y a rien,
// zone = la rangée qui défile. options : { pseudo (pour l'invitation), apresSuivi (rappel après Suivre) }
// Les profils écartés avec ✕ ne reviennent plus (gardé sur l'appareil).
async function afficherSuggestionsAmis(bloc, zone, options) {
  options = options || {};
  let gens, user;
  try {
    user = (await client.auth.getUser()).data.user;
    gens = await chargerSuggestions(15);
  } catch (e) { return; }   // fonction SQL pas encore créée : on n'affiche rien
  const cle = "sportapp:suggestions-masquees:" + user.id;
  function masques() {
    try { return JSON.parse(localStorage.getItem(cle)) || []; } catch (e) { return []; }
  }
  function nom(g) { return g.prenom || (g.pseudo ? "@" + g.pseudo : "Utilisateur"); }

  const ecartes = masques();
  gens = gens.filter(function (g) { return ecartes.indexOf(g.id) < 0; }).slice(0, 10);
  zone.innerHTML = "";

  gens.forEach(function (g) {
    const carte = el("a", "suggestion");
    carte.href = "Profil.html#u=" + g.id;

    const fermer = el("button", "suggestion-fermer", "✕");
    fermer.type = "button";
    fermer.setAttribute("aria-label", "Ne plus suggérer " + nom(g));
    fermer.addEventListener("click", function (e) {
      e.preventDefault();
      const liste = masques();
      liste.push(g.id);
      localStorage.setItem(cle, JSON.stringify(liste.slice(-200)));
      carte.classList.add("partie");
      setTimeout(function () { carte.remove(); }, 250);
    });
    carte.appendChild(fermer);
    carte.appendChild(creerAvatar(g));
    carte.appendChild(el("strong", "suggestion-nom", nom(g)));
    if (g.prenom && g.pseudo) carte.appendChild(el("span", "mut petit suggestion-pseudo", "@" + g.pseudo));
    carte.appendChild(el("span", "suggestion-raison" + (g.me_suit ? " te-suit" : ""), g.raison));

    // Bouton Suivre / Abonné ✓
    let jeSuis = false;
    const b = el("button", "btn petit", "");
    b.type = "button";
    function maj() {
      b.textContent = jeSuis ? "Abonné ✓" : (g.me_suit ? "Suivre en retour" : "Suivre");
      b.classList.toggle("secondaire", jeSuis);
    }
    maj();
    b.addEventListener("click", async function (e) {
      e.preventDefault();
      if (jeSuis && !(await demander("Ne plus suivre " + nom(g) + " ?", { ok: "Ne plus suivre", danger: true }))) return;
      b.disabled = true;
      try {
        if (jeSuis) await nePlusSuivre(g.id);
        else { await suivre(g.id); vibrer(25); }
        jeSuis = !jeSuis;
        maj();
        if (options.apresSuivi) await options.apresSuivi();
      } catch (err) {
        informer(typeof erreurLisible === "function" ? erreurLisible(err) : "Action impossible pour le moment, réessaie.");
      } finally {
        b.disabled = false;
      }
    });
    carte.appendChild(b);
    zone.appendChild(carte);
  });

  // Dernière carte : inviter quelqu'un qui n'est pas encore sur l'appli
  const inviter = el("button", "suggestion inviter");
  inviter.type = "button";
  inviter.appendChild(el("span", "suggestion-icone", "📨"));
  inviter.appendChild(el("strong", "suggestion-nom", "Inviter un ami"));
  inviter.appendChild(el("span", "suggestion-raison", "Envoie-lui le lien de SportApp"));
  inviter.addEventListener("click", function () { inviterAmi(options.pseudo); });
  zone.appendChild(inviter);

  bloc.hidden = false;
  ajouterFlechesDefilement(zone);
}

// Rangée qui défile sur le côté : au doigt sur téléphone, avec des flèches ‹ › sur ordinateur.
// Chaque flèche n'apparaît que s'il reste quelque chose à voir de son côté.
function ajouterFlechesDefilement(zone) {
  let cadre = zone.parentNode;
  if (!cadre.classList.contains("defile-cadre")) {
    cadre = el("div", "defile-cadre");
    zone.parentNode.insertBefore(cadre, zone);
    cadre.appendChild(zone);
    [["gauche", "‹", "Précédents", -1], ["droite", "›", "Suivants", 1]].forEach(function (f) {
      const b = el("button", "defile-fleche " + f[0], f[1]);
      b.type = "button";
      b.setAttribute("aria-label", f[2]);
      b.addEventListener("click", function () {
        zone.scrollBy({ left: f[3] * Math.max(160, zone.clientWidth * 0.8), behavior: "smooth" });
      });
      cadre.appendChild(b);
    });
    zone.addEventListener("scroll", function () { majFleches(cadre, zone); }, { passive: true });
    window.addEventListener("resize", function () { majFleches(cadre, zone); });
  }
  majFleches(cadre, zone);
  setTimeout(function () { majFleches(cadre, zone); }, 400);   // après le chargement des images et polices
}

function majFleches(cadre, zone) {
  const fin = zone.scrollWidth - zone.clientWidth;
  cadre.querySelector(".defile-fleche.gauche").hidden = zone.scrollLeft <= 8;
  cadre.querySelector(".defile-fleche.droite").hidden = zone.scrollLeft >= fin - 8;
}

// Partage le lien de l'appli (menu de partage du téléphone, sinon copie)
async function inviterAmi(pseudo) {
  const lien = location.origin + location.pathname.replace(/HTML\/[^/]*$/, "");
  const texte = "Rejoins-moi sur SportApp pour suivre nos séances !" + (pseudo ? " Mon pseudo : @" + pseudo : "");
  if (navigator.share) {
    try { await navigator.share({ title: "SportApp", text: texte, url: lien }); } catch (e) {}
    return;
  }
  try {
    await navigator.clipboard.writeText(texte + " " + lien);
    informer("Lien copié : colle-le dans un message 📋");
  } catch (e) {
    informer(texte + " " + lien);
  }
}

async function suivre(id) {
  const { error } = await client.from("abonnements").insert({ suivi: id });
  if (error) throw error;
}

/* ---------- Nouveaux abonnés : un petit pop-up « Camille te suit » ---------- */
// Les abonnés déjà vus sont gardés sur l'appareil ; à l'ouverture de l'accueil ou du profil,
// ceux qui ne l'étaient pas encore sont présentés, avec « Suivre en retour ».

function cleAbonnesVus(userId) { return "sportapp:abonnes-vus:" + userId; }

async function verifierNouveauxAbonnes() {
  if (document.querySelector(".dialogue-fond, .visite")) return;   // pas par-dessus une autre fenêtre
  let liens;
  try { liens = await chargerAbonnements(); } catch (e) { return; }
  const { data: { user } } = await client.auth.getUser();
  if (!user) return;
  let vus;
  try { vus = JSON.parse(localStorage.getItem(cleAbonnesVus(user.id)) || "[]"); } catch (e) { vus = []; }
  const abonnes = liens.filter(function (l) { return l.me_suit; });
  const nouveaux = abonnes.filter(function (l) { return vus.indexOf(l.id) === -1; });
  function marquerVus() {
    try { localStorage.setItem(cleAbonnesVus(user.id), JSON.stringify(abonnes.map(function (l) { return l.id; }))); } catch (e) {}
  }
  if (!nouveaux.length) { marquerVus(); return; }

  const nom = function (l) { return l.prenom || (l.pseudo ? "@" + l.pseudo : "Quelqu’un"); };
  const fond = el("div", "dialogue-fond");
  const boite = el("div", "dialogue nouveaux-abonnes");
  boite.setAttribute("role", "dialog");
  boite.setAttribute("aria-modal", "true");
  boite.setAttribute("aria-labelledby", "titre-nouveaux-abonnes");
  boite.appendChild(el("div", "nouveaux-emoji", "👋"));
  const titre = el("h2", "", nouveaux.length === 1
    ? nom(nouveaux[0]) + " te suit !"
    : nouveaux.length + " nouvelles personnes te suivent !");
  titre.id = "titre-nouveaux-abonnes";
  boite.appendChild(titre);
  boite.appendChild(el("p", "mut", "Suis-les en retour pour voir leurs séances dans ton fil et vous comparer au défi du mois."));

  const liste = el("div", "nouveaux-liste");
  nouveaux.slice(0, 6).forEach(function (l) {
    const ligne = el("div", "nouveau-abonne");
    const profil = el("a", "nouveau-profil");
    profil.href = "Profil.html#u=" + l.id;
    profil.appendChild(creerAvatar(l, "mini"));
    const textes = el("span", "nouveau-textes");
    textes.appendChild(el("strong", "", nom(l)));
    if (l.pseudo) textes.appendChild(el("span", "mut", "@" + l.pseudo));
    profil.appendChild(textes);
    profil.addEventListener("click", function () { marquerVus(); fermer(); });
    ligne.appendChild(profil);

    const bouton = el("button", "btn petit" + (l.je_suis ? " secondaire" : ""), l.je_suis ? "✓ Suivi" : "Suivre en retour");
    bouton.type = "button";
    bouton.disabled = !!l.je_suis;
    bouton.addEventListener("click", async function () {
      bouton.disabled = true;
      try {
        await suivre(l.id);
        bouton.textContent = "✓ Suivi";
        bouton.classList.add("secondaire");
        vibrer(20);
      } catch (e) {
        bouton.disabled = false;
        informer("Impossible de suivre pour le moment : " + e.message);
      }
    });
    ligne.appendChild(bouton);
    liste.appendChild(ligne);
  });
  if (nouveaux.length > 6) liste.appendChild(el("p", "mut petit", "… et " + (nouveaux.length - 6) + " autres dans Profil → Abonnés."));
  boite.appendChild(liste);

  const ok = el("button", "btn", "OK");
  ok.type = "button";
  boite.appendChild(ok);
  fond.appendChild(boite);

  function fermer() {
    document.removeEventListener("keydown", clavier);
    fond.remove();
    document.body.classList.remove("sans-defilement");
  }
  function clavier(e) { if (e.key === "Escape") { marquerVus(); fermer(); } }
  ok.addEventListener("click", function () { marquerVus(); fermer(); });
  fond.addEventListener("click", function (e) { if (e.target === fond) { marquerVus(); fermer(); } });
  document.addEventListener("keydown", clavier);
  document.body.appendChild(fond);
  document.body.classList.add("sans-defilement");
  vibrer([30, 40, 30]);
  ok.focus();
}

/* ---------- Notifications : activation et invitation ---------- */

// Clé publique des notifications (la clé privée reste dans la fonction Supabase)
const CLE_PUSH_SPORTAPP = "BONYXDOh1ubMB16Wv_LFtz0jDJ82ET722rEvx-Fkmna9r6DNTa1muuSTDrCa8T8THPKih1SA7vklF4yxpRJJSag";

function octetsPush(base64url) {
  const b64 = (base64url + "===".slice((base64url.length + 3) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b64), function (c) { return c.charCodeAt(0); });
}

function notificationsPossibles() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

// Demande l'autorisation au téléphone, abonne cet appareil et l'enregistre dans la base.
// Renvoie true si c'est activé, false si la personne a refusé.
async function activerNotifications() {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return false;
  const reg = await navigator.serviceWorker.ready;
  const abo = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: octetsPush(CLE_PUSH_SPORTAPP)
  });
  const j = abo.toJSON();
  const { error } = await client.rpc("enregistrer_push", { e: j.endpoint, cle: j.keys.p256dh, secret: j.keys.auth });
  if (error) throw error;
  return true;
}

// Pop-up « 🔔 Active les notifications », au bon moment :
// - pas si c'est déjà activé sur cet appareil, ni si le téléphone les a bloquées ;
// - après « Plus tard », pas avant 14 jours ;
// - sur iPhone sans l'appli installée : on propose d'abord de l'installer.
const CLE_INVITE_NOTIF = "sportapp:invite-notif";

async function proposerNotifications() {
  if (document.querySelector(".dialogue-fond, .visite, .installation-fond, .recap-fond:not([hidden])")) return;
  try {
    const derniere = Number(localStorage.getItem(CLE_INVITE_NOTIF) || 0);
    if (Date.now() - derniere < 14 * 24 * 3600 * 1000) return;
  } catch (e) { return; }

  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const installee = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const iphoneAInstaller = ios && !installee;

  if (!iphoneAInstaller) {
    if (!notificationsPossibles() || Notification.permission === "denied") return;
    if (Notification.permission === "granted") {
      try {
        const reg = await navigator.serviceWorker.ready;
        if (await reg.pushManager.getSubscription()) return;     // déjà activées ici
      } catch (e) { return; }
    }
  }

  function plusTard() {
    try { localStorage.setItem(CLE_INVITE_NOTIF, String(Date.now())); } catch (e) {}
  }

  const fond = el("div", "dialogue-fond");
  const boite = el("div", "dialogue invite-notif");
  boite.setAttribute("role", "dialog");
  boite.setAttribute("aria-modal", "true");
  boite.setAttribute("aria-labelledby", "titre-invite-notif");
  boite.appendChild(el("div", "invite-notif-cloche", "🔔"));
  const titre = el("h2", "", "Ne rate rien de tes potes");
  titre.id = "titre-invite-notif";
  boite.appendChild(titre);
  const liste = el("ul", "invite-notif-liste");
  ["👋 Quand quelqu’un te suit", "🏆 Quand un ami bat un record", "💪 Quand on t’encourage"].forEach(function (t) {
    liste.appendChild(el("li", "", t));
  });
  boite.appendChild(liste);
  boite.appendChild(el("p", "mut petit", iphoneAInstaller
    ? "Sur iPhone, les notifications marchent une fois SportApp installée sur ton écran d’accueil (30 secondes)."
    : "Tu choisis lesquelles dans Paramètres, et tu peux tout couper quand tu veux."));

  const boutons = el("div", "invite-notif-boutons");
  const oui = el("button", "btn", iphoneAInstaller ? "📲 Installer l’appli" : "Activer les notifications");
  oui.type = "button";
  const non = el("button", "btn secondaire", "Plus tard");
  non.type = "button";
  boutons.appendChild(oui);
  boutons.appendChild(non);
  boite.appendChild(boutons);
  fond.appendChild(boite);

  function fermer() {
    document.removeEventListener("keydown", clavier);
    fond.remove();
    document.body.classList.remove("sans-defilement");
  }
  function clavier(e) { if (e.key === "Escape") { plusTard(); fermer(); } }

  non.addEventListener("click", function () { plusTard(); fermer(); });
  oui.addEventListener("click", async function () {
    plusTard();          // quoi qu'il arrive, on ne redemande pas tout de suite
    if (iphoneAInstaller) {
      fermer();
      if (typeof ouvrirGuideInstallation === "function") ouvrirGuideInstallation();
      else location.href = "Parametres.html";
      return;
    }
    oui.disabled = true;
    try {
      const ok = await activerNotifications();
      fermer();
      if (ok) confirmer("🔔 Notifications activées");
      else informer("Pas de souci. Tu pourras les activer plus tard dans Paramètres → Notifications.");
    } catch (e) {
      fermer();
      informer("Activation impossible pour le moment. Réessaie depuis Paramètres → Notifications.");
    }
  });
  document.addEventListener("keydown", clavier);
  document.body.appendChild(fond);
  document.body.classList.add("sans-defilement");
  oui.focus();
}

async function nePlusSuivre(id) {
  const { data: { user } } = await client.auth.getUser();
  const { error } = await client.from("abonnements").delete().eq("suiveur", user.id).eq("suivi", id);
  if (error) throw error;
}

/* ---------- Fil d'activité des amis ---------- */

// Séances et PR récents : les miens et ceux des gens que je suis
async function chargerFil(nb) {
  const { data, error } = await client.rpc("fil_activite", { nb: nb || 40 });
  if (error) throw error;
  return data;
}

// Activité d'une personne (ses séances et PR visibles par moi), du plus récent au plus ancien
async function chargerActivite(id, nb) {
  const { data, error } = await client.rpc("activite_de", { u: id, nb: nb || 30 });
  if (error) throw error;
  return data || [];
}

// Détail d'une séance (exercices et séries) ; null si elle n'est pas visible
async function chargerDetailSeance(id) {
  const { data, error } = await client.rpc("detail_seance", { s_id: Number(id) });
  if (error) throw error;
  return data;
}

// Défi du mois : moi et les gens que je suis (séances et tonnage du mois). decalage 1 = le mois dernier
async function chargerDefiMois(decalage) {
  const { data, error } = await client.rpc("defi_du_mois", { decalage: decalage || 0 });
  if (error) throw error;
  return data;
}

// Met ou retire un 💪 ; renvoie le nouveau nombre de réactions
async function reagir(type, id) {
  const { data, error } = await client.rpc("reagir", { t: type, i: String(id) });
  if (error) throw error;
  return data;
}

async function sauverPartageActivite(partage) {
  const { data: { user } } = await client.auth.getUser();
  const { error } = await client.from("profils").upsert({ user_id: user.id, partage_activite: partage });
  if (error) throw error;
}

// « à l'instant », « il y a 5 min », « il y a 3 h », « hier », « il y a 4 j », sinon la date
function depuis(quand) {
  const s = (Date.now() - new Date(quand).getTime()) / 1000;
  if (window.LANGUE === "en") {
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    if (s < 2 * 86400) return "yesterday";
    if (s < 7 * 86400) return Math.floor(s / 86400) + " d ago";
    return dateFr(versTexte(new Date(quand)));
  }
  if (s < 60) return "à l’instant";
  if (s < 3600) return "il y a " + Math.floor(s / 60) + " min";
  if (s < 86400) return "il y a " + Math.floor(s / 3600) + " h";
  if (s < 2 * 86400) return "hier";
  if (s < 7 * 86400) return "il y a " + Math.floor(s / 86400) + " j";
  return dateFr(versTexte(new Date(quand)));
}

/* ---------- Photo de profil ---------- */

// Avatar rond : la photo si elle existe, sinon l'initiale
function creerAvatar(p, classe) {
  const a = el("div", "avatar" + (classe ? " " + classe : ""));
  if (p && p.photo_url) {
    const img = document.createElement("img");
    img.src = p.photo_url;
    img.alt = "";
    img.loading = "lazy";
    a.appendChild(img);
  } else {
    a.textContent = ((p && (p.prenom || p.pseudo)) || "?").trim().charAt(0).toUpperCase() || "?";
  }
  return a;
}

// Recadre la photo en carré (400 px) et la convertit en JPEG léger
function preparerAvatar(fichier) {
  return new Promise(function (resolve, reject) {
    const url = URL.createObjectURL(fichier);
    const img = new Image();
    img.onload = function () {
      const cote = Math.min(img.width, img.height);
      const taille = Math.min(400, cote);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = taille;
      canvas.getContext("2d").drawImage(img,
        (img.width - cote) / 2, (img.height - cote) / 2, cote, cote, 0, 0, taille, taille);
      URL.revokeObjectURL(url);
      canvas.toBlob(function (blob) {
        if (blob) resolve(blob);
        else reject(new Error("Photo illisible"));
      }, "image/jpeg", 0.85);
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      reject(new Error("Format de photo non pris en charge"));
    };
    img.src = url;
  });
}

// Envoie la nouvelle photo, l'enregistre dans le profil et supprime l'ancienne
async function changerPhoto(fichier, ancienChemin) {
  const { data: { user } } = await client.auth.getUser();
  const blob = await preparerAvatar(fichier);
  const chemin = user.id + "/" + Date.now() + ".jpg";
  const { error: e1 } = await client.storage
    .from("avatars").upload(chemin, blob, { contentType: "image/jpeg" });
  if (e1) throw e1;
  const url = client.storage.from("avatars").getPublicUrl(chemin).data.publicUrl;
  const { error: e2 } = await client.from("profils")
    .upsert({ user_id: user.id, photo_url: url, photo_chemin: chemin });
  if (e2) {
    await client.storage.from("avatars").remove([chemin]);
    throw e2;
  }
  if (ancienChemin) await client.storage.from("avatars").remove([ancienChemin]);
  return { photo_url: url, photo_chemin: chemin };
}

async function supprimerPhoto(chemin) {
  const { data: { user } } = await client.auth.getUser();
  const { error } = await client.from("profils")
    .upsert({ user_id: user.id, photo_url: null, photo_chemin: null });
  if (error) throw error;
  if (chemin) await client.storage.from("avatars").remove([chemin]);
}

/* ---------- XP, niveaux et badges (l'XP est calculée par la base) ---------- */

async function chargerXP() {
  const { data, error } = await client.rpc("mon_xp");
  if (error) throw error;
  return data;
}

async function chargerClassement() {
  const { data, error } = await client.rpc("classement_amis");
  if (error) throw error;
  return data;
}

// XP totale à atteindre pour le niveau n : 0, 200, 500, 900, 1400…
function seuilNiveau(n) {
  return 50 * (n - 1) * (n + 2);
}

const TITRES = [[30, "Légende"], [20, "Élite"], [15, "Athlète"], [10, "Confirmé"], [5, "Régulier"], [1, "Débutant"]];

function niveauDe(xp) {
  let n = 1;
  while (xp >= seuilNiveau(n + 1)) n++;
  const debut = seuilNiveau(n), fin = seuilNiveau(n + 1);
  return {
    niveau: n,
    titre: TITRES.find(function (t) { return n >= t[0]; })[1],
    dans: xp - debut,           // XP gagnée dans le niveau
    total: fin - debut,         // XP du niveau entier
    reste: fin - xp
  };
}

// [icône, nom, description, valeur atteinte, objectif]
function listeBadges(s) {
  const n = niveauDe(s.xp).niveau;
  const podium = s.xp > 0 && s.total >= 3 && s.rang <= 3;
  const premier = s.xp > 0 && s.total >= 2 && s.rang === 1;
  return [
    ["👟", "Premier pas", "Ta première séance validée", s.seances, 1],
    ["💪", "Habitué", "10 séances validées", s.seances, 10],
    ["🏋️", "Acharné", "50 séances validées", s.seances, 50],
    ["💯", "Centenaire", "100 séances validées", s.seances, 100],
    ["🔥", "En feu", "4 semaines d’affilée à 3 séances", s.meilleure_serie, 4],
    ["☄️", "Inarrêtable", "12 semaines d’affilée à 3 séances", s.meilleure_serie, 12],
    ["🏆", "Record battu", "Un PR vérifié", s.prs, 1],
    ["⚡", "Briseur de records", "10 PR vérifiés", s.prs, 10],
    ["🦍", "Club des 100", "Un PR vérifié à 100 kg ou plus", Number(s.max_pr), 100],
    ["🚛", "10 tonnes", "10 000 kg soulevés en une séance", Math.round(Number(s.tonnage_max)), 10000],
    ["🤝", "Pas seul", "Ton premier abonné", s.abonnes, 1],
    ["📣", "Populaire", "10 abonnés", s.abonnes, 10],
    ["⭐", "Niveau 10", "Atteindre le niveau 10", n, 10],
    // Classement parmi tous les utilisateurs de l'app
    ["🥉", "Sur le podium", "Top 3 en XP de tous les utilisateurs", podium ? 1 : 0, 1],
    ["👑", "Le plus expérimenté", "N°1 en XP de tous les utilisateurs", premier ? 1 : 0, 1]
  ];
}

// Regroupe les PR par exercice : meilleur PR, gain par rapport au précédent, historique
function resumerPRs(liste) {
  const parExo = {};
  liste.forEach(function (p) {
    (parExo[p.exercice_id] = parExo[p.exercice_id] || []).push(p);
  });
  return Object.keys(parExo).map(function (id) {
    const historique = parExo[id];            // du plus ancien au plus récent
    let meilleur = null;
    let precedent = null;                     // meilleur PR battu par le record actuel
    historique.forEach(function (p) {
      if (!meilleur || Number(p.charge) >= Number(meilleur.charge)) {
        if (meilleur && Number(p.charge) > Number(meilleur.charge)) precedent = meilleur;
        meilleur = p;
      }
    });
    return {
      exercice_id: historique[0].exercice_id,
      meilleur: meilleur,
      gain: precedent ? Number(meilleur.charge) - Number(precedent.charge) : 0,
      historique: historique
    };
  });
}

/* ---------- Modification d'une séance ---------- */

async function modifierSeance(id, champs) {
  const { error } = await client.from("seances").update(champs).eq("id", id);
  if (error) throw error;
}

// Remplace d'un coup toutes les séries d'une séance (opération unique côté base)
async function remplacerSeries(seanceId, lignes) {
  const { error } = await client.rpc("remplacer_series", {
    p_seance_id: seanceId,
    p_lignes: lignes
  });
  if (error) throw error;
}

/* ---------- Protection du bouton « Retour » ---------- */

// La page reste masquée tant que la connexion n'est pas vérifiée
document.documentElement.style.visibility = "hidden";

async function verifierSession() {
  const { data } = await client.auth.getSession();
  if (!data.session) {
    if (sessionHorsLigne()) { document.documentElement.style.visibility = "visible"; return; }
    window.location.replace("Connexion.html");
  } else {
    document.documentElement.style.visibility = "visible";
  }
}

// Se déclenche aussi quand le navigateur restaure la page depuis son cache (bouton Retour)
window.addEventListener("pageshow", function (e) {
  if (e.persisted) verifierSession();
});

// Si tu te déconnectes depuis un autre onglet, celui-ci est aussi redirigé
client.auth.onAuthStateChange(function (evenement) {
  if (evenement === "SIGNED_OUT") window.location.replace("Connexion.html");
});

verifierSession();
// Dès que le réseau est là, les séances enregistrées hors connexion partent toutes seules
window.addEventListener("online", envoyerSeancesEnAttente);
setTimeout(envoyerSeancesEnAttente, 1500);

