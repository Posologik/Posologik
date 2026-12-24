#!/usr/bin/env python3
"""Planning hebdomadaire de Posologik.

Deux commandes :

  python3 scripts/planning.py verifier
      Vérifie questions.json (et flash.json) : ids uniques, ids du planning
      existants, pas de doublon dans la semaine, champs obligatoires, et les
      critères de la tâche « questions de la semaine » (voir CRITÈRES ci-dessous).
      Les erreurs bloquent (code de sortie 1), les avertissements non.

  python3 scripts/planning.py generer 2026-12-21
      Remplace la semaine de questions.json par celle qui commence au lundi
      donné, puis lance la vérification. Ne modifie rien si la vérification
      échoue. Ajouter --essai pour afficher le planning sans écrire le fichier.

Règles du planning (mêmes que les semaines précédentes) :
  - chaque jour : 2 actualités + 1 posologie + 1 fiche (f) + 1 fiche médicament (m) ;
  - 7 questions bonus « délivrable sans ordonnance ? » (yn), une par jour ;
  - on prend d'abord les questions jamais programmées, puis celles programmées
    le plus anciennement (champ "prog") ;
  - aucun id ne revient deux fois dans la semaine ;
  - on évite de répéter un même thème dans la semaine quand c'est possible.
Le tirage est déterministe : le même lundi donne toujours le même planning.

CRITÈRES vérifiés (repris de la tâche programmée « questions de la semaine ») :
  erreurs
  - 7 jours de 5 questions, exactement 2 actualités et 3 fiches par jour,
    35 ids uniques ; 7 bonus oui/non, au moins 3 « oui » et 3 « non » ;
  - au plus 4 questions res:true programmées pour la première fois parmi les 21 fiches ;
  - « prog » contient le lundi pour chaque question programmée, et seulement elles ;
  - QCM programmés : exactement 4 propositions ;
  - actualités : org ANSM ou HAS, date « d » valide, titre « t » ;
  - lien « u » seulement en https:// ;
  - la bonne réponse est la plus longue dans 40 % des QCM au plus (25 % au hasard) ;
  - ids : a… = actualité, b… = bonus oui/non, pas deux questions au texte identique.
  avertissements
  - actualités de la semaine plus vieilles que 60 jours, ou déjà programmées ;
  - semaine sans mélange ANSM / HAS ;
  - question qui parle de posologie sans c:"Posologie" ;
  - bonne réponse nettement plus longue que les autres propositions.
  restent à vérifier à la main : médicaments commercialisés en France,
  exactitude des faits, bonne réponse en premier, question équivalente
  formulée autrement.
"""
import argparse
import datetime as dt
import json
import random
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
QUESTIONS = RACINE / "questions.json"
FLASH = RACINE / "flash.json"

MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet",
        "août", "septembre", "octobre", "novembre", "décembre"]
ACTU = "Actualité"
ORGS = {"ANSM", "HAS"}
ACTU_MAX_JOURS = 60
POSO = "Posologie"
# La longueur ne doit pas trahir la bonne réponse : seuils du contrôle d'équilibre
ECART_RATIO, ECART_CARACTERES = 1.25, 10
PART_LONGUE_MAX = 0.40


# ---------------------------------------------------------------- utilitaires

def charger(chemin):
    with open(chemin, encoding="utf-8") as f:
        return json.load(f)


def ecrire(chemin, data):
    # Même format que le fichier existant : indentation 1, accents en clair,
    # pas de retour à la ligne final.
    with open(chemin, "w", encoding="utf-8") as f:
        f.write(json.dumps(data, indent=1, ensure_ascii=False))


def jour_fr(d):
    return "1er" if d.day == 1 else str(d.day)


def libelle_semaine(lundi):
    dim = lundi + dt.timedelta(days=6)
    if lundi.year != dim.year:
        debut = f"{jour_fr(lundi)} {MOIS[lundi.month - 1]} {lundi.year}"
    elif lundi.month != dim.month:
        debut = f"{jour_fr(lundi)} {MOIS[lundi.month - 1]}"
    else:
        debut = jour_fr(lundi)
    fin = f"{jour_fr(dim)} {MOIS[dim.month - 1]} {dim.year}"
    return f"du lundi {debut} au dimanche {fin}"


def est_qcm(q):
    return isinstance(q.get("o"), list) and len(q["o"]) >= 2


def est_qcm4(q):
    return isinstance(q.get("o"), list) and len(q["o"]) == 4


