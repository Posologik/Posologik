#!/usr/bin/env python3
"""Règles de délivrance par médicament, d'après Meddispar et la base publique des médicaments (BDPM).

  python3 scripts/delivrance.py             télécharge les listes, affiche ce qui a changé, écrit delivrance.json
  python3 scripts/delivrance.py comparer    affiche ce qui a changé sans rien écrire

Après une mise à jour, lancer python3 scripts/themes.py : les pages listes/ suivent ce fichier.

js/delivre.js fabrique les cas « Je délivre ? » à partir de ce fichier. La clé « cas » de delivrance.json
contient les cas écrits à la main : ils sont gardés tels quels, à relire si leur médicament change.

Meddispar donne les médicaments d'exception (absents de la BDPM) et une seconde lecture des
stupéfiants et assimilés. La BDPM donne toutes les autres conditions, spécialité par spécialité.
"""
import collections
import datetime as dt
import html
import json
import re
import sys
import unicodedata
import urllib.request
from pathlib import Path

SORTIE = Path(__file__).resolve().parent.parent / "delivrance.json"
BDPM = "https://base-donnees-publique.medicaments.gouv.fr/download/file/"
MEDDISPAR = "https://www.meddispar.fr"
LISTES = {"exception": "/Medicaments-d-exception",
          "securisee": "/Substances-veneneuses/Medicaments-stupefiants-et-assimiles"}

SELS = (r"chlorhydrate|bromhydrate|dichlorhydrate|sulfate|hémisulfate|bisulfate|tartrate|bitartrate|phosphate|"
        r"diphosphate|maléate|fumarate|hémifumarate|citrate|acétate|diacétate|succinate|mésilate|bésilate|tosilate|"
        r"ditosilate|esilate|étésilate|malate|lactate|nitrate|bromure|iodure|embonate|pamoate|valérate|furoate|"
        r"propionate|dipropionate|hémitartrate|hydrogénotartrate|gluconate|oxalate|camsilate|trométamol")
QUEUE = (r"(hémi|mono|di|tri|sesqui|penta|tétra|hepta|hémipenta|sesqui)?(hydrat[ée]e?)|anhydre|sodique|disodique|"
         r"potassique|dipotassique|calcique|magnésien|magnésium dihydraté|micronisée?|base")


def lire(url):
    r = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(r, timeout=90) as f:
        b = f.read()
    try:
        return b.decode("utf-8")
    except UnicodeDecodeError:
        return b.decode("cp1252")


def table(nom):
    return [l.split("\t") for l in lire(BDPM + nom).replace("\r", "").split("\n") if l.strip()]


def molecule(s):
    """Nom de la molécule sans son sel : « CHLORHYDRATE DE TRAMADOL » → « tramadol »."""
    s = s.lower().replace("’", "'").strip()
    s = re.sub(rf"\((?:{SELS})[^)]*\)", " ", s)
    s = re.sub(rf"^(?:{SELS})(?: acide)? (?:de |d'|du )", "", s)
    s = re.sub(rf"\b(?:{QUEUE})\b", " ", s)
    s = re.sub(rf"\s\(?(?:{SELS})(?: de| d'| acide)?\)?\s*$", " ", s)
    s = re.sub(r"\s+", " ", s).strip(" ,()")
    return NOMS.get(s, s)


# Noms que la base écrit à l'envers ou abrège.
NOMS = {"diméthyle": "fumarate de diméthyle", "diroximel": "fumarate de diroximel", "tégomil": "fumarate de tégomil",
        "sodium (valproate de": "valproate de sodium", "acide valproïque": "valproate de sodium",
        "valpromide": "valpromide", "soufre (hexafluorure de": "hexafluorure de soufre",
        "désoxyribonucléase": "dornase alfa", "l-carnitine": "lévocarnitine", "somatotropine": "somatropine",
        "bactérie bcg lyophilisé": "BCG intravésical",
        "bcg (bacille de calmette-guérin) vivant, atténué - souche brésilienne moreau": "BCG intravésical",
        "adamts13r q23 natif": "rADAMTS13", "acide risédronique": "risédronate", "risédronate monosodique": "risédronate",
        "énantate de testostérone": "testostérone (énantate)",
        "codéine + érysimum (sommité fleurie d') (extrait fluide de": "codéine + érysimum"}


