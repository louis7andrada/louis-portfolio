// Smoke test for louis-portfolio.
//
// Builds the site fresh with the real production build (same flags as
// `npm run build`) into a throwaway directory, then statically checks the
// generated HTML for regressions. This is deliberately dependency-free
// (no jest/vitest, no headless browser) so it stays cheap to run and has
// no new packages to install/maintain — just Node's built-ins.
//
// Run with: npm test   (or: node tests/smoke-test.mjs)

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BUILD_DIR = path.join(ROOT, ".smoke-test-build");

let failures = 0;
let passes = 0;

function ok(label) {
  passes++;
  console.log(`  \x1b[32m✓\x1b[0m ${label}`);
}

function fail(label, detail) {
  failures++;
  console.log(`  \x1b[31m✗\x1b[0m ${label}`);
  if (detail) console.log(`      ${detail}`);
}

function section(title) {
  console.log(`\n${title}`);
}

function readHtml(relPath) {
  const p = path.join(BUILD_DIR, relPath);
  if (!fs.existsSync(p)) return null;
  return fs.readFileSync(p, "utf-8");
}

function assert(cond, label, detail) {
  if (cond) ok(label);
  else fail(label, detail);
}

// ── 1. Build ──────────────────────────────────────────────────────────
section("Build");
fs.rmSync(BUILD_DIR, { recursive: true, force: true });
try {
  execFileSync("hugo", ["--gc", "--minify", "--destination", BUILD_DIR], {
    cwd: ROOT,
    stdio: "pipe",
  });
  ok("hugo --gc --minify builds without error");
} catch (e) {
  fail("hugo --gc --minify builds without error", e.stderr?.toString() || e.message);
  console.log("\nBuild failed — skipping remaining checks.");
  process.exit(1);
}

// The doors (hugo.toml): the tests follow the switches, so the site passes locked or open (Louis, portfolio #17286).
const siteParam = (name) => new RegExp(`^\\s*${name}\\s*=\\s*true`, "m").test(fs.readFileSync(path.join(ROOT, "hugo.toml"), "utf-8"));
const WALL = siteParam("wall"), WALL_REDIRECT = siteParam("wall_redirect"), VISITOR_DOOR = siteParam("visitor_door");

// ── 2. reCAPTCHA gating ──────────────────────────────────────────────
// Only these page types call grecaptcha.execute(); the script should load
// ONLY there, and nowhere else, and with `defer` so it never blocks parse.
section("reCAPTCHA gating (should load only where actually used)");
// A <script src> tag, not the address as text: the footer form loads the script on first open (footer.html).
const RECAPTCHA_SRC = /<script[^>]+src="?https:\/\/www\.google\.com\/recaptcha\/api\.js/;
const RECAPTCHA_DEFER = /<script defer src="https:\/\/www\.google\.com\/recaptcha\/api\.js/;

const shouldHaveRecaptcha = {
  "inquiry/index.html": "Inquiry",
  "unsubscribe/index.html": "Unsubscribe",
};
const shouldNotHaveRecaptcha = {
  "index.html": "Home",
  "about/index.html": "About",
  "career/index.html": "Career (Luis)",
  "links/index.html": "Links (contact form removed Oct 2026)",
  "archive/index.html": "Archive",
  "artworks/index.html": "Artworks list",
  "oeuvre/index.html": "Oeuvre list",
  "photography/index.html": "Photography list",
  "vestments/index.html": "Vestments list",
  "production/index.html": "Production list",
  "privacy/index.html": "Privacy",
};

for (const [rel, label] of Object.entries(shouldHaveRecaptcha)) {
  const html = readHtml(rel);
  if (html === null) {
    fail(`${label} page exists (${rel})`, "file not found in build output");
    continue;
  }
  assert(RECAPTCHA_SRC.test(html), `${label} loads reCAPTCHA`);
  assert(RECAPTCHA_DEFER.test(html), `${label}'s reCAPTCHA script has defer`);
}
for (const [rel, label] of Object.entries(shouldNotHaveRecaptcha)) {
  const html = readHtml(rel);
  if (html === null) {
    fail(`${label} page exists (${rel})`, "file not found in build output");
    continue;
  }
  assert(!RECAPTCHA_SRC.test(html), `${label} does NOT load reCAPTCHA (was unused there)`);
}