def ecart_longueur(q):
    """Longueurs de la bonne réponse et de la plus longue des mauvaises."""
    return len(q["o"][0]), max(len(o) for o in q["o"][1:])


def trop_longue(q):
    bonne, autre = ecart_longueur(q)
    return bonne > autre * ECART_RATIO and bonne - autre > ECART_CARACTERES


def est_bonus(q):
    return q.get("yn") is True and isinstance(q.get("ans"), bool)


# ---------------------------------------------------------------- vérification

def verifier(data, flash=None):
    """Renvoie (erreurs, avertissements)."""
    err, avert = [], []
    for cle in ("semaine", "lundi", "maj", "jours", "bonus", "questions"):
        if cle not in data:
            err.append(f"clé « {cle} » absente")
    if err:
        return err, avert

    qs = data["questions"]
    par_id, textes = {}, {}
    for i, q in enumerate(qs):
        qid = q.get("id")
        if not qid:
            err.append(f"question n°{i} sans id")
            continue
        if qid in par_id:
            err.append(f"id en double dans questions : {qid}")
        par_id[qid] = q
        for champ in ("c", "q", "w", "s"):
            if not q.get(champ):
                err.append(f"{qid} : champ « {champ} » manquant")
        if not (est_qcm(q) or est_bonus(q)):
            err.append(f"{qid} : ni réponses « o » ni bonus oui/non (yn + ans)")
        prog = q.get("prog", [])
        if not isinstance(prog, list) or len(set(prog)) != len(prog):
            err.append(f"{qid} : « prog » invalide ou avec doublons")
        if q.get("u") and not str(q["u"]).startswith("https://"):
            err.append(f"{qid} : lien « u » qui ne commence pas par https://")
        if qid.startswith("a") and q.get("c") != ACTU:
            err.append(f"{qid} : id en a… mais c n'est pas « {ACTU} »")
        if qid.startswith("b") and not est_bonus(q):
            err.append(f"{qid} : id en b… mais pas une question oui/non")
        if q.get("c") == ACTU:
            if q.get("org") not in ORGS:
                err.append(f"{qid} : actualité sans org ANSM ou HAS")
            if not q.get("t"):
                err.append(f"{qid} : actualité sans titre « t »")
            try:
                dt.date.fromisoformat(q.get("d", ""))
            except (TypeError, ValueError):
                err.append(f"{qid} : actualité sans date « d » valide")
        texte = " ".join(str(q.get("q", "")).lower().split())
        if texte in textes:
            err.append(f"{qid} : même texte que {textes[texte]}")
        textes.setdefault(texte, qid)
        if (q.get("c") not in (POSO, ACTU) and not q.get("yn")
                and "posologie" in f"{q.get('q', '')} {q.get('th', '')}".lower()):
            avert.append(f"{qid} : parle de posologie mais c = « {q.get('c')} »")

    # Équilibre des propositions : la bonne réponse ne doit pas se repérer à sa longueur
    qcm = [q for q in qs if est_qcm(q)] + [x for x in (flash or {}).get("items", []) if est_qcm(x)]
    for q in qcm:
        if trop_longue(q):
            bonne, autre = ecart_longueur(q)
            avert.append(f"{q.get('id')} : bonne réponse trop longue ({bonne} caractères contre {autre} au plus)")
    longues = sum(bonne > autre for bonne, autre in map(ecart_longueur, qcm))
    if qcm and longues / len(qcm) > PART_LONGUE_MAX:
        err.append(f"la bonne réponse est la plus longue dans {longues / len(qcm):.0%} des QCM "
                   f"({PART_LONGUE_MAX:.0%} au plus)")

    # Lundi et libellé de la semaine
    try:
        lundi = dt.date.fromisoformat(data["lundi"])
        if lundi.weekday() != 0:
            err.append(f"lundi {data['lundi']} n'est pas un lundi")
        elif data["semaine"] != libelle_semaine(lundi):
            err.append(f"semaine « {data['semaine']} » ≠ « {libelle_semaine(lundi)} »")
    except ValueError:
        err.append(f"lundi invalide : {data['lundi']!r}")
        lundi = None

    # Planning
    jours, bonus = data["jours"], data["bonus"]
    if len(jours) != 7:
        err.append(f"{len(jours)} jours au lieu de 7")
    if len(bonus) != 7:
        err.append(f"{len(bonus)} bonus au lieu de 7")
    vus = {}
    for n, jour in enumerate(jours):
        if len(jour) != 5:
            err.append(f"jour {n + 1} : {len(jour)} questions au lieu de 5")
        nb_actus = sum(par_id.get(i, {}).get("c") == ACTU for i in jour)
        if nb_actus != 2:
            err.append(f"jour {n + 1} : {nb_actus} actualité(s) au lieu de 2")
        for qid in jour:
            if qid not in par_id:
                err.append(f"jour {n + 1} : id inconnu {qid}")
            elif not est_qcm4(par_id[qid]):
                err.append(f"jour {n + 1} : {qid} n'a pas exactement 4 propositions")
            if qid in vus:
                err.append(f"{qid} programmé deux fois (jours {vus[qid]} et {n + 1})")
            vus[qid] = n + 1
    for n, qid in enumerate(bonus):
        if qid not in par_id:
            err.append(f"bonus {n + 1} : id inconnu {qid}")
        elif not est_bonus(par_id[qid]):
            err.append(f"bonus {n + 1} : {qid} n'est pas une question oui/non")
        if qid in vus:
            err.append(f"{qid} programmé deux fois dans la semaine")
        vus[qid] = f"bonus {n + 1}"
    reponses = [par_id[i]["ans"] for i in bonus if i in par_id and est_bonus(par_id[i])]
    if reponses and min(reponses.count(True), reponses.count(False)) < 3:
        err.append(f"bonus déséquilibrés : {reponses.count(True)} oui / {reponses.count(False)} non")

    fiches = [par_id[i] for j in jours for i in j if i in par_id and par_id[i].get("c") != ACTU]
    actus = [par_id[i] for j in jours for i in j if i in par_id and par_id[i].get("c") == ACTU]
    nouvelles_res = [q["id"] for q in fiches
                     if q.get("res") and [p for p in q.get("prog", []) if p != data["lundi"]] == []]
    if len(nouvelles_res) > 4:
        err.append(f"{len(nouvelles_res)} questions res:true programmées pour la 1re fois "
                   f"(4 au plus) : {', '.join(nouvelles_res)}")
    if lundi and actus:
        if len({q.get("org") for q in actus}) < 2:
            avert.append("actualités de la semaine sans mélange ANSM / HAS")
        for q in actus:
            try:
                age = (lundi - dt.date.fromisoformat(q.get("d", ""))).days
            except (TypeError, ValueError):
                continue
            if age > ACTU_MAX_JOURS:
                avert.append(f"{q['id']} : actualité vieille de {age} jours ({q['d']})")
            if [p for p in q.get("prog", []) if p < data["lundi"]]:
                avert.append(f"{q['id']} : actualité déjà programmée une semaine précédente")

    # Cohérence du champ prog avec la semaine en cours
    if lundi:
        semaine = set(vus)
        marques = {q["id"] for q in qs if data["lundi"] in q.get("prog", [])}
        for qid in sorted(semaine - marques):
            err.append(f"{qid} est au planning mais n'a pas {data['lundi']} dans « prog »")
        for qid in sorted(marques - semaine):
            err.append(f"{qid} a {data['lundi']} dans « prog » mais n'est pas au planning")

    # flash.json : ses ids ne doivent pas écraser une question
    if flash:
        for x in flash.get("items", []):
            if x.get("id") in par_id:
                err.append(f"flash.json : l'id {x['id']} existe déjà dans questions.json")
            if not est_qcm(x):
                err.append(f"flash.json : {x.get('id')} sans réponses « o »")
    return err, avert