def meddispar(chemin):
    """{CIP13: (libellé, adresse, logos)}"""
    page, res = lire(MEDDISPAR + chemin), {}
    annonce = int(re.search(r"\((\d+) r[ée]sultats?\)", page)[1])
    for ligne in page.split("<tr")[1:]:
        cip = re.search(r'34009<span class="violet">(\d{7})</span>\s*(\d)', ligne)
        lien = re.search(r'<a title="([^"]*)"\s+href="([^"]*)"\s+class="drug_title"', ligne)
        if cip and lien:
            res["34009" + cip[1] + cip[2]] = (html.unescape(lien[1]), MEDDISPAR + lien[2], set(re.findall(r'alt="([^"]*)"', ligne)))
    if len(res) < annonce * .97:
        sys.exit(f"✗ Meddispar {chemin} : {len(res)} lignes lues sur {annonce}. La page a dû changer, rien n'est écrit.")
    return res


def types(cond, exception, securisee):
    """Types de règles d'une spécialité, à partir de ses conditions BDPM."""
    a = lambda *m: any(x in c for c in cond for x in m)
    t = set()
    if exception:
        t.add("exception")
    if "stupéfiants" in cond:
        t.add("stupefiant")
    if securisee or a("ordonnance sécurisée") or "stupéfiants" in cond:
        t.add("securisee")
    if a("prescription initiale hospitalière"):
        t.add("pih")
    if "prescription hospitalière" in cond:
        t.add("ph")
    if a("prescription initiale réservée", "prescription initiale annuelle réservée", "prescription initiale semestrielle réservée",
         "prescription initiale trimestrielle réservée") and "pih" not in t:
        t.add("pis")
    if a("prescription réservée aux spécialistes", "prescription réservée aux médecins", "prescription réservée à certains") \
            and not t & {"pih", "ph", "pis"}:
        t.add("ps")
    if a("surveillance particulière"):
        t.add("surveillance")
    return t


def construire():
    exc, sec = (meddispar(LISTES[k]) for k in ("exception", "securisee"))
    noms = {r[0]: r[1].strip() for r in table("CIS_bdpm.txt")}
    voie = {r[0]: r[3] for r in table("CIS_bdpm.txt")}
    cond = collections.defaultdict(set)
    for r in table("CIS_CPD_bdpm.txt"):
        cond[r[0]].add(re.sub(r"\s+", " ", r[1].replace("’", "'")).strip())
    compo = collections.defaultdict(dict)
    for r in table("CIS_COMPO_bdpm.txt"):
        compo[r[0]].setdefault(r[7], {}).setdefault(r[6], r[3])
    cips, ville = collections.defaultdict(set), set()
    for r in table("CIS_CIP_bdpm.txt"):
        if r[4] == "Déclaration de commercialisation":
            cips[r[0]].add(r[6].strip())
            if len(r) > 8 and r[8].strip():
                ville.add(r[0])  # prix public et taux de remboursement : vendu en pharmacie de ville
    mol = collections.defaultdict(list)
    for cis, cc in cips.items():
        c = cond[cis]
        if cis not in noms or any("usage HOSPITALIER" in x or "pharmacies à usage intérieur" in x or "usage professionnel" in x for x in c):
            continue  # jamais délivré en ville
        t = types(c, cc & exc.keys(), cc & sec.keys())
        if t & {"pih", "ph", "ps", "pis"} and not t & {"exception", "securisee"} and cis not in ville \
                and (t & {"pih", "ph"} or "intraveineuse" in voie.get(cis, "")):
            continue  # délivré seulement par la pharmacie de l'hôpital
        noyau = sorted({molecule(v.get("FT") or v.get("SA") or "") for v in compo[cis].values()} - {""})
        if not noyau or len(noyau) > 4:
            continue
        lien = next((x[k][1] for x in (exc, sec) for k in sorted(cc) if k in x), "")
        nom = re.sub(r"codéine \+ (érysimum|extrait sec).*", "codéine + érysimum", " + ".join(noyau))
        if re.match("ENTRESTO|SACUBITRIL", noms[cis]):
            nom = "sacubitril + valsartan"  # la base ne déclare qu'un seul principe actif
        # Meddispar et la base publique ne disent pas la même chose sur l'hôpital : à contrôler.
        logos = [exc[k][2] for k in cc if k in exc]
        ecart = bool(logos) and any(("PIH" in l) != ("pih" in t) or ("PH" in l) != ("ph" in t) for l in logos)
        mol[nom].append(dict(ecart=ecart, cis=cis, nom=noms[cis], voie=voie.get(cis, ""), t=t, cond=c, lien=lien))
    return [e for m, sp in sorted(mol.items(), key=lambda x: tri(x[0])) for e in profils(m, sp)]


