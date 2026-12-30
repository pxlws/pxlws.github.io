const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const {
  buildFeaturedProjects,
  isHiddenFromSite,
  loadCmsProjects,
} = require("./lib/cms-projects");

const root = path.join(__dirname, "..");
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

const cmsProjects = loadCmsProjects();
syncFeaturedProjects(cmsProjects);
syncProjectGates(cmsProjects);
