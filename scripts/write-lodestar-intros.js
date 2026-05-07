// scripts/write-lodestar-intros.js — generate introductions for the 18 Lodestar
// books that don't yet have one. Uses Anthropic Opus directly. Voice modeled
// from the two existing examples (Pride and Prejudice, Wuthering Heights).
//
// Run: node scripts/write-lodestar-intros.js
// Resumable: re-running skips books that already have an introduction.
// Outputs: writes introduction_md straight into each book's JSON in
//          data/lodestar-books/.

import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BOOKS_DIR = path.join(__dirname, "..", "data", "lodestar-books");
const SPEC_DIR = "/home/jae/.openclaw/workspace/reading-room-spec/examples";
const ENGINE_CONFIG = "/home/jae/.openclaw/workspace/multi-model-engine/config.json";

// Voice anchors (the two intros we already have)
const ANCHOR_PP = fsSync.readFileSync(path.join(SPEC_DIR, "pride-and-prejudice-introduction.md"), "utf-8");
const ANCHOR_WH = fsSync.readFileSync(path.join(SPEC_DIR, "wuthering-heights-introduction.md"), "utf-8");

// Anthropic key
const cfg = JSON.parse(fsSync.readFileSync(ENGINE_CONFIG, "utf-8"));
const ANTHROPIC_KEY = cfg.claude_api_key;
if (!ANTHROPIC_KEY) { console.error("no claude_api_key in engine config"); process.exit(1); }

const MODEL = "claude-opus-4-7";
const MAX_TOKENS = 4096;

const PROMPT_HEAD = `You are writing a freshly-commissioned introduction for The Reading Mansion's Lodestar Editions imprint — a curated collection of public-domain classics with new scholarly introductions and unified covers.

VOICE: Match the voice of these two anchor introductions, written for Pride and Prejudice and Wuthering Heights. They are scholarly but personal, undeceived, willing to push back on received wisdom, technically precise about the prose. They never use AI-slop phrasing. They never say "in this novel" or "Austen masterfully" or "delves into" or "explores the human condition" or any other workshop-blurb cliché. Sentences are weighted; verbs are concrete; opinions are taken.

ANCHOR 1 — Pride and Prejudice:
${ANCHOR_PP}

ANCHOR 2 — Wuthering Heights:
${ANCHOR_WH}

RULES:
- Length: 1,100 to 1,250 words.
- Format: Markdown. Begin with "# Introduction" then "*on the occasion of a new edition*" on a separate line, then a blank line, then the body. End with "— The Editors, Lodestar Editions" on its own line.
- The first paragraph should anchor the work in real biographical/historical context — not blandly, but with one or two specific, well-chosen facts.
- The middle paragraphs should engage with the work itself: its formal achievement, its difficulty, its specific moments. Quote sparingly and exactly.
- One paragraph should resist a popular misreading or oversimplification.
- One paragraph should address what survives across centuries — what makes this book still alive.
- The closing should be quiet and earned, not grand.
- NO em dashes. NO bullet points. NO headers other than "# Introduction".
- NO three-item lists. Two or one.
- NO "not X but Y" rhetorical structure. State Y.
- NO "perhaps", "arguably", "it could be said that". Take positions.
- Honor the slop rules from your training: no -ly adverbs as crutches, no "really/just/literally", no business-speak.

The book to write about follows.

`;

