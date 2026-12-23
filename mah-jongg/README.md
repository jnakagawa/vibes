# Mah Jongg Parlor

American Mah Jongg for one to four people. Every table is a link: `mah-jongg/#friday-night` is the table "friday-night".
Friends open the link, type a name and sit down. Computer players fill empty chairs.

- Static files, no build step and no server. Serve the folder and open `index.html`.
- `engine.js` holds the rules, the card and the computer players; `app.js` is the screen; `link.js` joins the browsers at a table.
- One player's browser runs the table. If it leaves, another player's browser takes over.
- Messages go through free public MQTT relays (listed at the top of `link.js`), encrypted with a key made from the table's name.
  Anyone who knows or guesses the name can join, so use an unusual name or lock the table.
- Every player's browser holds the whole table, so a player with developer tools could look at other hands. Play with friends.
- The card is original. It is not the National Mah Jongg League card.
- `mqtt.min.js` is MQTT.js 5.18.1 (MIT, see `mqtt.LICENSE.txt`).
- `splash.js` decides whether the 3D opening plays (once per tab, never over a game in progress, never with reduced motion); `splash3d.js` is the scene.
- `three.min.js` is three.js r170 (MIT, see `three.LICENSE.txt`). It only downloads when the opening plays.
