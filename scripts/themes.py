#!/usr/bin/env python3
"""Pages publiques écrites par script : thèmes, listes de délivrance et sommaire.

  entrainement/<thème>/index.html   l'essentiel et 6 QCM, d'après questions.json
  listes/<liste>/index.html         les listes de délivrance, d'après delivrance.json
  entrainement/index.html           le sommaire de toutes ces pages

  python3 scripts/themes.py             écrit les pages
  python3 scripts/themes.py verifier    signale les pages qui ne suivent plus leurs données

Ajouter un thème : une entrée dans THEMES ici, une dans THEMES de js/app.js,
une dans sitemap.xml et une dans SHELL de sw.js.
"""
import html
import json
import random
import re
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SITE = "https://posologik.fr"

THEMES = [
    dict(
        slug="avk", nom="AVK", sur="les AVK",
        titre="QCM AVK : INR, surdosage et conseils au comptoir",
        desc="AVK au comptoir : INR cible, conduite à tenir en cas de surdosage, oubli, aliments, "
             "interactions. L’essentiel en 5 points et 6 QCM corrigés et sourcés.",
        intro="Warfarine, acénocoumarol, fluindione : les antivitamines K ont une marge thérapeutique "
              "étroite. Voici ce qu’il faut avoir en tête au comptoir, puis 6 questions pour vérifier.",
        cles=[
            "L’INR cible est de 2,5 (zone 2 à 3) dans la plupart des indications.",
            "INR entre 4 et 6 sans saignement : on saute une prise, sans vitamine K, et on contrôle l’INR le lendemain.",
            "Le miconazole est contre-indiqué, y compris en gel buccal. Le millepertuis aussi.",
            "Les aliments riches en vitamine K restent permis : c’est l’irrégularité qui déséquilibre l’INR.",
            "En cas d’oubli, on ne double jamais la dose : on le note dans le carnet de suivi.",
        ],
        qcm=["m108", "m109", "m110", "m115", "m122", "m124"],
    ),
    dict(
        slug="contraception", nom="Contraception", sur="la contraception",
        titre="QCM contraception : oubli de pilule et urgence",
        desc="Oubli de pilule de plus ou de moins de 12 heures, vomissements, contraception d’urgence : "
             "l’essentiel en 5 points et 6 QCM corrigés, d’après la HAS et les RCP.",
        intro="Oubli, vomissement, relais, urgence : ce sont les questions de contraception les plus "
              "fréquentes au comptoir. Voici l’essentiel, puis 6 questions pour vérifier.",
        cles=[
            "Oubli de pilule combinée de moins de 12 heures : on prend le comprimé oublié, la protection est conservée.",
            "Oubli de plus de 12 heures : comprimé oublié tout de suite, suite à l’heure habituelle, et préservatif pendant 7 jours.",
            "Rapport non protégé dans les 5 jours précédant l’oubli : contraception d’urgence.",
            "Vomissements dans les 4 heures après la prise : on reprend un comprimé.",
            "Lévonorgestrel jusqu’à 72 heures, ulipristal et DIU au cuivre jusqu’à 5 jours.",
        ],
        qcm=["f94", "f96", "f97", "f98", "f53", "f129"],
    ),
    dict(
        slug="stupefiants", nom="Stupéfiants", sur="les stupéfiants",
        titre="QCM stupéfiants : ordonnance, délais et délivrance",
        desc="Délivrance des stupéfiants à l’officine : ordonnance sécurisée, 28 jours maximum, délai de 3 jours, "
             "durées de conservation. L’essentiel en 5 points et 6 QCM corrigés.",
        intro="Support, durée, délai de présentation, archivage : la délivrance des stupéfiants obéit à des règles "
              "précises. Voici l’essentiel, puis 6 questions pour vérifier.",
        cles=[
            "Un stupéfiant se prescrit sur ordonnance sécurisée ou numérique, et l’ordonnance n’est jamais renouvelable.",
            "La durée maximale est de 28 jours, réduite à 14 ou 7 jours pour certaines spécialités.",
            "Pour une délivrance en totalité, l’ordonnance est présentée dans les 3 jours. Après, on ne délivre que la durée restante.",
            "Dosage, nombre d’unités par prise, nombre de prises et durée s’écrivent en toutes lettres.",
            "On conserve la copie de l’ordonnance 3 ans et le registre comptable 10 ans.",
        ],
        qcm=["m15", "m16", "m17", "m19", "m21", "m24"],
    ),
    dict(
        slug="ains", nom="AINS", sur="les AINS et l’aspirine",
        titre="QCM AINS : doses, contre-indications, interactions",
        desc="AINS au comptoir : ibuprofène, kétoprofène, diclofénac en gel. Doses maximales, contre-indications et "
             "interactions : l’essentiel en 5 points et 6 QCM corrigés d’après les RCP.",
        intro="Ibuprofène, kétoprofène, naproxène, diclofénac : les AINS sont très demandés au comptoir, et leurs "
              "risques sont bien connus. Voici l’essentiel, puis 6 questions pour vérifier.",
        cles=[
            "Ibuprofène 200 mg en automédication chez l’adulte : 1 200 mg par jour au maximum, prises espacées d’au moins 6 heures.",
            "Kétoprofène et anticoagulant oral : association déconseillée, à cause du risque hémorragique.",
            "Une réaction allergique à l’aspirine ou à un autre AINS contre-indique le kétoprofène.",
            "Chez la personne âgée : la dose la plus faible, pendant la durée la plus courte.",
            "Gel de kétoprofène : on protège la zone du soleil pendant le traitement et 2 semaines après l’arrêt.",
        ],
        qcm=["f119", "f197", "f198", "f195", "f136", "f208"],
    ),
    dict(
        slug="antibiotiques", nom="Antibiotiques", sur="les antibiotiques",
        titre="QCM antibiotiques : doses, prise et conseils",
        desc="Antibiotiques à l’officine : amoxicilline chez l’enfant, cyclines, quinolones, moment de prise et "
             "interactions. L’essentiel en 5 points et 6 QCM corrigés et sourcés.",
        intro="Dose chez l’enfant, moment de prise, soleil, interactions : chaque antibiotique a ses conseils. "
              "Voici quelques réflexes à avoir au comptoir, puis 6 questions pour vérifier.",
        cles=[
            "Angine à streptocoque de l’enfant : amoxicilline 50 mg/kg/jour en 2 prises pendant 6 jours, 2 g par jour au maximum.",
            "Otite moyenne aiguë purulente de l’enfant : amoxicilline 80 mg/kg/jour en 2 prises, 3 g par jour au maximum.",
            "Doxycycline : au moins 2 heures d’écart avec le fer, le zinc et les antiacides.",
            "Ofloxacine : pas de soleil ni d’UV pendant le traitement et 48 heures après.",
            "Selexid : avec un grand verre d’eau, au milieu d’un repas, sans s’allonger dans les 30 minutes.",
        ],
        qcm=["f49", "f115", "f407", "f412", "f413", "f396"],
    ),
    dict(
        slug="ipp", nom="IPP", sur="les IPP",
        titre="QCM IPP : moment de prise, interactions, risques",
        desc="Oméprazole, ésoméprazole, pantoprazole, lansoprazole : moment de prise, interactions et risques au long "
             "cours des IPP. L’essentiel en 5 points et 6 QCM corrigés d’après les RCP.",
        intro="Oméprazole, ésoméprazole, pantoprazole, lansoprazole, rabéprazole : les IPP se ressemblent, mais les "
              "détails comptent. Voici l’essentiel, puis 6 questions pour vérifier.",
        cles=[
            "Les IPP se prennent avant le repas : une heure avant pour le pantoprazole, au moins 30 minutes avant pour le lansoprazole.",
            "Warfarine et ésoméprazole : on surveille l’INR au début et à l’arrêt.",
            "Au-delà de 3 mois, une hypomagnésémie est possible.",
            "Au long cours, l’absorption de la vitamine B12 peut diminuer.",
            "On arrête l’IPP au moins 5 jours avant un dosage de chromogranine A.",
        ],
        qcm=["f240", "f250", "f246", "f243", "f258", "f254"],
    ),
    dict(
        slug="insulines", nom="Insulines", sur="les insulines",
        titre="QCM insulines : rapides, lentes et conservation",
        desc="Insulines rapides, intermédiaires et lentes : noms, durée d’action, moment d’injection, conservation du "
             "stylo. L’essentiel en 5 points et 6 QCM corrigés et sourcés.",
        intro="NovoRapid, Humalog, Lantus, Toujeo, Tresiba : confondre deux insulines peut être grave. Voici comment "
              "s’y retrouver, puis 6 questions pour vérifier.",
        cles=[
            "Analogues rapides : asparte (NovoRapid, Fiasp), lispro (Humalog), glulisine (Apidra). On les injecte juste avant le repas.",
            "Analogues d’action prolongée : glargine (Lantus, Abasaglar, Toujeo) et dégludec (Tresiba).",
            "L’insuline NPH est une suspension trouble : on la remet en suspension avant chaque injection.",
            "Stylo Toujeo entamé : 6 semaines au maximum, à moins de 30 °C, sans retour au réfrigérateur.",
            "Le patient vérifie l’étiquette avant chaque injection, pour ne pas confondre rapide et lente.",
        ],
        qcm=["f105", "f106", "f108", "f110", "f113", "f114"],
    ),
    dict(
        slug="methotrexate", nom="Méthotrexate", sur="le méthotrexate",
        titre="QCM méthotrexate oral : une prise par semaine",
        desc="Méthotrexate oral : prise hebdomadaire, acide folique, contraception, association avec le Bactrim. "
             "L’essentiel en 5 points et 6 QCM corrigés, d’après l’ANSM.",
        intro="Dans la polyarthrite rhumatoïde ou le psoriasis, le méthotrexate se prend une fois par semaine : une "
              "prise quotidienne par erreur peut être mortelle. Voici l’essentiel, puis 6 questions pour vérifier.",
        cles=[
            "Dans les maladies inflammatoires, la prise est hebdomadaire, jamais quotidienne.",
            "On inscrit le jour unique de prise et la posologie en toutes lettres, par exemple « 10 mg chaque lundi ».",
            "L’acide folique se prend un autre jour que le méthotrexate.",
            "L’association avec le cotrimoxazole (Bactrim) est contre-indiquée, quelle que soit la dose.",
            "Après l’arrêt, la contraception se poursuit 6 mois chez la femme et 3 mois chez l’homme.",
        ],
        qcm=["m136", "m137", "m139", "m142", "m140", "m141"],
    ),
    dict(
        slug="lithium", nom="Lithium", sur="le lithium",
        titre="QCM lithium : lithiémie, sel et interactions",
        desc="Lithium (Téralithe) au comptoir : lithiémie cible, moment du prélèvement, régime sans sel, AINS et bilan. "
             "L’essentiel en 5 points et 6 QCM corrigés d’après le RCP.",
        intro="Le lithium (Téralithe) a une marge thérapeutique étroite : un régime sans sel ou un anti-inflammatoire "
              "peut suffire à provoquer un surdosage. Voici l’essentiel, puis 6 questions pour vérifier.",
        cles=[
            "La lithiémie minimale efficace est de 0,5 à 0,8 mEq/l.",
            "Avec Téralithe 250 mg, on prélève le matin, 12 heures après la dernière prise et avant celle du matin.",
            "Les apports en sel restent stables : un régime sans sel expose au surdosage.",
            "Les AINS, les IEC et les diurétiques peuvent augmenter la lithiémie.",
            "On contrôle la thyroïde avant de commencer, puis régulièrement la créatininémie et la calcémie.",
        ],
        qcm=["m125", "m126", "m132", "m135", "m130", "m131"],
    ),
]

