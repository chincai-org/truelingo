#!/usr/bin/env python3
"""Build the CEFR-graded Russian vocabulary decks.

Inputs (downloaded separately, not committed; keep these exact names):
  smartool_A1.csv .. smartool_B2.csv   CC BY 4.0,
      https://github.com/smartool/data-rus-eng
  nouns.csv, adjectives.csv, verbs.csv, others.csv  CC BY-SA 4.0,
      https://github.com/Badestrand/russian-dictionary (OpenRussian.org)
  rus_news_2024_1M/rus_news_2024_1M-words.txt  CC BY 4.0,
      https://wortschatz.uni-leipzig.de

Output: one JSON file per CEFR level in --out. Run `npx biome format --write`
on the output before committing; the repository keeps these files formatted.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import sys

SMART_LEVELS = ["A1", "A2", "B1", "B2"]
ACCENT = "\u0301"
CYRILLIC = re.compile(r"^[А-Яа-яЁё\- ]+$")
CLEAN_WORD = re.compile(r"^[А-Яа-яЁё][А-Яа-яЁё\-]*$")
PROFANITY = re.compile(
    r"хуй|ху[яеё]|пизд|^еб|ебать|ебал|ебёт|бляд|мудак|мудил|говн|дерьм|"
    r"жоп|срат|срал|залуп|педик|пидор|шлюх",
    re.IGNORECASE,
)

MEANING_FIXES = {"hedgedog": "hedgehog"}

# SMARTool is a curated list, not a frequency list: it omits common function
# words such as быть and как. Any lemma whose own form is inside this Leipzig
# rank, or that already appears in the core course deck, is treated as
# beginner vocabulary and must not appear in C1/C2.
BASIC_WORD_RANK = 3000

POS_MAP = {
    "N": ["noun"],
    "A": ["adjective"],
    "V": ["verb"],
    "Adv": ["adverb"],
    "Num": ["numeral"],
    "Pron": ["pronoun"],
    "Prep": ["preposition"],
    "Conj": ["conjunction"],
    "Part": ["particle"],
    "Intj": ["interjection"],
    "Pred": ["predicative"],
}


def accent_to_mark(value: str) -> str:
    """OpenRussian writes stress as an apostrophe after the vowel."""
    out: list[str] = []
    for char in value:
        if char == "'":
            if out:
                out[-1] = out[-1] + ACCENT
        else:
            out.append(char)
    return "".join(out)


def fold(value: str) -> str:
    return value.lower().replace("ё", "е").strip()


def read_openrussian(path: str) -> dict[str, dict]:
    entries: dict[str, dict] = {}
    kinds = {
        "nouns.csv": ("noun", ["sg_nom", "sg_gen", "sg_dat", "sg_acc", "sg_inst", "sg_prep", "pl_nom", "pl_gen", "pl_dat", "pl_acc", "pl_inst", "pl_prep"]),
        "adjectives.csv": ("adjective", ["decl_m_nom", "decl_m_gen", "decl_m_dat", "decl_m_acc", "decl_m_inst", "decl_m_prep", "decl_f_nom", "decl_f_gen", "decl_f_dat", "decl_f_acc", "decl_f_inst", "decl_f_prep", "decl_n_nom", "decl_n_gen", "decl_n_dat", "decl_n_acc", "decl_n_inst", "decl_n_prep", "decl_pl_nom", "decl_pl_gen", "decl_pl_dat", "decl_pl_acc", "decl_pl_inst", "decl_pl_prep", "short_m", "short_f", "short_n", "short_pl", "comparative", "superlative"]),
        "verbs.csv": ("verb", ["past_m", "past_f", "past_n", "past_pl", "presfut_sg1", "presfut_sg2", "presfut_sg3", "presfut_pl1", "presfut_pl2", "presfut_pl3", "imperative_sg", "imperative_pl"]),
        "others.csv": ("other", []),
    }
    for filename, (kind, form_columns) in kinds.items():
        with open(path + "/" + filename, encoding="utf-8") as handle:
            for row in csv.DictReader(handle, delimiter="\t"):
                bare = (row.get("bare") or "").strip()
                if not bare:
                    continue
                entry = {
                    "kind": kind,
                    "word": accent_to_mark((row.get("accented") or bare).strip()),
                    "translations": (row.get("translations_en") or "").strip(),
                    "gender": (row.get("gender") or "").strip(),
                    "aspect": (row.get("aspect") or "").strip(),
                    "partner": (row.get("partner") or "").strip(),
                    "forms": [],
                }
                for column in form_columns:
                    cell = (row.get(column) or "").strip()
                    if not cell:
                        continue
                    for form in re.split(r"[,;|]", cell):
                        form = form.strip()
                        if form and CYRILLIC.match(form) and " " not in form:
                            entry["forms"].append(fold(form))
                entry["forms"].append(fold(bare))
                entries.setdefault(fold(bare), entry)
    return entries


def read_smartool(path: str) -> dict[str, dict]:
    result: dict[str, dict] = {}
    for level in SMART_LEVELS:
        with open(os.path.join(path, f"smartool_{level}.csv"), encoding="utf-8-sig") as handle:
            for row in csv.DictReader(handle):
                lemma = (row.get("Target language lemma") or "").strip()
                if not lemma or "deleted" in lemma or re.search(r"\d", lemma):
                    continue
                if lemma != lemma.strip().lower() or not CYRILLIC.match(lemma):
                    continue
                gloss = (row.get("User language gloss") or "").strip()
                if not gloss:
                    continue
                entry = result.get(lemma)
                if entry is None:
                    entry = {
                        "level": level,
                        "gloss": gloss,
                        "pos": (row.get("POS") or "").strip(),
                        "examples": [],
                    }
                    result[lemma] = entry
                sentence = (row.get("Target language example sentence") or "").strip()
                translation = (row.get("User language translation") or "").strip()
                if sentence and translation and len(sentence) <= 160:
                    entry["examples"].append((sentence, translation, level))
    return result


def read_core_words(path: str) -> set[str]:
    """Reads the core course deck so C1/C2 never repeat beginner words.

    The deck is a TypeScript file. Extracting its `word: "..."` literals is
    enough here and avoids a second source of truth. Run from the repository
    root, or pass --core explicitly.
    """
    try:
        with open(path, encoding="utf-8") as handle:
            source = handle.read()
    except OSError as error:
        raise SystemExit(
            f"Could not read the core vocabulary at {path}: {error}. "
            "Pass --core src/content/builtin/russian/vocabulary.ts."
        ) from error
    words: set[str] = set()
    for word in re.findall(r'word: "([^"]+)"', source):
        words.add(fold(word.replace(ACCENT, "")))
    return words


def clean_meanings(gloss: str) -> list[str]:
    meanings: list[str] = []
    for part in re.split(r"[;,]", gloss):
        part = re.sub(r"\s+", " ", part).strip(" .")
        part = MEANING_FIXES.get(part.lower(), part)
        if part and part.lower() not in {m.lower() for m in meanings}:
            meanings.append(part)
    return meanings[:4]


def part_of_speech(code: str) -> list[str]:
    parts = code.split(".")
    base = POS_MAP.get(parts[0], [])
    result = list(base)
    if parts and parts[0] == "N":
        if any("Masc" in part for part in parts):
            result.append("masculine")
        elif any("Fem" in part for part in parts):
            result.append("feminine")
        elif any("Neut" in part for part in parts):
            result.append("neuter")
    return result


def smartool_word(lemma: str, entry: dict, openrussian: dict[str, dict]) -> str:
    candidate = lemma.replace("ё", "е")
    lookup = candidate
    stripped = re.sub(r"\(.*?\)", "", candidate).strip()
    record = openrussian.get(fold(lookup)) or openrussian.get(fold(stripped))
    if record is not None:
        return record["word"]
    # Restore ё spelling where SMARTool omitted the dots.
    return lemma


def is_clean_cefr_word(lemma: str, record: dict) -> bool:
    if not CLEAN_WORD.match(lemma) or len(lemma) < 3 or len(lemma) > 18:
        return False
    if PROFANITY.search(lemma):
        return False
    translations = record["translations"]
    if not translations:
        return False
    if re.search(r"[0-9*()\[\]/]", translations) or "see " in translations.lower():
        return False
    if translations[:1].isupper():
        # Country names, cities, and other proper nouns are not graded words.
        return False
    if record["kind"] not in {"noun", "adjective", "verb"}:
        return False
    if record["word"][:1].isupper():
        # Proper nouns belong in a dictionary, not a graded vocabulary deck.
        return False
    return True


def read_frequency(path: str) -> tuple[dict[str, float], dict[str, int]]:
    """Returns form counts and the best Leipzig rank observed for each form."""
    counts: dict[str, float] = {}
    ranks: dict[str, int] = {}
    with open(path, encoding="utf-8") as handle:
        for line in handle:
            line = line.rstrip("\n")
            if not line:
                continue
            rank: int | None = None
            parts = line.split("\t")
            if len(parts) >= 3:
                # Leipzig word file: rank <TAB> word <TAB> count
                try:
                    rank = int(parts[0])
                except ValueError:
                    rank = None
                word, raw = parts[1], parts[2]
            else:
                parts = line.split()
                if len(parts) < 2:
                    continue
                word, raw = parts[0], parts[-1]
            try:
                count = float(raw)
            except ValueError:
                continue
            word = fold(word)
            if not word:
                continue
            counts[word] = counts.get(word, 0.0) + count
            if rank is not None and rank < ranks.get(word, sys.maxsize):
                ranks[word] = rank
    return counts, ranks


def lemma_frequencies(openrussian: dict[str, dict], counts: dict[str, float]) -> dict[str, float]:
    form_to_lemmas: dict[str, list[str]] = {}
    for lemma, record in openrussian.items():
        for form in record["forms"]:
            form_to_lemmas.setdefault(form, []).append(lemma)
    totals: dict[str, float] = {}
    for form, count in counts.items():
        candidates = form_to_lemmas.get(form)
        if not candidates:
            continue
        share = count / len(candidates)
        for lemma in candidates:
            totals[lemma] = totals.get(lemma, 0.0) + share
    return totals


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--in", dest="source", default=".")
    parser.add_argument("--out", required=True)
    parser.add_argument("--words", default="leipzig-words.txt")
    parser.add_argument(
        "--core",
        default="src/content/builtin/russian/vocabulary.ts",
        help="Core course deck whose words must not appear in C1/C2.",
    )
    parser.add_argument("--c1", type=int, default=1000)
    parser.add_argument("--c2", type=int, default=1000)
    args = parser.parse_args()

    openrussian = read_openrussian(args.source)
    smartool = read_smartool(args.source)
    core_words = read_core_words(args.core)
    print(f"OpenRussian lemmas: {len(openrussian)}", file=sys.stderr)
    print(f"SMARTool lemmas: {len(smartool)}", file=sys.stderr)

    decks: dict[str, list[dict]] = {level: [] for level in SMART_LEVELS}
    used: set[str] = set()
    seen_words: set[str] = set()

    for lemma in sorted(smartool):
        entry = smartool[lemma]
        level = entry["level"]
        word = smartool_word(lemma, entry, openrussian)
        meanings = clean_meanings(entry["gloss"])
        if not meanings or word in seen_words:
            continue
        record = openrussian.get(fold(lemma.replace("ё", "е"))) or openrussian.get(
            fold(re.sub(r"\(.*?\)", "", lemma))
        )
        item = {
            "word": word,
            "meanings": meanings,
            "partOfSpeech": part_of_speech(entry["pos"]),
        }
        if (
            record is not None
            and entry["pos"].startswith("N")
            and record["gender"]
        ):
            gender = {"m": "masculine", "f": "feminine", "n": "neuter"}.get(record["gender"])
            if gender and gender not in item["partOfSpeech"]:
                item["partOfSpeech"].append(gender)
        if entry["examples"]:
            sentence, translation, _example_level = entry["examples"][0]
            item["example"] = sentence
            item["translation"] = translation
        decks[level].append(item)
        seen_words.add(word)
        used.add(fold(lemma))

    counts, ranks = read_frequency(os.path.join(args.source, args.words))
    frequencies = lemma_frequencies(openrussian, counts)
    candidates: list[tuple[float, str]] = []
    skipped_basic = 0
    for lemma, record in openrussian.items():
        if lemma in used:
            continue
        if not is_clean_cefr_word(lemma, record):
            continue
        if lemma in core_words or ranks.get(lemma, sys.maxsize) <= BASIC_WORD_RANK:
            skipped_basic += 1
            continue
        candidates.append((frequencies.get(lemma, 0.0), lemma))
    candidates.sort(key=lambda pair: (-pair[0], pair[1]))
    candidates = [pair for pair in candidates if pair[0] >= 15]
    print(
        f"advanced candidates: {len(candidates)} (skipped {skipped_basic} basic words)",
        file=sys.stderr,
    )

    for index, level in enumerate(["C1", "C2"]):
        limit = args.c1 if level == "C1" else args.c2
        chosen = candidates[index * args.c1 : index * args.c1 + limit]
        deck: list[dict] = []
        used_in_advanced: set[str] = set()
        for _frequency, lemma in chosen:
            record = openrussian[lemma]
            meanings = clean_meanings(record["translations"])
            if not meanings or record["word"] in used_in_advanced:
                continue
            gender = (
                {"m": "masculine", "f": "feminine", "n": "neuter"}.get(record["gender"])
                if record["kind"] == "noun"
                else None
            )
            part = list(POS_MAP.get({"noun": "N", "adjective": "A", "verb": "V"}[record["kind"]], []))
            if gender:
                part.append(gender)
            deck.append(
                {
                    "word": record["word"],
                    "meanings": meanings,
                    "partOfSpeech": part,
                }
            )
            used_in_advanced.add(record["word"])
        decks[level] = deck

    os.makedirs(args.out, exist_ok=True)
    for level, deck in decks.items():
        # Alphabetical order makes manual review easy and IDs stable for a
        # frozen source snapshot.
        deck.sort(key=lambda item: item["word"].lower())
        path = os.path.join(args.out, level.lower() + ".json")
        with open(path, "w", encoding="utf-8") as handle:
            json.dump(deck, handle, ensure_ascii=False, separators=(",", ":"))
            handle.write("\n")
        print(f"{level}: {len(deck)} words -> {path}", file=sys.stderr)
        for item in deck[:5]:
            print("   ", item, file=sys.stderr)
        for item in deck[-2:]:
            print("   ...", item, file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