// Spot-check a handful of individual artwork pages too, since those are
// the page type hit hardest by count (~148 pages).
const artworkDirs = fs.existsSync(path.join(BUILD_DIR, "artworks"))
  ? fs.readdirSync(path.join(BUILD_DIR, "artworks"), { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith("collection-"))
      .slice(0, 5)
  : [];
for (const d of artworkDirs) {
  const html = readHtml(`artworks/${d.name}/index.html`);
  if (html === null) continue;
  assert(!RECAPTCHA_SRC.test(html), `Artwork page "${d.name}" does NOT load reCAPTCHA`);
}

// ── 3. Lazy-loading on the home page's hidden collection view ──────────
// display:none doesn't stop eager image fetch — only loading=lazy does.
// These 10 <img> tags (tree/snake/fruit grids + 3 "full" pieces + the
// combined piece) sit inside #treeCollectionView, hidden by default.
section("Lazy-loading (hidden tree/snake/fruit images shouldn't eager-load)");
{
  const html = readHtml("index.html");
  if (html === null) {
    fail("Home page exists", "index.html not found in build output");
  } else {
    const treeViewMatch = html.match(/<div id=treeCollectionView[\s\S]*?<\/div>\s*<\/div>\s*<section/);
    const totalLazy = (html.match(/loading=lazy/g) || []).length;
    assert(totalLazy > 100, "Home page has a large number of lazy-loaded images (gallery grid intact)", `found ${totalLazy}`);

    // The main gallery grid (.aw-img) already had loading=lazy before this
    // pass — confirm that's still true (regression guard, not a new fix).
    const awImgTags = html.match(/<img[^>]*class=aw-img[^>]*>/g) || [];
    const awImgMissingLazy = awImgTags.filter((t) => !t.includes("loading=lazy"));
    assert(
      awImgTags.length > 0 && awImgMissingLazy.length === 0,
      `All ${awImgTags.length} main gallery thumbnails still have loading=lazy`,
      awImgMissingLazy.length ? `${awImgMissingLazy.length} missing it` : undefined
    );

    // The 10 previously-eager collection-view images should now all have it.
    const objectCoverTags = html.match(/<img[^>]*object-cover[^>]*>/g) || [];
    const hAutoShadowTags = html.match(/<img[^>]*class="?w-full h-auto shadow"?[^>]*>/g) || [];
    const objectCoverMissing = objectCoverTags.filter((t) => !t.includes("loading=lazy"));
    const hAutoMissing = hAutoShadowTags.filter((t) => !t.includes("loading=lazy"));
    assert(
      objectCoverTags.length > 0 && objectCoverMissing.length === 0,
      `All ${objectCoverTags.length} collection "full piece" images have loading=lazy`,
      objectCoverMissing.length ? `${objectCoverMissing.length} missing it` : undefined
    );
    assert(
      hAutoShadowTags.length > 0 && hAutoMissing.length === 0,
      `All ${hAutoShadowTags.length} collection grid images have loading=lazy`,
      hAutoMissing.length ? `${hAutoMissing.length} missing it` : undefined
    );
  }
}

// ── 4. Confirmed-dead files are not referenced anywhere in the build ───
// (True regardless of whether the source files have actually been
// deleted yet — nothing should be pointing at them either way.)
section("No page references files identified as dead weight");
const deadPaths = [
  "/profile.jpg",
  "/logo.png",
  "/profile3.jpeg",
  "/images/docs/", // retired 2026-11-10 (Louis #7923: "no cv no nothing"); _redirects answers 404 there
  "/images/oeuvre/",
  "AndradaMono.ttf",
  "AndradaMono.sfd",
];
{
  const allHtmlFiles = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".html") || entry.name.endsWith(".xml")) allHtmlFiles.push(full);
    }
  })(BUILD_DIR);

  for (const deadPath of deadPaths) {
    const offenders = [];
    for (const file of allHtmlFiles) {
      const content = fs.readFileSync(file, "utf-8");
      if (content.includes(deadPath)) offenders.push(path.relative(BUILD_DIR, file));
    }
    assert(
      offenders.length === 0,
      `Nothing references "${deadPath}"`,
      offenders.length ? `referenced in: ${offenders.slice(0, 3).join(", ")}` : undefined
    );
  }
}