LISTES = [
    dict(
        slug="medicaments-exception", nom="Médicaments d’exception", cle="exception",
        titre="Liste des médicaments d’exception",
        desc="Liste des médicaments d’exception délivrés en ville, avec des exemples de marques et la source officielle "
             "de chacun. Ordonnance à 4 volets : ce qu’il faut vérifier.",
        intro="Un médicament d’exception doit être prescrit sur une ordonnance à 4 volets pour être remboursé par "
              "l’Assurance maladie. Sans elle, il n’est pas pris en charge.",
    ),
    dict(
        slug="ordonnance-securisee", nom="Ordonnance sécurisée", cle="securisee",
        titre="Liste des médicaments sur ordonnance sécurisée",
        desc="Tramadol, codéine, prégabaline, zolpidem, morphine… Liste des stupéfiants et assimilés qui demandent une "
             "ordonnance sécurisée, avec leur durée maximale de prescription.",
        intro="Ces médicaments demandent une ordonnance sécurisée ou numérique. Les uns sont des stupéfiants, les autres "
              "des assimilés, qui suivent une partie des mêmes règles.",
    ),
    dict(
        slug="prescription-initiale-hospitaliere", nom="Prescription initiale hospitalière", cle="pih",
        titre="Prescription initiale hospitalière (PIH) : la liste",
        desc="Liste des médicaments à prescription initiale hospitalière (PIH) délivrés en ville : exemples de marques, "
             "durée de validité et spécialistes concernés, avec la source officielle.",
        intro="La première prescription de ces médicaments doit être faite à l’hôpital. Un médecin de ville ne peut pas "
              "commencer le traitement.",
    ),
]