def tri(s):
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if not unicodedata.combining(c))


def signature(t):
    return tuple(k for k in ("exception", "securisee", "stupefiant", "pih", "ph", "pis", "ps", "surveillance") if k in t)


def profils(m, sp):
    """Une entrée par règle différente : le tacrolimus en gélule et en pommade n'ont pas la même."""
    g = collections.defaultdict(list)
    for x in sp:
        # la surveillance seule ne crée pas une règle de délivrance différente
        g[tuple(k for k in signature(x["t"]) if k != "surveillance")].append(x)
    res = []
    for sig, xs in g.items():
        if not sig and not any("surveillance" in x["t"] for x in xs) and m not in PIEGES:
            continue
        # Un générique isolé à qui il manque la mention exception ou sécurisée : base sans doute en retard.
        # Quand l'écart est moins net, les deux règles sont mises de côté : elles restent dans la liste, sans cas.
        meme = lambda t: {"ps" if k == "pis" else k for k in t}
        doute = sum(x["ecart"] for x in xs) * 2 > len(xs) or bool(sig) and any(
            o and o != sig and meme(o) ^ meme(sig) <= {"exception", "securisee"} and len(xs) < len(ys) * 4 for o, ys in g.items())
        iv = all("intraveineuse" in x["voie"] and not re.search("sous-cutanée|orale", x["voie"]) for x in xs)
        cc = collections.Counter(c for x in xs for c in x["cond"])
        # Durées et fractionnement ne sont gardés que s'ils valent pour toutes les spécialités de la règle.
        cond = {c for c, n in cc.items() if n * 2 >= len(xs) and (n == len(xs) or not re.search("limitée|fractionnée", c))}
        rep = exemple(m, xs)
        if not sig and iv:
            continue
        res.append(dict(m=m, t=[*sig] + (["surveillance"] if any("surveillance" in x["t"] for x in xs) else []),
                        ex=nom_court(rep["nom"]), marques=marques(m, xs), n=len(xs), **details(cond),
                        u=rep["lien"] or f"https://base-donnees-publique.medicaments.gouv.fr/medicament/{rep['cis']}/extrait",
                        **({"doute": 1} if doute else {}),
                        **({"hop": 1} if (iv and "securisee" not in sig) or any("structure d'assistance médicale" in c or "doit être effectuée" in c
                                             or "L.2212-2" in c or "RADIOPHARMA" in c for c in cond) else {})))
    return res


def marque(m, nom):
    mot = re.split(r"[ ,/]", nom)[0]
    return "" if tri(mot)[:5] in tri(m) or len(mot) < 3 else mot.capitalize()


def marques(m, xs):
    c = collections.Counter(b for x in xs if (b := marque(m, x["nom"])))
    return [b for b, _ in c.most_common(4)]


def exemple(m, xs):
    """Spécialité citée dans la question : une marque si possible, avec un lien Meddispar si possible."""
    nb = collections.Counter(marque(m, x["nom"]) for x in xs)
    return min(xs, key=lambda x: (marque(m, x["nom"]) not in CONNUES, not marque(m, x["nom"]), "perfusion" in x["nom"],
                                  "injectable" in x["nom"], -nb[marque(m, x["nom"])], not x["lien"], len(x["nom"]), x["nom"]))


