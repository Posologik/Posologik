#!/usr/bin/env python3
"""Planning hebdomadaire de Posologik.

Deux commandes :

  python3 scripts/planning.py verifier
      Vérifie questions.json (et flash.json) : ids uniques, ids du planning
      existants, pas de doublon dans la semaine, champs obligatoires, etc.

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
POSO = "Posologie"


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


def est_bonus(q):
    return q.get("yn") is True and isinstance(q.get("ans"), bool)


# ---------------------------------------------------------------- vérification

def verifier(data, flash=None):
    """Renvoie la liste des erreurs (vide si tout va bien)."""
    err = []
    for cle in ("semaine", "lundi", "maj", "jours", "bonus", "questions"):
        if cle not in data:
            err.append(f"clé « {cle} » absente")
    if err:
        return err

    qs = data["questions"]
    par_id = {}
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
        if not any(par_id.get(i, {}).get("c") == ACTU for i in jour):
            err.append(f"jour {n + 1} : aucune actualité")
        for qid in jour:
            if qid not in par_id:
                err.append(f"jour {n + 1} : id inconnu {qid}")
            elif not est_qcm(par_id[qid]):
                err.append(f"jour {n + 1} : {qid} n'est pas un QCM")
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
    return err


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

    def choisir(candidats, nb):
        restants = [q for q in candidats if q["id"] not in pris]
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
                    out.append(q)
                    pris.add(q["id"])
                    themes.add(th)
        if len(out) < nb:
            sys.exit(f"Pas assez de questions disponibles ({len(out)}/{nb}).")
        return [q["id"] for q in out]

    qcm = [q for q in qs if est_qcm(q)]
    actus = choisir([q for q in qcm if q["c"] == ACTU], 14)
    poso = choisir([q for q in qcm if q["c"] == POSO], 7)
    fiches = choisir([q for q in qcm if q["c"] not in (ACTU, POSO) and q["id"].startswith("f")], 7)
    meds = choisir([q for q in qcm if q["c"] not in (ACTU, POSO) and q["id"].startswith("m")], 7)
    bonus = choisir([q for q in qs if est_bonus(q)], 7)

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

    err = verifier(data, flash)
    if err:
        print(f"\n✗ {len(err)} problème(s) :", *err, sep="\n  - ")
        sys.exit(1)
    if a.cmd == "generer" and not a.essai:
        ecrire(QUESTIONS, data)
        print(f"\n✓ questions.json mis à jour pour la semaine du {data['lundi']}.")
    else:
        print("\n✓ JSON valide : ids uniques, planning complet, pas de doublon.")


if __name__ == "__main__":
    main()