def e(s):
    return html.escape(str(s), quote=True)


def qcm(q, n):
    ordre = list(range(len(q["o"])))
    random.Random(q["id"]).shuffle(ordre)  # ordre fixe : la page ne change que si la question change
    choix = "\n".join(f"<li>{e(q['o'][k])}</li>" for k in ordre)
    lettre = "ABCDEF"[ordre.index(0)]
    tip = f'\n<p class="tip"><b>Au comptoir :</b> {e(q["tip"])}</p>' if q.get("tip") else ""
    source = f'<a href="{e(q["u"])}" rel="noopener">{e(q["s"])}</a>' if q.get("u") else e(q.get("s", ""))
    return f"""<article class="card qz"><h3>{n}. {e(q["q"])}</h3>
<ol type="A">
{choix}
</ol>
<details><summary>Voir la réponse</summary><div class="dc">
<p><b>Réponse {lettre} : {e(q["o"][0].rstrip("."))}.</b></p>
<p>{e(q["w"])}</p>{tip}
<p class="mut">Source : {source}</p>
</div></details></article>"""


def coquille(chemin, nom, titre, desc, corps, modele, courant=None):
    """Page complète : en-tête, fil d'Ariane, contenu et liens vers les autres pages."""
    url = SITE + chemin
    logo = re.search(r'<svg width="44".*?</svg>', modele, re.S).group(0)
    csp = re.search(r'<meta http-equiv="Content-Security-Policy"[^>]*>', modele).group(0)
    etapes = [("Posologik", f"{SITE}/")] + ([("QCM et listes", f"{SITE}/entrainement/")] if nom else []) + [(nom or "QCM et listes", url)]
    fil = json.dumps({
        "@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": n, "name": x, "item": u} for n, (x, u) in enumerate(etapes, 1)],
    }, ensure_ascii=False)
    ariane = f'<a href="/entrainement/">QCM et listes</a> › {e(nom)}' if nom else '<a href="/">Accueil</a> › QCM et listes'
    autres = "".join(f'<a href="{c}">{e(x)}</a>' for c, x in LIENS if c != courant)
    return f"""<!DOCTYPE html>
<html lang="fr">
<!-- Page écrite par scripts/themes.py : ne pas la modifier à la main. -->
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
{csp}
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>{e(titre)} – Posologik</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{url}">
<meta property="og:title" content="{e(titre)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:image" content="{SITE}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Posologik, le quiz quotidien sur le médicament">
<meta name="twitter:card" content="summary_large_image">
<meta property="og:url" content="{url}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Posologik">
<meta property="og:locale" content="fr_FR">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta name="theme-color" content="#0b2545">
<link rel="stylesheet" href="/fonts/fonts.css">
<link rel="stylesheet" href="/css/page.css">
<script type="application/ld+json">
{fil}
</script>
</head>
<body>
<header class="top"><div class="wrap"><a href="/">{logo}<span><b>Poso<span>logik</span></b><small>Le bon conseil, à la bonne dose</small></span></a></div></header>
<main class="wrap">
<p class="fil">{ariane}</p>
<h1>{e(titre)}</h1>
{corps}
<div data-nosnippet><p class="mut">Posologik est un outil de révision pour les équipes officinales. Il ne remplace ni le RCP, ni la notice, ni l’avis du pharmacien ou du médecin.</p></div>
</main>
<footer class="wrap"><nav class="sub">{autres}<a href="/a-propos.html">À propos</a><a href="/mentions-legales.html">Mentions légales</a><a href="/confidentialite.html">Confidentialité</a></nav></footer>
<script src="/js/stats.js"></script>
</body>
</html>
"""