CONNUES = set("""Humira Eylea Prolia Levothyrox Enbrel Lucentis Forsteo Genotonorm Gonal-f Simponi Voltarene Motilium
Subutex Suboxone Durogesic Skenan Augmentin Remicade Remsima Xgeva Sifrol Advil Symbicort Flector Neulasta""".split())


def nom_court(n):
    n = re.sub(r"\s*\([^)]*\)", "", n)
    n = re.sub(r" (pelliculée?s?|sécable|quadrisécable|enrobée?|gastro-résistante?|dispersible)(?=[ ,]|$)", "", n)
    n = re.sub(r"\s+", " ", n).replace("POUR CENT", "%").replace("microlitres", "µl")
    n = re.sub(r",\s*(?=[^\d\s])", ", ", n).split(" + ")[0]
    n = re.sub(r"\b(comprimé|gélule)s\b", r"\1", n).replace("comprimé orodispersibles", "comprimé orodispersible")
    n = re.sub(r"^PERGOVERIS.*?(?=, )", "PERGOVERIS", n)
    if "," in n and not re.search(r"\d", n.split(",")[0]):
        n = n.split(",")[0]
    mots = n.split(" ")
    k = next((i for i, x in enumerate(mots) if re.match(r"\d", x)), len(mots))
    tete = " ".join(x if re.fullmatch(r"(L\.?P\.?|[A-Z]\.)", x) else x.capitalize() for x in mots[:k])
    return (tete + " " + " ".join(mots[k:])).strip().replace("microgrammes", "µg")


SPE = {"ONCOLOGIE MEDICALE": "oncologie", "MEDECINE INTERNE": "médecine interne", "HEMATOLOGIE": "hématologie",
       "PEDIATRIE": "pédiatrie", "HEPATO/GASTRO-ENTEROLOGIE": "hépato-gastro-entérologie", "GERIATRIE": "gériatrie",
       "OBSTETRIQUE": "obstétrique", "GYNECOLOGIE": "gynécologie", "NEPHROLOGIE": "néphrologie",
       "MALADIES METABOLIQUES": "maladies métaboliques", "NEUROPEDIATRIE": "neuropédiatrie", "CANCEROLOGIE": "cancérologie",
       "MEDECINE VASCULAIRE": "médecine vasculaire",
       "DIABETOLOGIE": "diabétologie", "DOULEUR": "médecine de la douleur", "REANIMATION MEDICALE": "réanimation",
       "ANESTHESIE-REANIMATION": "anesthésie-réanimation", "MEDECINE D'URGENCE": "médecine d'urgence",
       "MEDECINE INTENSIVE-REANIMATION": "médecine intensive", "ENDOCRINOLOGIE - DIABETOLOGIE - NUTRITION": "endocrinologie",
       "MEDECINE ET BIOLOGIE DE LA REPRODUCTION - ANDROLOGIE": "médecine de la reproduction", "GENETIQUE MEDICALE": "génétique médicale"}


def details(cond):
    """Résume les conditions officielles : spécialités, durées, renouvellement, documents."""
    d, spe, ren = {}, [], []
    for c in sorted(cond):
        x = re.search(r"prescription (?:initiale annuelle )?réservée aux (?:spécialistes et services|médecins compétents en|spécialistes en|médecins compétents) ([A-ZÉ/ '\-]+)$", c)
        if x:
            spe.append(x[1].strip())
        x = re.search(r"renouvellement de la prescription réservé aux (?:spécialistes en|médecins compétents en) (.+)$", c)
        if x:
            ren.append(x[1])
        x = re.search(r"prescription limitée à (.+)$", c)
        if x:
            d["duree"] = x[1]
        x = re.search(r"délivrance fractionnée de (\d+) jours", c)
        if x:
            d["frac"] = int(x[1])
        x = re.search(r"prescription initiale hospitalière (annuelle|semestrielle|trimestrielle)|prescription initiale (annuelle|semestrielle|trimestrielle) réservée", c)
        if x:
            d["valide"] = {"annuelle": 12, "semestrielle": 6, "trimestrielle": 3}[x[1] or x[2]]
    joli = lambda l: sorted({SPE.get(x, x.lower()) for x in l}, key=tri)
    a = lambda m: any(m in c for c in cond)
    if spe:
        d["spe"] = joli(spe)
    if ren:
        d["ren"] = joli(ren)
    if a("renouvellement non restreint"):
        d["rl"] = 1
    if a("CSAPA"):
        d["csapa"] = 1
    if a("capacité de gérontologie"):
        d["geronto"] = 1
    if a("de sexe féminin") or a("femmes en âge de procréer"):
        d["femme"] = 1
    docs = [t for m, t in (("attestation", "l’attestation d’information signée"), ("accord de soins", "l’accord de soins signé"),
                           ("carnet de suivi", "le carnet de suivi"), ("carnet patient", "le carnet patient"), ("neutrophiles", "la numération des neutrophiles datée"),
                           ("déficit en DPD", "le résultat du dépistage du déficit en DPD")) if a(m)]
    if docs:
        d["docs"] = docs
    return d


