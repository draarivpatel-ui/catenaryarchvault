# CatenaryArchVault

This browser tool compares catenary, parabolic, semicircular, and pointed arch profiles. It is for someone studying arch geometry and masonry cut layouts who wants to calculate a segmented ring, loads, reactions, and thrust-line eccentricity and export the results.

Try it at aariv.xyz/catenaryarchvault/

## Open locally

Open `index.html` in a browser. To try the service worker, run `python3 -m http.server 8000` from this folder and open the local address it prints. No package install is needed.

## Tests

Run `npm test` with Node.js for the 13 tests and `npm run check` for the file checks.

## What it does not do

It is not a structural engineering certification. It does not model mortar, reinforcement, soil, construction tolerances, or material failure, and its status labels are geometric model outputs rather than a prediction that a real arch will stand.

## How the maths works

`src/catenaryarchvault_engine.js` solves `a * (cosh(L / (2a)) - 1) = H` for an unweighted catenary and uses numerical integration for a tapered one. It divides the curve into voussoirs, computes self weight and reactions, and fits a thrust line. Eccentricity is compared with the middle-third kernel. For the full semicircular case with no live load the minimum thickness comes from the polar minimax fit itself, which computes t/R of about 0.1074. The engine spreads the weight along the arch centreline, for which Cocchetti and Rizzi (2020) give t/R = 0.107426. Milankovitch's solution with the true weight distribution gives t/R = 0.107478 with rupture near 54.48 deg, as quoted by Forgacs, Sarhosis and Bagi (White Rose eprints 144597), and the brief prints that Milankovitch reference beside the computed result. Couplet (1730) gives 0.101 and Heyman gives 0.105965 for the same case.

AI coding tools helped build this project.
