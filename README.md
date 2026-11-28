# ectolink-coming-soon

The holding page for **ectolink.org**, served while the research behind the
full site (repo: `ectolink-web`) goes through journal peer review.

It is one self-contained page: every style inline, no JavaScript, no fonts, no
external requests beyond its own icon files. There is no build step, no server
code and no dependencies.

## Layout

```
public/                    Everything that is served, exactly as it is.
  index.html               The holding page.
  404.html                 A copy of index.html, served for every unknown path.
  favicon.ico, apple-touch-icon.png, site.webmanifest, icons/
                           Copied from ectolink-web (generated there by
                           scripts/build-icons.js). Do not edit them here.
test/site.test.mjs         Checks run by `node --test`.
build.mjs                  The host's build step: runs the checks, nothing to compile.
wrangler.jsonc             Cloudflare Worker config: serve public/, branded 404.
.github/workflows/test.yml Runs the checks on every pull request and push to main.
```

Only `public/` is published. Anything outside it — this README, the tests, the
workflow — never reaches the web.

## Previewing

Open `public/index.html` in a browser. The page fetches nothing, so it works
straight from the filesystem. Any static file server pointed at `public/` works
too; nothing depends on which one.

## Testing

```sh
node --test
```

Node 22 or newer, nothing to install. The checks cover:

- every local `href`/`src` resolves to a file in `public/`, and nothing loads
  from another site;
- `index.html` carries the canonical and no `noindex`; `404.html` has neither;
- `404.html` has not drifted from `index.html`;
- the manifest's icons exist and the social card is 1200×630;
- `public/` holds only site files, and the repo has no npm files or leftovers
  from earlier hosting setups.

### Changing the page

Edit `public/index.html`, then regenerate `404.html` from it: the same file with
its own leading comment after the doctype and the canonical `<link>` line
removed. The tests fail until the two match. 

## Deployment

Deploys are handled outside this repo: the host watches the GitHub repository
and publishes `public/` on every push to `main`. This repo has no deploy
workflow.

It is currently the Cloudflare Worker **`ectolink-coming-soon`**, deployed by
Workers Builds (Cloudflare's Git integration) as static assets with no Worker
script. The dashboard settings, listed here for reference:

| Setting | Value |
|---|---|
| Production branch | `main` |
| Build command | `node build.mjs` |
| Deploy command | `npx wrangler deploy` |
| Custom domains | `ectolink.org`, `www.ectolink.org` |

- **`build.mjs`** runs the test suite. If any check fails, the build fails and
  nothing is deployed; the previous version stays live.
- **`wrangler.jsonc`** points wrangler at `public/` and sets
  `not_found_handling: "404-page"`, which makes unknown paths return
  `public/404.html` with a 404 status. That setting can only go in the config
  file, so the file is needed. Its `name` must match the Worker in the
  dashboard.
- There is no `package.json`: `npx` downloads wrangler on Cloudflare's build
  machine, and nothing else needs installing.

`www.ectolink.org` 301s to the apex through a Cloudflare Redirect Rule on the
zone, so only one address is ever indexed.

Moving to another static host means pointing it at `public/`, using
`node build.mjs` as the build command if it has one, and serving `404.html` for
unknown paths. `wrangler.jsonc` is then the only file to delete.

## Search engines

### Why there is no `noindex`

A placeholder living at an address of its own should carry `noindex`, so it
does not build search presence competing with the domain it stands in for.

This page *is* ectolink.org, so that reasoning inverts: a `noindex` would apply
to the domain itself, Google would drop ectolink.org outright, and the site
would return after publication with its search presence rebuilt from zero.
Instead the page carries `<link rel="canonical" href="https://ectolink.org/">`.
**Do not add `noindex`** while the domain points at this page.

### Why deep links get a real 404

`404.html` has no canonical (it is not the homepage) and its responses really
are 404s. Old deep links such as `/tree/quercus-garryana.html` are not being
served right now — that is the point of the pause — so search engines dropping
them is the desired outcome. They still land on a branded page that explains
the pause. The homepage alone stays indexed, holding the domain's presence until
the full site returns and its sitemap brings the rest back.

## Relaunch

Once the paper is published:

1. Publish the full site (`ectolink-web`) on its host.
2. Move the `ectolink.org` and `www.ectolink.org` custom domains off this
   project and onto the full site's, keeping the www → apex redirect.
3. Check `https://ectolink.org/` serves the full site and a deep link such as
   `/tree/quercus-garryana.html` returns 200.
4. Archive this repository and delete the `ectolink-coming-soon` Worker.