# Médicaments sans condition particulière, proches d'un médicament qui en a une : la bonne réponse est « oui ».
# Le script vérifie à chaque passage qu'ils n'ont toujours aucune condition.
PIEGES = """gabapentine|zopiclone|métoclopramide|dompéridone|alprazolam|bromazépam|oxazépam|lorazépam|diazépam|prazépam
|lormétazépam|clobazam|hydroxyzine|buspirone|escitalopram|sertraline|paroxétine|venlafaxine|duloxétine|mirtazapine
|amitriptyline|miansérine|quétiapine|olanzapine|rispéridone|aripiprazole|lamotrigine|lévétiracétam|lacosamide
|apixaban|rivaroxaban|dabigatran étexilate|clopidogrel|ticagrélor|warfarine|fluindione|énoxaparine|ramipril|amlodipine
|valsartan|sacubitril + valsartan|aténolol|nébivolol|furosémide|spironolactone|atorvastatine|rosuvastatine|ézétimibe
|metformine|sitagliptine|gliclazide|dapagliflozine|empagliflozine|insuline glargine|lévothyroxine|méthotrexate
|prednisolone|prednisone|kétoprofène|ibuprofène|naproxène|diclofénac|célécoxib|néfopam|colchicine|allopurinol
|montélukast|budésonide + formotérol|amoxicilline|acide clavulanique + amoxicilline|azithromycine|pristinamycine
|valaciclovir|zolmitriptan|élétriptan|baclofène|thiocolchicoside|risédronate|acide alendronique|raloxifène
|finastéride|tamsulosine|solifénacine|lercanidipine|oméprazole|ésoméprazole|desloratadine|ropinirole
|pramipexole|lithium|tamoxifène|anastrozole|létrozole|bicalutamide""".replace("\n", "").split("|")


def cle(e):
    return e["m"] + " / " + "+".join(k for k in e["t"] if k != "surveillance")


def comparer(avant, apres):
    a, b = {cle(e): e for e in avant}, {cle(e): e for e in apres}
    champs = ("spe", "ren", "rl", "duree", "frac", "valide", "docs", "doute")
    lignes = [f"+ {k}  (ex. {b[k]['ex']})" for k in b if k not in a] + [f"- {k}  (ex. {a[k]['ex']})" for k in a if k not in b]
    for k in b:
        if k in a:
            lignes += [f"~ {k} : {c} {a[k].get(c, 'aucun')} → {b[k].get(c, 'aucun')}" for c in champs if a[k].get(c) != b[k].get(c)]
    return lignes


if __name__ == "__main__":
    neuf = construire()
    vieux = json.loads(SORTIE.read_text(encoding="utf-8")) if SORTIE.exists() else {"date": "aucune", "l": [], "cas": []}
    if vieux["l"] and len(neuf) < len(vieux["l"]) * .9:
        sys.exit(f"✗ {len(neuf)} règles au lieu de {len(vieux['l'])} : lecture douteuse, rien n'est écrit.")
    ch = comparer(vieux["l"], neuf)
    print(f"{len(neuf)} règles, {len(ch)} changement(s) depuis {vieux['date']}.")
    if vieux["l"]:
        print("\n".join(ch))
    if "comparer" not in sys.argv:
        SORTIE.write_text(json.dumps({"date": dt.date.today().isoformat(), "cas": vieux.get("cas", []), "l": neuf}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
