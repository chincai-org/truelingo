# Content Sources

This page records where built-in content comes from, how it was transformed, and
what its license requires. It covers the Russian CEFR vocabulary decks. Japanese
JLPT and Foundation Kanji provenance is recorded in `PLAN.md`.

## Russian CEFR vocabulary (A1–C2)

| Deck      |     Items | Level source                            |
| --------- | --------: | --------------------------------------- |
| A1        |       481 | SMARTool A1                             |
| A2        |       478 | SMARTool A2                             |
| B1        |       763 | SMARTool B1                             |
| B2        |     1,642 | SMARTool B2                             |
| C1        |     1,000 | Frequency band beyond the A1–B2 lexicon |
| C2        |     1,000 | Next frequency band beyond C1           |
| **Total** | **5,364** |                                         |

### Sources

- **SMARTool data (A1–B2 labels, glosses, example sentences).**
  <https://github.com/smartool/data-rus-eng> — CC BY 4.0, UiT The Arctic
  University of Norway. The dataset assigns a CEFR level to each lexeme and
  supplies an English gloss plus example sentences with translations.
- **OpenRussian.org dictionary data (stress marks, part of speech, gender,
  English translations, inflection tables).**
  <https://github.com/Badestrand/russian-dictionary> — CC BY-SA 4.0. The
  `accented` column uses an apostrophe after the stressed vowel; the generator
  converts it to a combining acute accent (U+0301) for display.
- **Leipzig Corpora Collection, Russian news 1M word list (frequencies).**
  <https://wortschatz.uni-leipzig.de/en/download/Russian> — CC BY 4.0. Used
  only to rank lemmas for the C1 and C2 bands.

These data licenses apply to the derived vocabulary data. The application code
remains GPL-3.0-or-later.

### How the decks were built

The reproducible generator lives at `scripts/build-russian-cefr.py` (Python 3,
standard library only). It is a maintainer tool, not part of `npm run build`.

1. Download these files into one directory, keeping the generator's expected
   names: `smartool_A1.csv` … `smartool_B2.csv`, `nouns.csv`, `adjectives.csv`,
   `verbs.csv`, `others.csv`, and `rus_news_2024_1M-words.txt`.
2. Run:

   ```sh
   python3 scripts/build-russian-cefr.py \
     --in /path/to/sources \
     --out src/content/builtin/russian/cefr \
     --words rus_news_2024_1M-words.txt
   ```

3. Format the output, which the repository keeps biome-formatted, and commit the
   generated `a1.json` … `c2.json` files:

   ```sh
   npx biome format --write src/content/builtin/russian/cefr
   ```

Transformation rules:

- A lexeme keeps the lowest CEFR level in which SMARTool lists it.
- The displayed word, stress mark, gender, and richer translations are joined
  from OpenRussian by lemma, normalising `ё` to `е` for the lookup.
- English meanings come from the SMARTool gloss (short, learner-oriented) for
  A1–B2. C1–C2 use OpenRussian's English translations.
- One example sentence and its translation are attached when SMARTool supplies
  them.
- Deleted rows, numbered rows, multi-word phrases, proper nouns, profanity, and
  malformed glosses are filtered out.
- C1 and C2 are the highest-frequency OpenRussian nouns, adjectives, and verbs
  that are not already in the A1–B2 set. Inflected forms are mapped back to
  their lemma with OpenRussian's inflection tables before ranking.
- C1 and C2 exclude any lemma that appears in the core course deck or whose own
  form ranks at or above 3,000 in the Leipzig news list. SMARTool omits common
  function words, so "not in SMARTool" alone admitted beginner words such as
  `быть` and `как`. The generator reports how many candidates this filter
  removes.

### Known limits

- C1 and C2 are **corpus-frequency bands**, not an official CEFR or TORFL
  examination word list. They are labelled that way in the collection
  descriptions.
- SMARTool is a teacher-curated research dataset, not an official exam syllabus.
  A few glosses are informal or slightly dated; obvious typos are corrected in
  the generator (`MEANING_FIXES`).
- Words whose OpenRussian entry has no recorded stress are shown without a
  stress mark rather than guessed.
- The decks have not been reviewed by a native speaker. Corrections are welcome
  through the normal content-import path or a pull request.
- A1–B2 overlap the 526-word core course deck (A1 236, A2 106, B1 44, B2 13
  words). A learner may therefore meet the same word in a course and in a CEFR
  deck, each with its own review progress. C1 and C2 are filtered against the
  core deck and do not duplicate it.
- First load of the Russian dashboard fetches all six CEFR chunks, about 300 KB
  gzipped in total (B2 alone is 137 KB). They are cached afterwards; the
  standalone build bundles them (623 KB gzipped application script).

### Attribution

The collection metadata carries the attribution and license strings, and the
library collection detail shows them. If this data is reused elsewhere, keep
the SMARTool, OpenRussian.org, and Leipzig credits and the CC BY / CC BY-SA
terms.