LIENS = [("/entrainement/", "Tous les QCM et listes")] + \
        [(f"/entrainement/{t['slug']}/", t["nom"]) for t in THEMES] + \
        [(f"/listes/{x['slug']}/", x["nom"]) for x in LISTES]


def page(t, questions, modele):
    cles = "\n".join(f"<li>{e(c)}</li>" for c in t["cles"])
    cartes = "\n".join(qcm(questions[i], n) for n, i in enumerate(t["qcm"], 1))
    corps = f"""<p>{e(t["intro"])}</p>
<h2>L’essentiel</h2>
<div class="card"><ul>
{cles}
</ul></div>
<h2>{len(t["qcm"])} QCM corrigés</h2>
{cartes}
<div class="card fin"><h2>S’entraîner sur {e(t["sur"])}</h2>
<p>Toutes les questions de ce thème, sans limite, avec un compte gratuit.</p>
<a class="cta" href="/#entrainer-{t["slug"]}">🎯 M’entraîner sur ce thème</a>
<p class="ap2"><a href="/">Ou faire les 5 questions du jour, sans compte</a></p></div>"""
    chemin = f"/entrainement/{t['slug']}/"
    return coquille(chemin, t["nom"], t["titre"], t["desc"], corps, modele, chemin)


def jour(iso):
    a, m, j = iso.split("-")
    mois = "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split()
    return f"{'1er' if j == '01' else int(j)} {mois[int(m) - 1]} {a}"