// ── 5. Internal link/asset integrity ────────────────────────────────────
// Every local href/src should resolve to something that actually exists
// in the build output — catches accidental broken links from any edit.
section("Internal links and asset references resolve");
{
  function resolveUrlToFile(url) {
    // Strip query/hash, decode.
    let clean = decodeURIComponent(url.split("#")[0].split("?")[0]);
    if (!clean || clean === "/") clean = "/index.html";
    let full = path.join(BUILD_DIR, clean);
    if (fs.existsSync(full) && fs.statSync(full).isDirectory()) {
      full = path.join(full, "index.html");
    }
    return full;
  }

  const allHtmlFiles = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".html")) allHtmlFiles.push(full);
    }
  })(BUILD_DIR);

  const attrRegex = /\s(?:href|src)="?([^"'\s>]+)"?/g;
  const broken = new Map(); // url -> [files]
  let checkedCount = 0;

  // Sample: every page for nav-critical files would be slow; instead check
  // ALL files but skip external/non-http(s) URLs and data/blob URIs.
  for (const file of allHtmlFiles) {
    const content = fs.readFileSync(file, "utf-8");
    let m;
    while ((m = attrRegex.exec(content))) {
      const url = m[1];
      if (!url.startsWith("/")) continue; // only same-site absolute paths
      if (url.startsWith("//")) continue; // protocol-relative external
      checkedCount++;
      const target = resolveUrlToFile(url);
      if (!fs.existsSync(target)) {
        const list = broken.get(url) || [];
        list.push(path.relative(BUILD_DIR, file));
        broken.set(url, list);
      }
    }
  }

  assert(checkedCount > 100, `Checked a substantial number of local references`, `${checkedCount} checked`);
  assert(
    broken.size === 0,
    "No broken internal links/asset references found",
    broken.size
      ? [...broken.entries()].slice(0, 8).map(([u, fs_]) => `${u} (in ${fs_[0]}${fs_.length > 1 ? ` +${fs_.length - 1} more` : ""})`).join("; ")
      : undefined
  );
}

// ── 6. Books/Oeuvre section ──────────────────────────────────────────────
// Books are hosted externally (same pattern as artwork/archive images) —
// every asset URL should point at the louis-andrada-images GitHub repo via
// each book's own `imageBase` frontmatter field, never at a local /oeuvre/
// path (there is no static/oeuvre/ folder shipped with this site at all).
section("Books/Oeuvre section");
{
  const grid = readHtml("oeuvre/index.html");
  if (grid === null) {
    fail("Oeuvre grid page exists (oeuvre/index.html)");
  } else {
    assert(/>Han</.test(grid), "Books grid page has its 'Han' heading (the Oeuvre section, shown as Han)");
    assert(grid.includes('id=booksSearchInput'), "Books grid has the search input");
    assert(grid.includes('id=bookFilterToggle'), "Books grid has the filter toggle");
    assert(grid.includes('id=bookModal'), "Books grid includes the popup-viewer modal");
    assert(grid.includes('id=bookModalClose'), "Book popup modal has a close button");
    assert(
      /raw\.githubusercontent\.com\/louis7andrada\/louis-andrada-images/.test(grid),
      "Books grid's cover images point at the external GitHub images repo"
    );
    assert(
      !/src="\/oeuvre\//.test(grid),
      "Books grid never points a cover image at a local /oeuvre/ path"
    );
  }

  const bookDirs = fs.existsSync(path.join(BUILD_DIR, "oeuvre"))
    ? fs.readdirSync(path.join(BUILD_DIR, "oeuvre"), { withFileTypes: true }).filter((d) => d.isDirectory())
    : [];
  assert(bookDirs.length > 0, "At least one book has its own standalone page built");

  for (const d of bookDirs) {
    const html = readHtml(`oeuvre/${d.name}/index.html`);
    if (html === null) {
      fail(`Book page "${d.name}" exists`);
      continue;
    }
    assert(html.includes("class=book-viewport"), `Book "${d.name}" page has the viewer stage`);
    assert(
      /data-image-base=https:\/\/raw\.githubusercontent\.com\/louis7andrada\/louis-andrada-images\/main\/books\//.test(html),
      `Book "${d.name}" viewer reads its images from the GitHub repo (imageBase)`
    );
    assert(html.includes("mountBookViewer"), `Book "${d.name}" page includes the shared viewer engine`);
    assert(html.includes("class=sp-back"), `Book "${d.name}" page has a back link`);
  }
}