const BOOKS = [
  // Skip pride-and-prejudice and wuthering-heights — they're done.
  { id: "frankenstein", brief: "Mary Shelley's Frankenstein (1818). Born in Geneva on a wet summer with the Shelleys, Byron, and Polidori. The Creature is more eloquent than his maker. The novel's three nested narrators. The 1818 edition vs. the 1831 revisions. The book's prophetic charge: science without conscience." },
  { id: "dracula", brief: "Bram Stoker's Dracula (1897). Epistolary form: telegrams, journal entries, phonograph cylinders. The novel's anxiety about modern technology AND ancient evil arriving by sea. Mina Harker as the most capable character. The way the Count is barely on stage. Stoker's Lyceum theatre years and what they did to his prose." },
  { id: "jane-eyre", brief: "Charlotte Brontë's Jane Eyre (1847). First-person narration that breaks the fourth wall ('Reader, I married him'). Lowood, Thornfield, the moors. Bertha Mason and what twentieth-century criticism made of her. The novel's strange Christian-feminist morality. The fire at Thornfield and the ending." },
  { id: "great-expectations", brief: "Charles Dickens's Great Expectations (1861). The ending Dickens originally wrote vs. the one Bulwer-Lytton talked him into. Pip as the first unreliable narrator in English fiction. Magwitch on the marshes. Estella, Miss Havisham, the wedding cake. The novel's pessimism beneath the comedy." },
  { id: "a-tale-of-two-cities", brief: "Charles Dickens's A Tale of Two Cities (1859). 'It was the best of times, it was the worst of times.' The Reign of Terror. Sydney Carton as the first great alcoholic redemption story. The Defarges. The comparative weakness of the love plot vs. the political horror. Why this is the best-selling novel ever written." },
  { id: "tess-of-the-durbervilles", brief: "Thomas Hardy's Tess of the d'Urbervilles (1891). Subtitle: 'A Pure Woman'. The trial Hardy faced over that word. Wessex as a fictional county that became a real one in readers' minds. The seduction scene, deliberately not shown. Angel Clare as the novel's true villain. Stonehenge and the ending." },
  { id: "middlemarch", brief: "George Eliot's Middlemarch (1871-72). Eight books, originally serialized. Dorothea Brooke and Casaubon — perhaps the great unhappy marriage in fiction. Lydgate's defeat by 'spots of commonness'. The novel's quietly devastating conclusion: 'unhistoric acts'. Eliot's free indirect style and what Henry James thought of it." },
  { id: "moby-dick", brief: "Herman Melville's Moby-Dick (1851). Failed on publication, sold barely 3,000 copies in Melville's lifetime. The novel's encyclopedic chapters on cetology. Ishmael as one of the slipperiest narrators in American fiction. Ahab and the metaphysical reach. The Pequod as the United States. Melville's Hawthorne dedication and what it meant." },
  { id: "the-scarlet-letter", brief: "Nathaniel Hawthorne's The Scarlet Letter (1850). The Custom House preface and how Hawthorne disguised autobiography as antiquarian discovery. Hester Prynne in Boston. The forest scene. Pearl as wild creature. Dimmesdale's torment vs. Chillingworth's revenge. The novel's strange tenderness toward its 'sinner'." },
  { id: "the-picture-of-dorian-gray", brief: "Oscar Wilde's The Picture of Dorian Gray (1891). The 1890 magazine version vs. the expanded book. Lord Henry's epigrams. The painting as Faustian bargain. Wilde's preface and its aphorisms. The way the novel was used against Wilde at his trial. Sibyl Vane and the cruelty of aestheticism. The opium den and the murder." },
  { id: "the-importance-of-being-earnest", brief: "Oscar Wilde's The Importance of Being Earnest (1895). A play, not a novel. Subtitle: 'A Trivial Comedy for Serious People'. Lady Bracknell. The cucumber sandwiches. Wilde's mastery of the rhythm of comic dialogue. The play premiered weeks before his arrest. The double meaning of 'earnest' (Victorian moral seriousness vs. the Victorian slang for 'gay'). Why the comedy is also a tragedy." },
  { id: "the-adventures-of-sherlock-holmes", brief: "Arthur Conan Doyle's The Adventures of Sherlock Holmes (1892). Twelve stories from the Strand Magazine. The invention of the consulting detective. Watson's narration. 221B Baker Street. Doyle's debt to Edgar Allan Poe's Dupin. The way Holmes's method is sold as deduction but is actually abduction. Why these stories never get tired." },
  { id: "the-turn-of-the-screw", brief: "Henry James's The Turn of the Screw (1898). The frame narrative: Christmas Eve, manuscript read aloud. The governess as narrator. Are the ghosts real? The argument that has gone on for 125 years. Bly, Miles, Flora. The unspeakable thing the children may have seen. The novella's terror is structural, not graphic." },
  { id: "treasure-island", brief: "Robert Louis Stevenson's Treasure Island (1883). Written for his stepson Lloyd. The map drawn first. Long John Silver as the first morally complex pirate. Jim Hawkins as a child narrator that adults read. The black spot. Captain Smollett and the apple barrel. The book's lasting influence on every pirate story since." },
  { id: "the-war-of-the-worlds", brief: "H. G. Wells's The War of the Worlds (1898). One of the first alien-invasion novels. The Martians' tripods. Surrey and London under attack. The novel's bleak biology: humans saved by bacteria, not heroism. Orson Welles's 1938 radio adaptation and the panic that didn't quite happen. Wells's quiet anti-imperialism: Britain reduced to colony." },
  { id: "heart-of-darkness", brief: "Joseph Conrad's Heart of Darkness (1899). Marlow on the Nellie. The Congo journey. Kurtz's 'Exterminate all the brutes!' The novel's frame narrative and what it does to authority. Chinua Achebe's 1975 lecture and what it changed. Conrad's English (his third language). Why the book remains both indictment and complicity." },
  { id: "sense-and-sensibility", brief: "Jane Austen's Sense and Sensibility (1811). Austen's first published novel, financed at her own risk. Elinor and Marianne Dashwood. The two faces of the Romantic moment. Willoughby as the most dangerous kind of charm. Edward Ferrars and the secret engagement. The novel's coolness toward sentimentality despite its title." },
  { id: "dr-jekyll-and-mr-hyde", brief: "Robert Louis Stevenson's The Strange Case of Dr Jekyll and Mr Hyde (1886). Written in three days during a fever. The first manuscript Stevenson burnt. Utterson's lawyerly investigation. The novel's structure: backwards from effect to cause. Hyde as the body's report of repressed desire. Why the title is so famous it has stopped being a spoiler." },
];

