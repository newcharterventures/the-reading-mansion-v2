#!/usr/bin/env python3
"""
Ingest Project Gutenberg books into mansion/data/lodestar-books/<id>.json.

Reads candidate manifest from `scripts/guardian_pd_candidates.json` (or list
defined inline below), fetches Plain Text UTF-8 from Gutenberg, strips
header/footer, splits into chapters, writes one JSON per book.

Idempotent: skips if `data/lodestar-books/<id>.json` already exists.
"""

import json
import os
import re
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'data', 'lodestar-books')
os.makedirs(OUT_DIR, exist_ok=True)

# For books split across multiple Gutenberg volumes, the secondary IDs are
# fetched and concatenated after the primary.
SPECIAL_MULTI_VOL = {
    'the-portrait-of-a-lady': [2834],
}

# (slug, title, author, year, gutenberg_id)
CANDIDATES = [
    ('emma', 'Emma', 'Jane Austen', 1816, 158),
    ('persuasion', 'Persuasion', 'Jane Austen', 1817, 105),
    ('mansfield-park', 'Mansfield Park', 'Jane Austen', 1814, 141),
    ('vanity-fair', 'Vanity Fair', 'William Makepeace Thackeray', 1848, 599),
    ('david-copperfield', 'David Copperfield', 'Charles Dickens', 1850, 766),
    ('bleak-house', 'Bleak House', 'Charles Dickens', 1853, 1023),
    ('our-mutual-friend', 'Our Mutual Friend', 'Charles Dickens', 1865, 883),
    ('madame-bovary', 'Madame Bovary', 'Gustave Flaubert', 1856, 2413),
    # ('sentimental-education', ...): omitted — Gutenberg has it as 2 separate volumes
    # (34828 + 27537) and concatenating them cleanly is fiddly; Flaubert is already
    # represented by Madame Bovary.
    ('anna-karenina', 'Anna Karenina', 'Leo Tolstoy', 1878, 1399),
    ('war-and-peace', 'War and Peace', 'Leo Tolstoy', 1869, 2600),
    ('crime-and-punishment', 'Crime and Punishment', 'Fyodor Dostoevsky', 1866, 2554),
    ('the-brothers-karamazov', 'The Brothers Karamazov', 'Fyodor Dostoevsky', 1880, 28054),
    ('don-quixote', 'Don Quixote', 'Miguel de Cervantes', 1605, 996),
    # Portrait of a Lady is split on Gutenberg into Vol 1 (2833) + Vol 2 (2834).
    # Handled below via SPECIAL_MULTI_VOL.
    ('the-portrait-of-a-lady', 'The Portrait of a Lady', 'Henry James', 1881, 2833),
    ('the-golden-bowl', 'The Golden Bowl', 'Henry James', 1904, 4264),
    ('jude-the-obscure', 'Jude the Obscure', 'Thomas Hardy', 1895, 153),
    ('the-return-of-the-native', 'The Return of the Native', 'Thomas Hardy', 1878, 122),
    ('howards-end', 'Howards End', 'E. M. Forster', 1910, 2946),
    ('the-good-soldier', 'The Good Soldier', 'Ford Madox Ford', 1915, 2775),
    ('the-rainbow', 'The Rainbow', 'D. H. Lawrence', 1915, 28948),
    ('my-antonia', 'My Ántonia', 'Willa Cather', 1918, 242),
    ('the-age-of-innocence', 'The Age of Innocence', 'Edith Wharton', 1920, 541),
    ('jacobs-room', "Jacob's Room", 'Virginia Woolf', 1922, 5670),
    ('ulysses', 'Ulysses', 'James Joyce', 1922, 4300),
    # Mrs Dalloway: real Gutenberg id is 71865.
    ('mrs-dalloway', 'Mrs Dalloway', 'Virginia Woolf', 1925, 71865),
    ('tristram-shandy', 'The Life and Opinions of Tristram Shandy, Gentleman', 'Laurence Sterne', 1759, 1079),
    ('the-great-gatsby', 'The Great Gatsby', 'F. Scott Fitzgerald', 1925, 64317),
]


