"""Assign a subtopic to articles from general feeds.

Section feeds already say what they contain (`sub` in sources.json). For everything else
two cheap, explainable hints are used, in this order:
1. the section in the article's address, e.g. theguardian.com/film/...;
2. words in the headline, matched at the start of a word.
Only subtopics of the article's own topic are considered. An article that fits none
stays without a subtopic and is listed under its topic only.
"""

import re
from urllib.parse import urlsplit

# topic -> subtopic -> (address segments, headline word beginnings)
# A word ending in "$" must match completely.
RULES = {
    "world": {
        "europe": (
            "europe europa",
            "european$ europe$ eu$ брюссел евросоюз европ германи франци британи украин польш "
            "deutschland frankreich ukraine polen italien italy france germany britain russia "
            "russland росси киев kyiv ukrain",
        ),
        "americas": (
            "us-news us_and_canada americas amerika latin_america",
            "trump$ washington usa$ u.s. сша трамп вашингтон канад мексик бразил венесуэл "
            "canada mexico brazil venezuela kanada mexiko brasilien",
        ),
        "asia": (
            "asia asien china india japan",
            "china chinese india japan korea taiwan pakistan indonesi nepal китай китая инди "
            "япони коре тайван пакистан индонези",
        ),
        "mideast": (
            "middle_east middleeast nahost",
            "israel gaza iran iraq syria lebanon yemen saudi израил газ$ газе$ иран ирак сири ливан "
            "йемен саудов syrien libanon jemen irak",
        ),
        "africa": (
            "africa afrika",
            "africa afrika sudan nigeria kenya congo egypt ethiopia африк судан нигери кени "
            "конго египет эфиопи kongo ägypten äthiopien",
        ),
    },
    "austria": {},
    "business": {
        "money": ("money geld finanzen", "bank inflation zins steuer pension банк инфляц ставк налог"),
        "companies": ("companies unternehmen", "konzern insolvenz pleite компани корпорац банкрот"),
        "realestate": ("immobilien property", "immobilie miete wohnbau housing mortgage ипотек жиль недвижим"),
    },
    "tech": {
        "ai": (
            "artificialintelligenceai ki",
            "ai$ ki$ openai chatgpt claude$ anthropic gemini nvidia llm$ нейросет ии$ искусственн",
        ),
        "security": (
            "security data-computer-security",
            "hack cyber ransomware malware phishing sicherheitslücke datenleck хакер взлом "
            "уязвимост кибер утечк вирус",
        ),
        "gadgets": (
            "gadgets",
            "iphone ipad smartphone samsung pixel$ laptop notebook смартфон ноутбук планшет гаджет",
        ),
        "dev": ("developer programming", "python java$ javascript linux github программир разработчик"),
    },
    "science": {
        "space": (
            "space weltraum",
            "nasa$ spacex rocket asteroid mars$ moon$ mond astronom космос космич ракет марс луна луны астероид",
        ),
        "climate": (
            "climate-crisis environment klima",
            "climate klima emission wildlife species климат эколог выброс потеплен",
        ),
    },
    "health": {},
    "culture": {
        "film": ("film kino", "film kino movie cinema oscar$ фильм кино актер актрис режиссер режиссёр"),
        "music": ("music musik", "music musik album concert konzert песн музык альбом концерт"),
        "books": ("books buch literatur", "book novel buch roman$ книг роман писател"),
        "media": ("tv-and-radio etat medien", "netflix series$ serie$ orf$ сериал телеканал"),
        "art": ("artanddesign kunst", "museum exhibition ausstellung музе выставк художник"),
        "stage": ("stage theater buehne", "theatre theater opera oper$ театр опер балет спектакл"),
    },
    "sport": {
        "football": ("football fussball fußball", "fußball fussball bundesliga футбол рпл$"),
        "hockey": ("hockey eishockey ice-hockey", "eishockey nhl$ хокке нхл$ кхл$"),
        "tennis": ("tennis", "tennis wimbledon теннис atp$ wta$"),
        "basketball": ("basketball", "basketball nba$ баскетбол нба$"),
        "motorsport": ("formulaone formula1 motorsport auto", "formula verstappen motogp формул гонщик"),
        "cycling": ("cycling radsport", "cycling radsport велоспорт"),
        "winter": (
            "winter-sports wintersport skiing biathlon figureskating",
            "ski$ biathlon skisprung weltcup лыж биатлон фигурн",
        ),
        "combat": ("boxing mma", "boxing boxer ufc$ бокс боец"),
    },
    "games": {
        "playstation": ("playstation ps5", "playstation ps5$ ps4$ sony"),
        "xbox": ("xbox", "xbox game-pass"),
        "nintendo": ("nintendo", "nintendo zelda mario$ pokemon pokémon покемон"),
        "pc": ("pc", "pc$ steam$ пк$"),
    },
    "lifestyle": {
        "travel": ("travel reisen", "travel holiday urlaub reise"),
        "food": ("food essen", "recipe rezept restaurant"),
        "fashion": ("fashion mode", "fashion mode$"),
        "cars": ("motoring automobil autos", "e-auto tesla volkswagen bmw$ mercedes"),
    },
}


def _pattern(words: str) -> re.Pattern:
    parts = [
        re.escape(w[:-1]) + r"(?!\w)" if w.endswith("$") else re.escape(w) for w in words.split()
    ]
    return re.compile(r"(?<!\w)(?:" + "|".join(parts) + ")", re.IGNORECASE)


COMPILED = {
    topic: [(sub, set(segments.split()), _pattern(words)) for sub, (segments, words) in subs.items()]
    for topic, subs in RULES.items()
}


def classify(topic: str, url: str, title: str) -> str | None:
    rules = COMPILED.get(topic, [])
    segments = set(urlsplit(url).path.lower().split("/"))
    for sub, wanted, _ in rules:
        if segments & wanted:
            return sub
    # The subtopic named first in the headline wins.
    found = [(match.start(), sub) for sub, _, words in rules if (match := words.search(title))]
    return min(found)[1] if found else None