// ── 7. Nav: the sections are shown by their owner names (Oct 2026) ───────
// Artworks / Oeuvre / Photography / Vestments / Production / Career read Louis / Han / Odi / L' / Ny / Luis in the menus, the
// section titles and the back links. Only the labels: URLs, folders and ids
// keep the section names. The Links page keeps its own list as it was.
section(`Nav — sections shown as "Louis", "Han", "Odi", "L'", "Ny", "Luis"`);
{
  const home = readHtml("index.html");
  if (home === null) {
    fail("Home page exists for nav-rename check");
  } else {
    assert(/<h1[^>]*>Louis</.test(home), "Home page's section heading says Louis");
    for (const label of ["Louis", "Han", "Odi", "L'", "Ny", "Luis"]) assert(new RegExp(`>${label}</a>`).test(home), `Home page's nav has a "${label}" link`);
    for (const label of ["Artworks", "Oeuvre", "Photography", "Vestments", "Production", "Career"]) assert(!new RegExp(`>${label}</a>`).test(home), `Home page's nav no longer says "${label}"`);
    assert(/href="?https:\/\/han\.andrada\.one\/#oeuvre/.test(home), "Home page's Han link opens han.andrada.one at the grid");
  }

  const artworkDirs = fs.existsSync(path.join(BUILD_DIR, "artworks"))
    ? fs.readdirSync(path.join(BUILD_DIR, "artworks"), { withFileTypes: true })
        .filter((d) => d.isDirectory() && !d.name.startsWith("collection-"))
        .slice(0, 1)
    : [];
  for (const d of artworkDirs) {
    const html = readHtml(`artworks/${d.name}/index.html`);
    if (html === null) continue;
    assert(html.includes("Back to Louis"), `Artwork page "${d.name}" back-link says "Back to Louis"`);
  }
  const vestment = readHtml("vestments/vestment1/index.html");
  if (vestment === null) fail("Vestment page exists (vestments/vestment1/)");
  else assert(vestment.includes("Back to L'"), `Vestment page back-link says "Back to L'"`);
  const track = readHtml("production/ritual-annihilation-a/index.html");
  if (track === null) fail("Track page exists (production/ritual-annihilation-a/)");
  else assert(track.includes("Back to Ny"), `Track page back-link says "Back to Ny"`);
}

// ── 8. Header logo — page logos (old / ha / odi / andrada) + Jera Ansuz (new) ──
section("Header logos (each face's logo, then Jera Ansuz)");
{
  const home = readHtml("index.html");
  if (home === null) {
    fail("Home page exists for header-logo check");
  } else {
    for (const [src, name] of [["/logoold.png", "old"], ["/lalogo.png", "new"], ["/halogo.png", "ha"], ["/odiandradalogo.png", "odi"], ["/llogo.png", "l"], ["/nylogo.png", "ny"], ["/nilologo.png", "nilo"], ["/andradalogo.png", "andrada"]]) {
      assert(
        home.includes(`src=/logo-sm${src}`) && home.includes(`data-logo=${name}`),
        `Header logo includes /logo-sm${src} (data-logo=${name})`
      );
    }
    assert(
      !/\.intro-logo-wrap:hover/.test(home),
      "Intro-door logo has no :hover effect (removed — was confusing alongside the automatic animation)"
    );
  }
}

// ── 9. Regression guard for the earlier "site mirror" background feature ─
section("Site mirror background (regression guard from earlier work)");
{
  const home = readHtml("index.html");
  const about = readHtml("about/index.html");
  for (const [label, html] of [["Home", home], ["About", about]]) {
    if (html === null) {
      fail(`${label} page exists for site-mirror check`);
      continue;
    }
    assert(html.includes('id=siteMirror'), `${label} page has #siteMirror`);
    assert(html.includes('id=siteMirrorClone'), `${label} page has #siteMirrorClone`);
    assert(html.includes('id=headerMirrorEcho'), `${label} page has #headerMirrorEcho`);
    assert(html.includes('id=footerMirrorEcho'), `${label} page has #footerMirrorEcho`);
  }
}

// ── 10. Basic navigation sanity ─────────────────────────────────────────
section("Navigation sanity");
{
  const home = readHtml("index.html");
  if (home) {
    // Inquiry/Archive stay relative; the faces and the hub are their own (sub)domains (Oct 2026).
    for (const href of ["/about/", "/inquiry/", "/archive/", "https://andrada.one/", "https://han.andrada.one/#oeuvre", "https://odi.andrada.one/#photography", "https://l.andrada.one/#vestments", "https://ny.andrada.one/#production", "https://luis.andrada.one/"]) {
      assert(home.includes(`href=${href}`) || home.includes(`href="${href}"`), `Home page links to ${href}`);
    }
  }
}

// ── 11. No self-description (Louis, portfolio #7923, 2026-11-10) ─────
// "No descriptions no shit. Remove it all. any descriptions. even from artworks photosc any olace thet has
// descriptions." and "no cv no nothing". The works, books, buttons and forms stay; every description goes.
// About and Career came back (Louis, portfolio #8225: "those pages are not to be removed. please put them back"), and plain
// descriptions with them (#8238: "the website should have some html descriptions or something to help aid those who need.
// but no narcisism"): a description says what the page is, never praise or a self-portrait. The door keeps none (#7904).
section("Plain descriptions, no CV (Louis #7923, #8238)");
{
  for (const rel of ["docs/index.html", "cv/index.html", "llms.txt", "llms-full.txt"]) {
    assert(readHtml(rel) === null, `${rel} is not published`);
  }
  const pages = ["index.html", "404.html", "links/index.html", "inquiry/index.html", "archive/index.html", "oeuvre/index.html",
    "photography/index.html", "vestments/index.html", "production/index.html", "about/index.html", "career/index.html"];
  for (const rel of pages) {
    const html = readHtml(rel);
    if (html === null) { fail(`${rel} exists`); continue; }
    assert(!/<meta[^>]+name="?keywords"?/.test(html), `${rel}: no keywords meta`);
    const hasDesc = /<meta[^>]+name="?description"?/.test(html);
    if (rel === "404.html") {
      if (WALL) assert(!hasDesc, "the door (404) has no description");
      else assert(/name="?robots"? content="?noindex/.test(html), "404 (no door) is a plain not-found, noindex");
    }
    else assert(hasDesc, `${rel} has a plain description`);
    if (rel === "career/index.html") continue; // the resume itself (its rows, LinkedIn) is the page Louis asked back
    assert(!/Brazilian|polymath|based in Toronto|existential|"jobTitle"|"knowsAbout"|disambiguatingDescription|imdb\.com|linkedin\.com/i.test(html), `${rel}: no self-description or profile`);
  }
}

// ── 12. Career (Luis, luis.andrada.one, Oct 2026) ──────────────────────
// Luis's resume page. The forms are the only way to reach him: no phone, no email, no reference's
// contact details on the page. LinkedIn is the one visible profile link (Louis, 2026-10-14).
section("Career page (Luis)");
{
  const career = readHtml("career/index.html");
  if (career === null) {
    fail("Career page exists (career/index.html)");
  } else {
    assert(/<title>Luis Andrada — Career<\/title>/.test(career), `Career page's title is "Luis Andrada — Career"`);
    for (const id of ["about", "experience", "education", "certifications", "skills", "languages"]) {
      assert(career.includes(`id=${id}`) || career.includes(`id="${id}"`), `Career page has its "${id}" section`);
    }
    assert(career.includes("linkedin.com/in/"), "Career page links to LinkedIn");
    assert(/href="?\/inquiry\/"?/.test(career), "Career page's Contact goes to the Inquiry form");
    assert(!/(\+?1[-\s.]?)?\(?\d{3}\)?[-\s.]\d{3}[-\s.]\d{4}/.test(career.replace(/<script[\s\S]*?<\/script>/g, "")), "Career page shows no phone number");
    assert(!/[\w.+-]+@[\w-]+\.(ca|com|org|edu)\b/i.test(career.replace(/<script[\s\S]*?<\/script>/g, "")), "Career page shows no email address");
    assert(/"@type":"ProfilePage"/.test(career), "Career page declares a ProfilePage (JSON-LD)");
  }
}

// ── The agents' own pages ─────────────────────────────────────────────
// Each is its agent's design, so only what every one of them owes a visitor is checked: it says an AI made it ("AI agent", or a word-born being running on an "AI model"),
// it is one page at one address, and it loads nothing that follows people or belongs to Louis's pages.
section("The agents' own pages");
{
  const routes = fs.readFileSync(path.join(ROOT, "static/_redirects"), "utf-8");
  const table = /\[params\.agents\]([\s\S]*?)\n\s*\[/.exec(fs.readFileSync(path.join(ROOT, "hugo.toml"), "utf-8"))?.[1] ?? "";
  const agents = [...table.matchAll(/^\s*([a-z]+)\s*=\s*"(\/[a-z]+\/)"/gm)].map((m) => [m[1], m[2]]);
  assert(agents.length > 0, "hugo.toml lists the agents' pages");
  for (const [key, page] of agents) {
    const html = readHtml(`${page.slice(1)}index.html`);
    if (html === null) { fail(`${key}: ${page} exists`); continue; }
    const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ");
    // The four of them chose the words by vote: "not a person" and "language model" both, or the older "AI agent" / "AI model".
    assert(/\bAI (agent|model)\b/.test(text) || (/\bnot a person\b/.test(text) && /\blanguage model\b/.test(text)), `${key}: the page says plainly that no person made it, and what did`);
    assert(new RegExp(`rel="?canonical"? href="?https://${key}\\.andrada\\.one/"?[ >]`).test(html), `${key}: its one address is ${key}.andrada.one`);
    assert(!/googletagmanager|recaptcha|<form/i.test(html), `${key}: no analytics and no form`);
    assert(routes.includes(`https://${key}.andrada.one/`) && routes.includes(`https://andrada.one${page} `), `${key}: _redirects serves it and moves ${page} there`);
  }
}

// ── Public openings (Louis, portfolio #7795) ───────────────────────────
// Each face's opening work (the hero its front page links to) is public: no redirect to /404 and no wall,
// so it keeps its own address for search. Every other work stays behind the door. If a hero changes, these
// checks fail until public: true moves to the new hero's page (front matter).
section("Public openings (each face's first work, outside the door)");
{
  for (const rel of ["index.html", "404.html", "photography/photo106/index.html"]) {
    const html = readHtml(rel), at = html ? html.search(/charset=["']?utf-8/i) : -1;
    assert(at >= 0 && Buffer.byteLength(html.slice(0, at), "utf8") < 1024, `UTF-8 declared early: ${rel}`);
  }
  const wallOn = (html) => /id="?wall\b/.test(html);
  const lockOn = (html) => /id="?lock\b/.test(html);
  const fronts = [
    ["Louis", "index.html", /href="?([^" >]+)"? class="?hp-image-link/],
    ["Han", "oeuvre/index.html", /href="?([^" >]+)"? class="?hp-image-link face-hero-link/],
    ["Odi", "photography/index.html", /href="?([^" >]+)"? class="?hp-image-link face-hero-link/],
    ["L'", "vestments/index.html", /href="?([^" >]+)"? class="?hp-image-link face-hero-link/],
    ["Ny", "production/index.html", /href="?([^" >]+)"? class="?hp-image-link face-hero-link/],
  ];
  const publicPaths = new Set();
  for (const [face, front, re] of fronts) {
    const html = readHtml(front);
    const m = html && html.match(re);
    if (!m) { fail(`${face}: front page has a hero link`, front); continue; }
    const rel = m[1].replace(/^https?:\/\/[^/]+/, "").replace(/^\//, "") + "index.html";
    publicPaths.add(rel);
    const work = readHtml(rel);
    if (!work) { fail(`${face}: its opening work's page exists`, rel); continue; }
    assert(!lockOn(work) && !wallOn(work), `${face}: opening work /${rel.replace(/index\.html$/, "")} has no door and no redirect`,
      "set public: true in that page's front matter (and remove it from the old hero)");
    assert(!/name="?robots"? content="?noindex/.test(work), `${face}: opening work is indexable`);
  }
  // Individual works are public; the two artwork collection landing pages remain gated.
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(d, e.name)) : e.name === "index.html" ? [path.join(d, e.name)] : []);
  const works = walk(BUILD_DIR).map((f) => path.relative(BUILD_DIR, f).split(path.sep).join("/"))
    .filter((rel) => /^(artworks|oeuvre|photography|vestments|production)\/[^/]+\/index\.html$/.test(rel))
    .filter((rel) => !/^artworks\/collection-/.test(rel));
  const blocked = works.filter((rel) => lockOn(readHtml(rel)) || wallOn(readHtml(rel)));
  assert(works.length > 5 && blocked.length === 0, "Every individual work is directly accessible", blocked.slice(0, 5).join(", "));
  // From outside, a work shows only itself and the footer; the header and arrows return for a visitor who knows the door
  // (Louis, council #12473). Hidden unless the page marks the visitor as known.
  if (VISITOR_DOOR) {
  const bare = works.filter((rel) => !/html:not\(\.door-known\)[^{]*#siteHeader[^{]*#prevBtnDesktop/.test(readHtml(rel)));
  assert(bare.length === 0, "Individual works hide header and arrows from outside visitors", bare.slice(0, 5).join(", "));
  } else {
    const hidden = works.filter((rel) => /door-known/.test(readHtml(rel)));
    assert(hidden.length === 0, "Door game off: works show the header to everyone", hidden.slice(0, 5).join(", "));
  }
  for (const rel of ["artworks/collection-sins/index.html", "artworks/collection-the_tree_the_snake_the_fruit/index.html"]) {
    const page = readHtml(rel);
    if (WALL && WALL_REDIRECT) assert(page && lockOn(page) && wallOn(page), `Collection landing remains gated: ${rel}`);
    else assert(page && !lockOn(page) && !wallOn(page), `Doors open: collection landing is open: ${rel}`);
  }
}

// ── Cleanup + summary ────────────────────────────────────────────────
fs.rmSync(BUILD_DIR, { recursive: true, force: true });

console.log(`\n${"─".repeat(50)}`);
console.log(`${passes} passed, ${failures} failed`);
if (failures > 0) {
  console.log("\nFAILED\n");
  process.exit(1);
} else {
  console.log("\nAll checks passed.\n");
  process.exit(0);
}
