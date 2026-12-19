# Bounce Lab

A no-dependency, browser-based ball physics playground. Drag a ball to move or throw it, add more balls, adjust gravity, reverse gravity to make balls float upward, toggle air resistance, and pause or reset the simulation. Balls stay red, blue, or white when they collide: red and blue attract, red and white repel, and matching colors repel. Groups of eight or more closely packed attracted regular balls merge into a big ball. Eight nearby big balls combine into an extra-big ball. Big and extra-big balls have a moon-like crater texture, attract all other balls, and never absorb regular balls. Add stationary spiky balls as hazards: any round ball that touches one pops. Add a balloon to watch it bounce around on escaping air, shrink, and eventually deflate away.

Open `index.html` in a browser, or serve this directory locally:

```sh
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.