def liste(x, regles, date, modele):
    """Une liste de délivrance. Les règles réservées à l'hôpital sont écartées, celles où les sources
    se contredisent sont signalées à part."""
    k = x["cle"]
    concernes = [r for r in regles if k in r["t"] and not r.get("hop")]
    sur, doute = [r for r in concernes if not r.get("doute")], sorted({r["m"] for r in concernes if r.get("doute")})
    meme = [r["m"] for r in sur]

    def nom(r):  # même molécule sous deux règles : on précise la présentation
        d = f'<br><span class="mut">{e(r["ex"])}</span>' if meme.count(r["m"]) > 1 else ""
        return f'<b>{e(r["m"])}</b>{d}'

    lire = {
        "exception": [],
        "securisee": [("Statut", lambda r: "Stupéfiant" if "stupefiant" in r["t"] else "Assimilé"),
                      ("Durée maximale", lambda r: r.get("duree") or "Selon la spécialité")],
        "pih": [("Validité", lambda r: f"{r['valide']} mois" if r.get("valide") else "Voir la source"),
                ("Spécialistes", lambda r: f"Prescription : {', '.join(r['spe'])}" if r.get("spe")
                 else f"Renouvellement : {', '.join(r['ren'])}" if r.get("ren") else "–")],
    }[k]
    tete = "".join(f'<th scope="col">{c}</th>' for c in ["Médicament", "Exemples de marques", *[c for c, _ in lire], "Source"])

    def source(r):
        s = "Meddispar" if "meddispar" in r["u"] else "Base publique"
        return f'<a href="{e(r["u"])}" rel="noopener" aria-label="{s} : {e(r["m"])}">{s}</a>'

    lignes = "\n".join(
        f'<tr><td>{nom(r)}</td><td>{e(", ".join(r["marques"]) or "–")}</td>'
        + "".join(f"<td>{e(f(r))}</td>" for _, f in lire) + f"<td>{source(r)}</td></tr>" for r in sur)
    note = (f'\n<p><b>À contrôler :</b> pour {e(", ".join(doute))}, les sources officielles ne disent pas la même chose '
            "selon la présentation. Vérifiez la fiche avant de délivrer.</p>") if doute else ""
    corps = f"""<p>{e(x["intro"])}</p>
<p class="mut">{len(set(meme))} médicaments délivrés en ville. Relevé du {jour(date)}, d’après Meddispar et la base de données publique des médicaments. Les règles peuvent varier selon la présentation : la source fait foi.</p>
<div class="tw" tabindex="0" role="region" aria-label="{e(x["titre"])}"><table>
<thead><tr>{tete}</tr></thead>
<tbody>
{lignes}
</tbody></table></div>{note}
<div class="card fin"><h2>« Je délivre ? »</h2>
<p>Une ordonnance arrive au comptoir : pouvez-vous délivrer ? Dix cas par partie, avec un compte gratuit.</p>
<a class="cta" href="/#je-delivre">📋 M’entraîner sur des ordonnances</a>
<p class="ap2"><a href="/">Ou faire les 5 questions du jour, sans compte</a></p></div>"""
    chemin = f"/listes/{x['slug']}/"
    return coquille(chemin, x["nom"], x["titre"], x["desc"], corps, modele, chemin)


