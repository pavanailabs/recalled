# Design rules

Set on December 31, 2026, when the interface was redesigned: the first version was plain and had no dark mode. The values live in `src/index.css`; this page says how to use them.

## Idea

A dark photo studio with one warm lamp and one cool lamp. Real recalled products hang in it, cut out of the photos in their own recall notices. Pick one and it is checked. When an answer comes, the lamps change colour.

## Colour

- **Red means recalled.** Nothing else on the page is red, except the dot in the logo.
- **Amber means possible.** A match that a person has to judge.
- **No match is grey,** never green, because it does not mean safe.
- The main button is the ink colour, so it never looks like an answer.
- The word is always shown with the colour, so colour is never the only sign.
- Dark is the default. The switch in the header is remembered in the browser.
- The finished record is always black on white, on screen and on paper.

## Type

- Archivo, one variable font. Headings use its widest cut (`.wide`), like the rating plate on a product.
- Martian Mono for model numbers only.
- Both are open fonts (OFL) and are served from this site.

## Motion

- The verdict opens from narrow to wide, once.
- Each letter of the model number locks into place against the notice.
- Products drift slowly and follow the pointer a little.
- All of it stops when the person's system asks for reduced motion.

## Words

- Short sentences and sentence case.
- Never "safe". Always say what was not checked.

## Pictures and logos

- Product photos come from the recall notices. A photo stands for its notice; it does not say every unit is recalled.
- Partner logos are the official files, uncoloured and unchanged, only with empty margin removed. Light and dark versions are the ones each company offers.
