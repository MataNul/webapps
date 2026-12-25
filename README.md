# webapps

Sailing web apps, published together on GitHub Pages:

- [sailing-course-designer](sailing-course-designer/): mobile-first sailing course design tool. Live: https://matanul.github.io/webapps/
- [points-of-sail](points-of-sail/): interactive points of sail visualiser. Live: https://matanul.github.io/webapps/points-of-sail/
- [hub](hub/): a page listing the apps. Live: https://matanul.github.io/webapps/apps/

One workflow (`.github/workflows/deploy-sailing-course-designer.yml`) builds each app and
assembles the site: the designer at the root (so existing links keep working), the others in
their own folders. To add an app, give it a folder with its own build, copy its `dist` into
the site in the workflow, add it to the designer's `navigateFallbackDenylist` (so the
designer's offline cache leaves its pages alone) and add a card to `hub/index.html`.
