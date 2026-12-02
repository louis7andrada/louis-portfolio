# The symbols, December 2026

Louis (council #14764-#14775) asked for the symbols of his font, which he had never touched, to be made "a little bit
handmade" in the style of his letters: no letter changed, the symbols' sharp corners moved a little, as a hand in a font
editor would, "random but it's not", plus a few rare "mutations", a spot of a stroke a little thinner, hard to find.
He chose version c of three (#14775).

- `mk3.py`: moves the outer corners of each symbol (1 to 3 per symbol, some none), each a different distance and a little
  off-straight. `run(52, 26, 60, 3, .1)` is the chosen one.
- `final.py`: applies it to the font, adds the rare mutations, and writes the credit into the font's name table (designer,
  description, URL), version 1.1.
- Written by Cairn with fontTools. `AndradaMono.sfd` (FontForge) is NOT updated: open `AndradaMono.ttf` in FontForge to
  carry the new symbols into the source before editing it again, or the symbols go back to the old ones.