def fetch(gid: int) -> str:
    url = f'https://www.gutenberg.org/cache/epub/{gid}/pg{gid}.txt'
    req = urllib.request.Request(url, headers={'User-Agent': 'ReadingMansion/1.0 (newcharterventures.com)'})
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read()
    # Gutenberg PG text is mostly UTF-8; fall back if not.
    try:
        return raw.decode('utf-8')
    except UnicodeDecodeError:
        return raw.decode('latin-1')


def strip_pg_envelope(text: str) -> str:
    """Strip Project Gutenberg header (everything up to *** START) and
    footer (everything from *** END onward). Also detect and drop the inline
    table-of-contents that lists chapter numbers as consecutive standalone
    lines (PG files often include both a ToC AND the actual chapters)."""
    start = re.search(r'\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG[^\n]*\*\*\*', text, re.IGNORECASE)
    if start:
        text = text[start.end():]
    end = re.search(r'\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG[^\n]*\*\*\*', text, re.IGNORECASE)
    if end:
        text = text[:end.start()]
    # Normalize line endings.
    text = text.replace('\r\n', '\n').replace('\r', '\n')
    text = strip_inline_toc(text)
    return text.strip()


def strip_inline_toc(text: str) -> str:
    """Detect blocks of >= 3 consecutive SHORT lines that look like ToC entries
    (bare Roman numerals or 'CHAPTER N.' with no body) and remove them.

    Critical: 'I' must be a stand-alone heading, NOT the first character of a
    word like 'In'. We enforce this with a length cap (≤ 50 chars stripped) and
    a word-boundary requirement after the numeral.
    """
    lines = text.split('\n')
    out = []
    i = 0
    toc_pat = re.compile(
        r'^\s*'
        r'(?:'
        r'[IVXLCDM]{1,8}|\d+'
        r'|(?:CHAPTER|Chapter|CHAP\.|PART|Part|BOOK|Book|VOLUME|Volume)\s+(?:[IVXLCDM]{1,8}|\d+)'
        r')'
        r'(?:[\.\:]?\s*[A-Z][A-Za-z0-9 ,\-\'’“”\.]{0,40})?'  # optional title fragment, must START with capital
        r'\s*$'
    )
    while i < len(lines):
        j = i
        toc_count = 0
        last_match_j = i
        while j < len(lines) and (j - i) < 30:
            stripped = lines[j].strip()
            if not stripped:
                j += 1
                continue
            # Cap line length at 50 chars (after strip) to qualify as ToC.
            if len(stripped) <= 50 and toc_pat.match(lines[j]):
                toc_count += 1
                last_match_j = j
                j += 1
            else:
                break
        if toc_count >= 3:
            # Drop up to last matched line only (don't gobble adjacent blanks/content).
            i = last_match_j + 1
            continue
        out.append(lines[i])
        i += 1
    return '\n'.join(out)


# Regex to find chapter headings as standalone lines.
# We accept many variants encountered in Gutenberg plain-text files:
#   CHAPTER I.
#   CHAPTER 1.
#   Chapter One
#   CHAPTER 1
#   I. (alone) — for some Hardy / James files (riskier)
#   PART I.   |   BOOK I.   |   VOLUME I.
#
# We require the heading to be on its own line, surrounded by blank lines,
# to avoid grabbing matches inside paragraph text.
# Roman-numeral atom (1..3999). We exclude single 'I' as the sole match because
# it'd false-positive on paragraph 'I' lines; require at least II or 'I' followed
# by other letters/dots or a length hint. We DO accept 'I' but only when it's
# styled like a heading (surrounded by blank lines, optionally preceded by a
# 'CHAPTER'/'PART' or em-dash decoration).
ROMAN = r'[IVXLCDM]{1,8}'