def sommaire(modele):
    def bloc(l, base):
        return "\n".join(f'<li><a href="/{base}/{x["slug"]}/">{e(x["titre"])}</a></li>' for x in l)
    corps = f"""<p>Des QCM de pharmacie corrigés et sourcés, avec l’essentiel de chaque thème, et les listes utiles à la délivrance. Tout est gratuit et ouvert sans compte, pour les pharmaciens, les préparateurs et les étudiants.</p>
<h2>QCM corrigés par thème</h2>
<div class="card"><ul>
{bloc(THEMES, "entrainement")}
</ul></div>
<h2>Listes de délivrance</h2>
<div class="card"><ul>
{bloc(LISTES, "listes")}
</ul></div>
<div class="card fin"><h2>Le quiz du jour</h2>
<p>5 nouvelles questions chaque jour sur le médicament, sans compte.</p>
<a class="cta" href="/">Faire les 5 questions du jour</a></div>"""
    return coquille("/entrainement/", None, "QCM de pharmacie corrigés et listes de délivrance",
                    "QCM de pharmacie gratuits, corrigés et sourcés : AVK, antibiotiques, AINS, insulines, stupéfiants… "
                    "Et les listes utiles à la délivrance, pour pharmaciens, préparateurs et étudiants.",
                    corps, modele, "/entrainement/")


def pages():
    """Renvoie {chemin: contenu attendu}."""
    data = json.loads((RACINE / "questions.json").read_text(encoding="utf-8"))
    questions = {q["id"]: q for q in data["questions"]}
    regles = json.loads((RACINE / "delivrance.json").read_text(encoding="utf-8"))
    modele = (RACINE / "a-propos.html").read_text(encoding="utf-8")
    r = {RACINE / "entrainement" / "index.html": sommaire(modele)}
    r.update({RACINE / "entrainement" / t["slug"] / "index.html": page(t, questions, modele) for t in THEMES})
    r.update({RACINE / "listes" / x["slug"] / "index.html": liste(x, regles["l"], regles["date"], modele) for x in LISTES})
    return r


def a_refaire():
    """Pages absentes ou qui ne suivent plus leurs données."""
    return [str(f.relative_to(RACINE)) for f, contenu in pages().items()
            if not f.exists() or f.read_text(encoding="utf-8") != contenu]


def main():
    if sys.argv[1:] == ["verifier"]:
        retard = a_refaire()
        if retard:
            sys.exit("✗ À réécrire avec python3 scripts/themes.py : " + ", ".join(retard))
        print("✓ Pages publiques à jour.")
        return
    if sys.argv[1:]:
        sys.exit(__doc__)
    for f, contenu in pages().items():
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(contenu, encoding="utf-8")
        print("✓", f.relative_to(RACINE))


if __name__ == "__main__":
    main()
