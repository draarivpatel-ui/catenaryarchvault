# CatenaryArchVault

This browser tool compares catenary, parabolic, semicircular, and pointed arch profiles. It is for someone studying arch geometry and masonry cut layouts who wants to calculate a segmented ring, loads, reactions, and thrust-line eccentricity and export the results.

Try it at aariv.xyz/catenaryarchvault/

## Open locally

Open `index.html` in a browser. To try the service worker, run `python3 -m http.server 8000` from this folder and open the local address it prints. No package install is needed.

## Tests

Run `npm test` with Node.js for the 15 tests and `npm run check` for the file checks.

## What it does not do

It is not a structural engineering certification. It does not model mortar, reinforcement, soil, construction tolerances, or material failure, and its status labels are geometric model outputs rather than a prediction that a real arch will stand.

## How the maths works

`src/catenaryarchvault_engine.js` solves `a * (cosh(L / (2a)) - 1) = H` for an unweighted catenary and uses numerical integration for a tapered one. It divides the curve into voussoirs, computes self weight and reactions, and fits a thrust line. Eccentricity is compared with the middle-third kernel. For a circular arch with no live load the minimum thickness comes from the solved five-hinge limit equilibrium, checked by an independent discrete minimax search at increasing angular divisions. The ring weight uses the true radial center of gravity of annular voussoirs. For a full semicircle this Milankovitch model gives t/R of about 0.107478 with rupture near 54.484 deg. Cocchetti, Colasante and Rizzi's centerline weight model gives 0.107426, Heyman's older tangent-force approximation gives 0.105965, and Couplet (1730) gives 0.101 for the same case. The brief prints the Milankovitch reference beside the computed result.

## AI assistance

AI coding tools wrote most of the code and tests.
