# Third-party notices

Third-party data used in this project, where it comes from, and the terms it's used under.

## Word list: google-10000-english

[`db/words/words.csv`](db/words/words.csv), the Supabase `words` table and the bundled fallback all hold the same list. It comes from [first20hours/google-10000-english](https://github.com/first20hours/google-10000-english), file [`google-10000-english-no-swears.txt`](https://github.com/first20hours/google-10000-english/blob/master/google-10000-english-no-swears.txt). [`scripts/build-words.mjs`](scripts/build-words.mjs) downloads it and drops abbreviations, brands and single letters (`pm`, `ebay`, `usa`), which takes it from 9,894 words to 9,048, kept in frequency order.

**License.** The repo has no standard open-source license. Its [LICENSE.md](https://github.com/first20hours/google-10000-english/blob/master/LICENSE.md) says the data is derived from the Google Web Trillion Word Corpus (Thorsten Brants and Alex Franz), distributed by the Linguistic Data Consortium ([LDC2006T13](https://catalog.ldc.upenn.edu/LDC2006T13)), through Peter Norvig's subsets ([norvig.com/ngrams](https://norvig.com/ngrams/)), with editing and cleanup by Josh Kaufman. It permits educational and personal/research use under the LDC license, Norvig's MIT license for his contributions, and US fair use. For commercial use, it recommends licensing the data from the LDC first.
