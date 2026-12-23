#!/usr/bin/env python3
"""Pages publiques par thème : entrainement/<thème>/index.html.

Elles sont écrites à partir de questions.json (l'essentiel et le choix des 6 QCM sont ici).

  python3 scripts/themes.py             écrit les pages
  python3 scripts/themes.py verifier    signale les pages qui ne suivent plus questions.json

Ajouter un thème : une entrée dans THEMES ici, une dans THEMES de js/app.js,
une dans sitemap.xml, une dans SHELL de sw.js et un lien dans a-propos.html.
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
        titre="AVK : INR, surdosage et conseils au comptoir",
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
        titre="Oubli de pilule et contraception d’urgence : les bons réflexes",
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


def page(t, questions, modele):
    url = f"{SITE}/entrainement/{t['slug']}/"
    logo = re.search(r'<svg width="44".*?</svg>', modele, re.S).group(0)
    csp = re.search(r'<meta http-equiv="Content-Security-Policy"[^>]*>', modele).group(0)
    fil = json.dumps({
        "@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Posologik", "item": f"{SITE}/"},
            {"@type": "ListItem", "position": 2, "name": t["nom"], "item": url}],
    }, ensure_ascii=False)
    cles = "\n".join(f"<li>{e(c)}</li>" for c in t["cles"])
    cartes = "\n".join(qcm(questions[i], n) for n, i in enumerate(t["qcm"], 1))
    autres = "".join(f'<a href="/entrainement/{x["slug"]}/">{e(x["nom"])}</a>' for x in THEMES if x is not t)
    return f"""<!DOCTYPE html>
<html lang="fr">
<!-- Page écrite par scripts/themes.py : ne pas la modifier à la main. -->
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
{csp}
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>{e(t["titre"])} – Posologik</title>
<meta name="description" content="{e(t["desc"])}">
<link rel="canonical" href="{url}">
<meta property="og:title" content="{e(t["titre"])}">
<meta property="og:description" content="{e(t["desc"])}">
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
<p class="fil"><a href="/#themes">S’entraîner</a> › {e(t["nom"])}</p>
<h1>{e(t["titre"])}</h1>
<p>{e(t["intro"])}</p>
<h2>L’essentiel</h2>
<div class="card"><ul>
{cles}
</ul></div>
<h2>{len(t["qcm"])} QCM corrigés</h2>
{cartes}
<div class="card fin"><h2>S’entraîner sur {e(t["sur"])}</h2>
<p>Toutes les questions de ce thème, sans limite, avec un compte gratuit.</p>
<a class="cta" href="/#entrainer-{t["slug"]}">🎯 M’entraîner sur ce thème</a>
<p class="ap2"><a href="/">Ou faire les 5 questions du jour, sans compte</a></p></div>
<p class="mut">Posologik est un outil de révision pour les équipes officinales. Il ne remplace ni le RCP, ni la notice, ni l’avis du pharmacien ou du médecin.</p>
</main>
<footer class="wrap"><nav class="sub">{autres}<a href="/a-propos.html">À propos</a><a href="/mentions-legales.html">Mentions légales</a><a href="/confidentialite.html">Confidentialité</a></nav></footer>
<script src="/js/stats.js"></script>
</body>
</html>
"""


def pages():
    """Renvoie {chemin: contenu attendu}."""
    data = json.loads((RACINE / "questions.json").read_text(encoding="utf-8"))
    questions = {q["id"]: q for q in data["questions"]}
    modele = (RACINE / "a-propos.html").read_text(encoding="utf-8")
    return {RACINE / "entrainement" / t["slug"] / "index.html": page(t, questions, modele) for t in THEMES}


def a_refaire():
    """Pages absentes ou qui ne suivent plus questions.json."""
    return [str(f.relative_to(RACINE)) for f, contenu in pages().items()
            if not f.exists() or f.read_text(encoding="utf-8") != contenu]


def main():
    if sys.argv[1:] == ["verifier"]:
        retard = a_refaire()
        if retard:
            sys.exit("✗ À réécrire avec python3 scripts/themes.py : " + ", ".join(retard))
        print("✓ Pages par thème à jour.")
        return
    if sys.argv[1:]:
        sys.exit(__doc__)
    for f, contenu in pages().items():
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(contenu, encoding="utf-8")
        print("✓", f.relative_to(RACINE))


if __name__ == "__main__":
    main()
