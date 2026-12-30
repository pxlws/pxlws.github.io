const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const {
  buildFeaturedProjects,
  isHiddenFromSite,
  loadCmsProjects,
  publicCardThumb,
} = require("./lib/cms-projects");

const root = path.join(__dirname, "..");
const pagesConfigPath = path.join(root, "_config.yml");
const thumbsDir = path.join(root, "assets", "card-thumbs");
const gatesPath = path.join(root, "data", "project-gates.json");
const featuredBasePath = path.join(root, "data", "featured-projects.base.json");
const featuredPath = path.join(root, "data", "featured-projects.json");

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }

  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function syncFeaturedProjects(cmsProjects) {
  const featured = buildFeaturedProjects(cmsProjects, featuredBasePath);
  fs.writeFileSync(featuredPath, JSON.stringify(featured, null, 2) + "\n");
  console.log("Updated data/featured-projects.json");
}

function syncProjectGates(cmsProjects) {
  const gates = readJson(gatesPath, {});

  cmsProjects.forEach(function (project) {
    const data = project.data;
    const slug = project.slug;

    if (!data.passwordProtected || isHiddenFromSite(data)) {
      delete gates[slug];
      return;
    }

    // Only the encryption salt is published; a password hash would be easy to crack.
    const existing = gates[slug];
    gates[slug] = {
      salt: existing && existing.salt ? existing.salt : crypto.randomBytes(16).toString("hex"),
    };

    if (!String(data.password || "").trim()) {
      console.warn(
        "Warning: " +
          slug +
          " is password protected but has no password set, so nobody can open it."
      );
    }
  });

  fs.writeFileSync(gatesPath, JSON.stringify(gates, null, 2) + "\n");
  console.log("Updated data/project-gates.json");
}

function syncCardThumbs(cmsProjects) {
  fs.rmSync(thumbsDir, { recursive: true, force: true });

  cmsProjects.forEach(function (project) {
    const source = project.data.cardThumb || "";
    const target = publicCardThumb(project.slug, project.data);

    if (isHiddenFromSite(project.data) || target === source) {
      return;
    }

    fs.mkdirSync(thumbsDir, { recursive: true });
    fs.copyFileSync(path.join(root, source), path.join(root, target));
  });
}

// Keeps the original images of protected projects off the published site.
function syncPagesConfig(cmsProjects) {
  const marker = "  # Protected projects' images. The build updates the lines below.\n";
  const config = fs.readFileSync(pagesConfigPath, "utf8");
  const markerIndex = config.indexOf(marker);

  if (markerIndex === -1) {
    throw new Error("_config.yml is missing the line: " + marker.trim());
  }

  const lines = cmsProjects
    .filter(function (project) {
      return project.data.passwordProtected;
    })
    .map(function (project) {
      return "  - projects/" + project.slug + "/images/\n";
    });

  fs.writeFileSync(
    pagesConfigPath,
    config.slice(0, markerIndex + marker.length) + lines.join("")
  );
  console.log("Updated _config.yml");
}

const cmsProjects = loadCmsProjects();
syncFeaturedProjects(cmsProjects);
syncProjectGates(cmsProjects);
syncCardThumbs(cmsProjects);
syncPagesConfig(cmsProjects);