# ---------------------------------------------------------------- génération

def generer(data, lundi):
    iso = lundi.isoformat()
    rnd = random.Random(iso)
    qs = data["questions"]

    # Rejouer la génération pour un même lundi doit donner le même résultat.
    for q in qs:
        if iso in q.get("prog", []):
            q["prog"].remove(iso)
            if not q["prog"]:
                del q["prog"]

    def derniere(q):
        # "" = jamais programmée, sinon date de la dernière programmation.
        prog = [p for p in q.get("prog", []) if p < iso]
        return max(prog) if prog else ""

    pris, themes = set(), set()

    nouvelles_res = []

    def nouvelle_res(q):
        return q.get("res") and not [p for p in q.get("prog", []) if p < iso]

    def choisir(candidats, nb):
        restants = [q for q in candidats if q["id"] not in pris
                    and not (nouvelle_res(q) and len(nouvelles_res) >= 4)]
        rnd.shuffle(restants)
        out = []
        # Par ancienneté (jamais programmées d'abord, puis les plus anciennes) ;
        # dans chaque palier, thèmes pas encore vus cette semaine d'abord.
        for palier in sorted({derniere(q) for q in restants}):
            groupe = [q for q in restants if derniere(q) == palier]
            for varie in (True, False):
                for q in groupe:
                    if len(out) == nb:
                        break
                    th = q.get("th") or q["c"]
                    if q["id"] in pris or (varie and th in themes):
                        continue
                    if nouvelle_res(q) and q["c"] != ACTU and not q.get("yn"):
                        if len(nouvelles_res) >= 4:
                            continue
                        nouvelles_res.append(q["id"])
                    out.append(q)
                    pris.add(q["id"])
                    themes.add(th)
        if len(out) < nb:
            sys.exit(f"Pas assez de questions disponibles ({len(out)}/{nb}).")
        return [q["id"] for q in out]

    qcm = [q for q in qs if est_qcm4(q)]
    actus = choisir([q for q in qcm if q["c"] == ACTU], 14)
    poso = choisir([q for q in qcm if q["c"] == POSO], 7)
    fiches = choisir([q for q in qcm if q["c"] not in (ACTU, POSO) and q["id"].startswith("f")], 7)
    meds = choisir([q for q in qcm if q["c"] not in (ACTU, POSO) and q["id"].startswith("m")], 7)
    oui = rnd.random() < 0.5
    bonus = (choisir([q for q in qs if est_bonus(q) and q["ans"] is oui], 4)
             + choisir([q for q in qs if est_bonus(q) and q["ans"] is not oui], 3))
    rnd.shuffle(bonus)

    jours = [[actus[2 * j], actus[2 * j + 1], poso[j], fiches[j], meds[j]] for j in range(7)]

    par_id = {q["id"]: q for q in qs}
    for qid in pris:
        par_id[qid].setdefault("prog", []).append(iso)

    data["semaine"] = libelle_semaine(lundi)
    data["lundi"] = iso
    data["maj"] = dt.date.today().isoformat()
    data["jours"] = jours
    data["bonus"] = bonus
    return data


