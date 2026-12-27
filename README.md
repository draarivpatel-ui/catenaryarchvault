# CatenaryArchVault

This browser tool compares catenary, parabolic, semicircular, and pointed arch profiles. It is for someone studying arch geometry and masonry cut layouts who wants to calculate a segmented ring, loads, reactions, and thrust-line eccentricity and export the results.

Try it at aariv.xyz/catenaryarchvault/

## Open locally

Open `index.html` in a browser. To try the service worker, run `python3 -m http.server 8000` from this folder and open the local address it prints. No package install is needed.

## Tests

Run `npm test` with Node.js for the 12 tests and `npm run check` for the file checks.

## What it does not do

It is not a structural engineering certification. It does not model mortar, reinforcement, soil, construction tolerances, or material failure, and its status labels are geometric model outputs rather than a prediction that a real arch will stand.

## How the maths works

`src/catenaryarchvault_engine.js` solves `a * (cosh(L / (2a)) - 1) = H` for an unweighted catenary and uses numerical integration for a tapered one. It divides the curve into voussoirs, computes self weight and reactions, and fits a thrust line. Eccentricity is compared with the middle-third kernel. For the full semicircular case the minimum thickness comes from the polar minimax fit itself (Milankovitch form), which computes t/R of about 0.1074, within 0.001 of the published Milankovitch value 0.10748; the brief prints the Couplet-Heyman reference value 0.1074 beside the computed result.

AI coding tools helped build this project.
