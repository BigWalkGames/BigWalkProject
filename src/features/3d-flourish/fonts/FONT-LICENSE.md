# Jersey 10 (3D subset)

`jersey10.typeface.json` is a subset of Jersey 10 (`Jersey10-Regular.ttf`)
(only the characters `B ! G W A L K F J + T R M`), converted to three.js typeface
JSON so it can be extruded as 3D text: the B!TGRAM logo and the F + J keys on Home.

Copyright 2023 The Soft Type Project Authors (https://github.com/scfried/soft-type-jersey)

Licensed under the SIL Open Font License, Version 1.1:
https://openfontlicense.org

## Adding characters

The 3D logo can only draw characters that are in this file. A missing one makes
the 3D logo fail, and Home falls back to the flat, still title.

1. Get the original TTF (it is no longer in `src`), from `web/`:
   `git show 3603bb8^:src/assets/Jersey10-Regular.ttf > Jersey10-Regular.ttf`
2. Add the characters:
   `node scripts/add-3d-font-letters.mjs Jersey10-Regular.ttf XYZ`
   It checks that the letters already here come out identical before writing.
3. Delete the `Jersey10-Regular.ttf` copy (the app doesn't use it).
