# CHEM 332 simulation previews (development)

Development site for Canvas-embeddable, Physlet-style simulations for CHEM 332. It is kept separate from the public course site (CHEM332-content) so work in progress does not change that site.

- `pib-preview.html?v=1` to `?v=11`: particle in a box preview. Students measure the wall and node positions to find n, L and the energy. The page does not show n, L or E.
- `canvas-mock.html`: shows how the preview sits inside a quiz question.

Deployment: every push to `main` publishes the site with GitHub Pages (`.github/workflows/pages.yml`).

Embed code for a Canvas page or quiz question (HTML editor):

```html
<iframe src="https://jolayfield.github.io/chem332-sims-preview/pib-preview.html?v=1"
        title="Particle in a box simulation" width="100%" height="480"
        style="border:0" loading="lazy"></iframe>
```