# Chapter heading: must be on its own short line.
# We require the heading line (stripped) to be <= 60 chars; this single rule
# kills the false-positive of single-letter Roman numerals matching the start
# of common English words like 'I', 'In', 'It', 'V[ery]'.
CHAPTER_LINE = re.compile(
    r'^(?:[ \t]*)('
    # Form 1: explicit "CHAPTER"/"Chapter"/"CHAP." prefix.
    r'(?:CHAPTER|Chapter|CHAP\.|Chap\.|C\s*H\s*A\s*P\.?)\s+'
    r'(?:' + ROMAN + r'|\d+|One|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|'
    r'Eleven|Twelve|Thirteen|Fourteen|Fifteen|Sixteen|Seventeen|Eighteen|'
    r'Nineteen|Twenty|Thirty|Forty|Fifty)'
    r'(?:[\.\:]?\s*[A-Z][A-Za-z0-9 ,\-\'’“”\.]{0,50})?'
    # Form 2: PART/BOOK/VOLUME prefix.
    r'|(?:PART|Part|BOOK|Book|VOLUME|Volume)\s+(?:' + ROMAN + r'|\d+)'
    r'(?:[\.\:]?\s*[A-Z][A-Za-z0-9 ,\-\'’“”\.]{0,50})?'
    # Form 3: em-dash decorated Roman, e.g. "— I —".
    r'|[\u2014\-]{1,2}\s*' + ROMAN + r'\s*[\u2014\-]{1,2}'
    # Form 4: bare Roman numeral on its own line. Single 'I' / 'V' allowed only
    # when the line is indented (signalling header layout) AND not followed by
    # alphanumeric chars on the same line.
    r'|' + ROMAN.replace('{1,8}','{2,8}') +
    r'|I\.'
    r'|(?<=[ \t]{4})[IV]'  # single I or V with at least 4 spaces of left padding
    r')[ \t]*$',
    re.MULTILINE
)

# After splitting, drop "chapters" that look like the ToC (the first occurrence
# of headings inside front matter), by requiring the first true chapter to have
# enough body text.
MIN_CHAPTER_WORDS = 80


def split_chapters(body: str, title: str, author: str):
    """Return list of {n, title, body, paragraphs, word_count}."""
    raw_matches = [m for m in CHAPTER_LINE.finditer(body) if len(m.group(0).strip()) <= 60]
    # Filter out matches whose following segment is too short to be a real chapter
    # (this drops the table-of-contents block that some PG files include twice).
    matches = []
    for i, m in enumerate(raw_matches):
        end = raw_matches[i + 1].start() if i + 1 < len(raw_matches) else len(body)
        chunk = body[m.end():end].strip()
        if len(chunk.split()) >= MIN_CHAPTER_WORDS:
            matches.append(m)

    # Second-pass: detect stray ToC matches that survived because they had a
    # long body (typically the LAST ToC entry, whose body runs all the way to
    # the first real chapter). Heuristic: if a chapter's parsed number is
    # strictly GREATER than the next chapter's number, the current heading is
    # from the ToC — drop it and let the front-matter chunk absorb its body.
    def chapter_num(text):
        text = text.strip().upper()
        mr = re.match(r'^(?:CHAPTER|CHAP\.?|PART|BOOK|VOLUME)?\s*([IVXLCDM]+|\d+)', text)
        if not mr:
            return None
        s = mr.group(1)
        if s.isdigit():
            return int(s)
        # Roman to int
        mp = {'I':1,'V':5,'X':10,'L':50,'C':100,'D':500,'M':1000}
        try:
            total, prev = 0, 0
            for ch in reversed(s):
                v = mp[ch]
                total += -v if v < prev else v
                prev = v
            return total
        except KeyError:
            return None

    cleaned = []
    for i, m in enumerate(matches):
        if i + 1 < len(matches):
            cur = chapter_num(m.group(1))
            nxt = chapter_num(matches[i + 1].group(1))
            if cur is not None and nxt is not None and cur > nxt + 5:
                # Strongly suggestive of a ToC remnant; drop it.
                continue
        cleaned.append(m)
    matches = cleaned

    if len(matches) < 2:
        # Couldn't find chapters; ship as one big chapter.
        paragraphs = [p.strip() for p in body.split('\n\n') if p.strip()]
        return [{
            'n': 1,
            'title': 'The Text',
            'body': body.strip(),
            'paragraphs': paragraphs,
            'word_count': sum(len(p.split()) for p in paragraphs),
        }]

    # Front matter = everything before first match
    chapters = []
    front_text = body[:matches[0].start()].strip()
    if front_text:
        front_paragraphs = [p.strip() for p in front_text.split('\n\n') if p.strip()]
        # Drop overly-long ToC: skip the chapter list lines that aren't prose.
        front_paragraphs = [p for p in front_paragraphs if len(p) > 0]
        chapters.append({
            'n': 0,
            'title': 'Front Matter',
            'body': front_text,
            'paragraphs': front_paragraphs,
            'word_count': sum(len(p.split()) for p in front_paragraphs),
        })

    # Now slice between matches
    for i, m in enumerate(matches):
        heading = m.group(1).strip()
        heading = re.sub(r'\s+', ' ', heading)
        end = matches[i + 1].start() if i + 1 < len(matches) else len(body)
        chunk = body[m.end():end].strip()
        if not chunk:
            continue
        paragraphs = [p.strip() for p in chunk.split('\n\n') if p.strip()]

        # Heuristic: if the heading is short AND the first paragraph is short
        # AND looks like all-caps continuation of a chapter title (no lowercase
        # letters, no terminating punctuation indicating sentence end), fold
        # that first paragraph into the heading and drop it from the body.
        # Catches: Don Quixote-style headings that wrap across two lines.
        while paragraphs:
            cand = paragraphs[0]
            if len(cand) > 150:
                break
            # All-caps test: no lowercase letters; ends without final period
            # or with a single trailing period (typical of headings).
            if not re.search(r'[a-z]', cand) and len(cand.split()) <= 20:
                heading = (heading + ' ' + cand).strip()
                heading = re.sub(r'\s+', ' ', heading)
                paragraphs = paragraphs[1:]
                continue
            break

        # Recompute body and word_count after possible heading absorption.
        chunk_text = '\n\n'.join(paragraphs)
        chapters.append({
            'n': i + 1,
            'title': heading[:250],
            'body': chunk_text,
            'paragraphs': paragraphs,
            'word_count': sum(len(p.split()) for p in paragraphs),
        })

    return chapters