def resume(data):
    par_id = {q["id"]: q for q in data["questions"]}
    jours = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]
    lignes = [f"Semaine {data['semaine']} (lundi {data['lundi']})"]
    for nom, jour, b in zip(jours, data["jours"], data["bonus"]):
        lignes.append(f"  {nom:9} {' '.join(f'{i:5}' for i in jour)}  bonus {b}")
    semaine = [i for j in data["jours"] for i in j] + data["bonus"]
    reprises = [i for i in semaine if len(par_id[i].get("prog", [])) > 1]
    if reprises:
        lignes.append(f"  Déjà programmées une semaine précédente : {', '.join(reprises)}")
    return "\n".join(lignes)


# ---------------------------------------------------------------- CLI

def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = p.add_subparsers(dest="cmd", required=True)
    sp.add_parser("verifier", help="vérifier questions.json et flash.json")
    g = sp.add_parser("generer", help="générer la semaine qui commence au lundi donné")
    g.add_argument("lundi", type=dt.date.fromisoformat, help="date du lundi, AAAA-MM-JJ")
    g.add_argument("--essai", action="store_true", help="afficher sans écrire le fichier")
    a = p.parse_args()

    data = charger(QUESTIONS)
    flash = charger(FLASH) if FLASH.exists() else None

    if a.cmd == "generer":
        if a.lundi.weekday() != 0:
            sys.exit(f"{a.lundi} n'est pas un lundi.")
        data = generer(data, a.lundi)
        print(resume(data))

    err, avert = verifier(data, flash)
    if a.cmd == "verifier":
        import themes  # même dossier
        avert += [f"{f} ne suit plus questions.json : lancer python3 scripts/themes.py" for f in themes.a_refaire()]
    if avert:
        print(f"\n⚠ {len(avert)} avertissement(s) :", *avert, sep="\n  - ")
    if err:
        print(f"\n✗ {len(err)} problème(s) :", *err, sep="\n  - ")
        sys.exit(1)
    if a.cmd == "generer" and not a.essai:
        ecrire(QUESTIONS, data)
        print(f"\n✓ questions.json mis à jour pour la semaine du {data['lundi']}.")
    else:
        print("\n✓ JSON valide : critères de la semaine respectés.")


if __name__ == "__main__":
    main()