async function callAnthropic(prompt) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": ANTHROPIC_KEY,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: MAX_TOKENS,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!r.ok) {
    const t = await r.text();
    throw new Error(`anthropic ${r.status}: ${t.slice(0, 300)}`);
  }
  const data = await r.json();
  return data.content?.[0]?.text || "";
}

async function loadBook(id) {
  const fp = path.join(BOOKS_DIR, `${id}.json`);
  return JSON.parse(await fs.readFile(fp, "utf-8"));
}

async function saveBook(id, book) {
  const fp = path.join(BOOKS_DIR, `${id}.json`);
  await fs.writeFile(fp, JSON.stringify(book, null, 2), "utf-8");
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  console.log(`Lodestar introductions — ${BOOKS.length} books to write`);
  console.log(`  using model: ${MODEL}`);
  console.log(`  output dir: ${BOOKS_DIR}\n`);

  let written = 0;
  let skipped = 0;
  let failed = 0;

  for (const { id, brief } of BOOKS) {
    const book = await loadBook(id);
    if (book.introduction_md && book.introduction_md.length > 1000) {
      console.log(`  ⊝ ${id} — already has an introduction (${book.introduction_md.length} chars), skipping`);
      skipped++;
      continue;
    }

    const prompt = `${PROMPT_HEAD}

BOOK: ${book.title} by ${book.author} (${book.year})
GENRE/CONTEXT: ${book.tags?.join(", ") || ""}

EDITORIAL BRIEF (use these as starting points, don't follow them slavishly):
${brief}

CATALOG BLURB (already written for the bookshop tile, for reference):
"${book.blurb}"

Now write the introduction.`;

    process.stdout.write(`  → ${id}: writing… `);
    try {
      const intro = await callAnthropic(prompt);
      if (!intro || intro.length < 2000) {
        console.log(`✗ output too short (${intro.length} chars)`);
        failed++;
        continue;
      }
      book.introduction_md = intro.trim();
      book.introduction_author = "The Editors, Lodestar Editions";
      await saveBook(id, book);
      console.log(`✓ ${book.introduction_md.length.toLocaleString()} chars`);
      written++;
    } catch (e) {
      console.log(`✗ ${e.message}`);
      failed++;
    }
    await sleep(2000); // breathe
  }

  console.log(`\n──── Summary ────`);
  console.log(`  written: ${written}`);
  console.log(`  skipped: ${skipped}`);
  console.log(`  failed:  ${failed}`);
}

main().catch(e => { console.error(e); process.exit(1); });