def ingest(slug: str, title: str, author: str, year: int, gid: int, force: bool = False) -> bool:
    out_path = os.path.join(OUT_DIR, f'{slug}.json')
    if os.path.exists(out_path) and not force:
        print(f'  SKIP existing: {slug}')
        return False
    print(f'  FETCH {gid} → {slug} ({title})')
    try:
        raw = fetch(gid)
    except Exception as e:
        print(f'    ERROR fetch: {e}')
        return False
    body = strip_pg_envelope(raw)
    # Fetch and append any additional volumes.
    for extra_gid in SPECIAL_MULTI_VOL.get(slug, []):
        print(f'    + extra volume {extra_gid}')
        try:
            extra_raw = fetch(extra_gid)
            extra_body = strip_pg_envelope(extra_raw)
            body = body + '\n\n' + extra_body
            time.sleep(0.6)
        except Exception as e:
            print(f'    ERROR fetching extra {extra_gid}: {e}')
    if not body:
        print(f'    ERROR empty body')
        return False
    chapters = split_chapters(body, title, author)
    word_count = sum(c['word_count'] for c in chapters)
    doc = {
        'id': slug,
        'title': title,
        'author': author,
        'year': year,
        'gutenberg_id': gid,
        'source': 'Project Gutenberg',
        'source_url': f'https://www.gutenberg.org/ebooks/{gid}',
        'chapter_count': sum(1 for c in chapters if c['n'] > 0),
        'word_count': word_count,
        'chapters': chapters,
        'introduction_md': None,
        'introduction_author': None,
    }
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)
    print(f'    ✓ {len(chapters)} chapter(s), {word_count:,} words → {out_path}')
    return True


def main():
    force = '--force' in sys.argv
    ok = 0
    skipped = 0
    failed = 0
    for slug, title, author, year, gid in CANDIDATES:
        try:
            wrote = ingest(slug, title, author, year, gid, force=force)
            if wrote:
                ok += 1
            else:
                skipped += 1
        except Exception as e:
            print(f'    EXCEPTION: {e}')
            failed += 1
        time.sleep(0.6)  # polite throttle for Gutenberg
    print(f'\nDone. wrote={ok} skipped={skipped} failed={failed}')


if __name__ == '__main__':
    main()
