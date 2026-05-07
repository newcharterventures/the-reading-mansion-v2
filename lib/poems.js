// lib/poems.js — The Poet's Corner
// v1: a small hand-curated list of public-domain poems. Daily rotation by date.
// All poems strictly pre-1929 US public domain.

const POEMS = [
  {
    id: 'shakespeare-sonnet-18',
    title: 'Sonnet 18',
    author: 'William Shakespeare',
    author_dates: '1564–1616',
    language: 'english',
    pd_status_note: 'Published 1609; long in the public domain.',
    english_text: `Shall I compare thee to a summer's day?
Thou art more lovely and more temperate:
Rough winds do shake the darling buds of May,
And summer's lease hath all too short a date:

Sometime too hot the eye of heaven shines,
And often is his gold complexion dimm'd;
And every fair from fair sometime declines,
By chance, or nature's changing course untrimm'd:

But thy eternal summer shall not fade,
Nor lose possession of that fair thou ow'st;
Nor shall death brag thou wander'st in his shade,
When in eternal lines to time thou grow'st;

  So long as men can breathe, or eyes can see,
  So long lives this, and this gives life to thee.`,
  },
  {
    id: 'keats-ode-grecian-urn',
    title: 'Ode on a Grecian Urn',
    author: 'John Keats',
    author_dates: '1795–1821',
    language: 'english',
    pd_status_note: 'Published 1820; long in the public domain.',
    english_text: `Thou still unravish'd bride of quietness,
   Thou foster-child of silence and slow time,
Sylvan historian, who canst thus express
   A flowery tale more sweetly than our rhyme:
What leaf-fring'd legend haunts about thy shape
   Of deities or mortals, or of both,
      In Tempe or the dales of Arcady?
   What men or gods are these? What maidens loth?
What mad pursuit? What struggle to escape?
      What pipes and timbrels? What wild ecstasy?

Heard melodies are sweet, but those unheard
   Are sweeter; therefore, ye soft pipes, play on;
Not to the sensual ear, but, more endear'd,
   Pipe to the spirit ditties of no tone …`,
  },
  {
    id: 'yeats-stolen-child',
    title: 'The Stolen Child',
    author: 'W.B. Yeats',
    author_dates: '1865–1939',
    language: 'english',
    pd_status_note: 'Published 1889 in The Wanderings of Oisin; US PD.',
    english_text: `Where dips the rocky highland
Of Sleuth Wood in the lake,
There lies a leafy island
Where flapping herons wake
The drowsy water rats;
There we've hid our faery vats,
Full of berries
And of reddest stolen cherries.
Come away, O human child!
To the waters and the wild
With a faery, hand in hand,
For the world's more full of weeping than you can understand.`,
  },
  {
    id: 'dickinson-because-i-could-not-stop',
    title: 'Because I could not stop for Death',
    author: 'Emily Dickinson',
    author_dates: '1830–1886',
    language: 'english',
    pd_status_note: 'Composed c. 1863, published 1890; PD.',
    english_text: `Because I could not stop for Death –
He kindly stopped for me –
The Carriage held but just Ourselves –
And Immortality.

We slowly drove – He knew no haste
And I had put away
My labor and my leisure too,
For His Civility –

We passed the School, where Children strove
At Recess – in the Ring –
We passed the Fields of Gazing Grain –
We passed the Setting Sun –`,
  },
  {
    id: 'shelley-ozymandias',
    title: 'Ozymandias',
    author: 'Percy Bysshe Shelley',
    author_dates: '1792–1822',
    language: 'english',
    pd_status_note: 'Published 1818; PD.',
    english_text: `I met a traveller from an antique land,
Who said—"Two vast and trunkless legs of stone
Stand in the desert. . . . Near them, on the sand,
Half sunk a shattered visage lies, whose frown,
And wrinkled lip, and sneer of cold command,
Tell that its sculptor well those passions read
Which yet survive, stamped on these lifeless things,
The hand that mocked them, and the heart that fed;
And on the pedestal, these words appear:
My name is Ozymandias, King of Kings;
Look on my Works, ye Mighty, and despair!
Nothing beside remains. Round the decay
Of that colossal Wreck, boundless and bare
The lone and level sands stretch far away."`,
  },
  {
    id: 'hopkins-pied-beauty',
    title: 'Pied Beauty',
    author: 'Gerard Manley Hopkins',
    author_dates: '1844–1889',
    language: 'english',
    pd_status_note: 'Composed 1877, published 1918; PD.',
    english_text: `Glory be to God for dappled things –
   For skies of couple-colour as a brinded cow;
      For rose-moles all in stipple upon trout that swim;
Fresh-firecoal chestnut-falls; finches' wings;
   Landscape plotted and pieced – fold, fallow, and plough;
      And áll trádes, their gear and tackle and trim.

All things counter, original, spare, strange;
   Whatever is fickle, freckled (who knows how?)
      With swift, slow; sweet, sour; adazzle, dim;
He fathers-forth whose beauty is past change:
                                Praise him.`,
  },
  {
    id: 'blake-tyger',
    title: 'The Tyger',
    author: 'William Blake',
    author_dates: '1757–1827',
    language: 'english',
    pd_status_note: 'Published 1794 in Songs of Experience; PD.',
    english_text: `Tyger Tyger, burning bright,
In the forests of the night;
What immortal hand or eye,
Could frame thy fearful symmetry?

In what distant deeps or skies.
Burnt the fire of thine eyes?
On what wings dare he aspire?
What the hand, dare seize the fire?

And what shoulder, & what art,
Could twist the sinews of thy heart?
And when thy heart began to beat,
What dread hand? & what dread feet?`,
  },
];

export function getTodaysPoem() {
  // deterministic by day-of-year
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  const diff = now - start;
  const dayOfYear = Math.floor(diff / 86400000);
  return POEMS[dayOfYear % POEMS.length];
}

export function getAllPoems() {
  return POEMS;
}

export function getPoemById(id) {
  return POEMS.find(p => p.id === id) || null;
}
